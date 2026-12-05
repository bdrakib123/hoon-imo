'use strict';

const { EventEmitter } = require('node:events');
const { exportSession, importSession } = require('./session');
const { normalizeMessage, normalizeAttachments } = require('./message');
const { MessageCollector } = require('./collector');
const { HoonIMOContext } = require('./context');

function normalizeDedupeOptions(value) {
  if (value === undefined || value === null || value === false) return null;
  const options = value === true ? {} : value;
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('deduplicate must be true, false, or an options object');
  }
  const normalized = {
    maxSize: options.maxSize ?? 5000,
    ttlMs: options.ttlMs ?? 300000
  };
  if (!Number.isInteger(normalized.maxSize) || normalized.maxSize < 1) {
    throw new RangeError('deduplicate.maxSize must be a positive integer');
  }
  if (!Number.isFinite(normalized.ttlMs) || normalized.ttlMs < 0) {
    throw new RangeError('deduplicate.ttlMs must be a non-negative number');
  }
  return normalized;
}

function normalizeReconnectOptions(value) {
  if (value === undefined || value === null || value === false) return null;
  const options = value === true ? {} : value;
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('reconnect must be true or an options object');
  }

  const normalized = {
    maxAttempts: options.maxAttempts ?? 5,
    baseDelayMs: options.baseDelayMs ?? 1000,
    maxDelayMs: options.maxDelayMs ?? 30000,
    jitter: options.jitter ?? 0.2
  };
  if (!Number.isInteger(normalized.maxAttempts) || normalized.maxAttempts < 1) {
    throw new RangeError('reconnect.maxAttempts must be a positive integer');
  }
  if (!Number.isFinite(normalized.baseDelayMs) || normalized.baseDelayMs < 0) {
    throw new RangeError('reconnect.baseDelayMs must be a non-negative number');
  }
  if (!Number.isFinite(normalized.maxDelayMs) || normalized.maxDelayMs < normalized.baseDelayMs) {
    throw new RangeError('reconnect.maxDelayMs must be at least baseDelayMs');
  }
  if (!Number.isFinite(normalized.jitter) || normalized.jitter < 0 || normalized.jitter > 1) {
    throw new RangeError('reconnect.jitter must be between 0 and 1');
  }
  return normalized;
}

class HoonIMO extends EventEmitter {
  constructor(options = {}) {
    super();
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError('HoonIMO options must be an object');
    }
    this.options = options;
    this.transport = options.transport || null;
    this.sessionStore = options.sessionStore || null;
    if (this.sessionStore && (
      typeof this.sessionStore.load !== 'function' ||
      typeof this.sessionStore.save !== 'function'
    )) {
      throw new TypeError('sessionStore must implement load() and save(session)');
    }
    this.reconnectOptions = normalizeReconnectOptions(options.reconnect);
    this.dedupeOptions = normalizeDedupeOptions(options.deduplicate);
    this.seenMessages = new Map();
    this.messageMiddlewares = [];
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
    this.manualDisconnect = false;
    this.session = options.session ? importSession(options.session) : {};
    this.hasInitialSession = Boolean(options.session);
    this.connectPromise = null;
    this.disconnectPromise = null;
    this.connectLossReason = null;
    this.state = 'idle';
  }

  get ready() {
    return this.state === 'ready';
  }

  onMessage(handler) {
    if (typeof handler !== 'function') {
      throw new TypeError('Message handler must be a function');
    }
    this.on('message', handler);
    return () => this.off('message', handler);
  }

  useMessageMiddleware(middleware) {
    if (typeof middleware !== 'function') {
      throw new TypeError('Message middleware must be a function');
    }
    const entry = { middleware };
    this.messageMiddlewares.push(entry);
    let active = true;
    return () => {
      if (!active) return false;
      active = false;
      const index = this.messageMiddlewares.indexOf(entry);
      if (index === -1) return false;
      this.messageMiddlewares.splice(index, 1);
      return true;
    };
  }

  _applyMessageMiddlewares(message) {
    let current = message;
    for (const entry of [...this.messageMiddlewares]) {
      if (!this.messageMiddlewares.includes(entry)) continue;
      try {
        const result = entry.middleware(current);
        if (result && typeof result.then === 'function') {
          Promise.resolve(result).catch(() => {});
          throw new TypeError('Message middleware must be synchronous');
        }
        if (result === null) {
          this.emit('message_dropped', current);
          return null;
        }
        if (result !== undefined) current = normalizeMessage(result);
      } catch (error) {
        this.emit('middleware_error', error, current);
        return null;
      }
    }
    return current;
  }

  async _loadSession() {
    if (!this.sessionStore || this.hasInitialSession) return;
    const stored = await this.sessionStore.load();
    if (stored !== null && stored !== undefined) {
      this.session = importSession(stored);
    }
  }

  async _saveSession() {
    if (this.sessionStore) {
      await this.sessionStore.save(exportSession(this.session));
    }
  }

  _clearReconnectTimer() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  _scheduleReconnect(reason) {
    if (!this.reconnectOptions || this.manualDisconnect || this.reconnectTimer ||
        this.connectPromise || this.disconnectPromise) {
      return;
    }
    if (this.reconnectAttempts >= this.reconnectOptions.maxAttempts) {
      this.emit('reconnect_failed', reason);
      return;
    }

    const config = this.reconnectOptions;
    const attempt = ++this.reconnectAttempts;
    const rawDelay = Math.min(config.maxDelayMs, config.baseDelayMs * (2 ** (attempt - 1)));
    const spread = rawDelay * config.jitter;
    const delay = Math.max(0, Math.round(rawDelay - spread + (Math.random() * spread * 2)));
    this.state = 'reconnecting';
    this.emit('state', this.state);
    this.emit('reconnecting', { attempt, delay, reason });

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this._connect(true).catch(() => {});
    }, delay);
  }

  _handleTransportEvent(event, payload) {
    if (event === 'message') {
      const normalized = normalizeMessage(payload);
      const message = this._applyMessageMiddlewares(normalized);
      if (!message) return;
      if (this.dedupeOptions) {
        const now = Date.now();
        const key = `${message.chatId}${String.fromCharCode(0)}${message.id}`;
        const seenAt = this.seenMessages.get(key);
        if (seenAt !== undefined && now - seenAt < this.dedupeOptions.ttlMs) {
          this.emit('duplicate_message', message);
          return;
        }
        this.seenMessages.delete(key);
        this.seenMessages.set(key, now);
        while (this.seenMessages.size > this.dedupeOptions.maxSize) {
          this.seenMessages.delete(this.seenMessages.keys().next().value);
        }
        for (const [seenKey, timestamp] of this.seenMessages) {
          if (now - timestamp < this.dedupeOptions.ttlMs) break;
          this.seenMessages.delete(seenKey);
        }
      }
      this.emit('message', message);
      this.emit(message.chatType === 'group' ? 'group_message' : 'private_message', message);
      return;
    }

    this.emit(event, payload);
    if ((event === 'close' || event === 'disconnect') && !this.manualDisconnect &&
        (this.ready || this.state === 'connecting' || this.state === 'reconnecting')) {
      if (this.state === 'connecting' || this.state === 'reconnecting') {
        this.connectLossReason = payload || new Error('Transport closed while connecting');
      }
      this.state = 'idle';
      this.emit('state', this.state);
      this.emit('connection_lost', payload);
      this._scheduleReconnect(payload);
    }
  }

  async _connect(isReconnect = false) {
    if (!this.transport || typeof this.transport.connect !== 'function') {
      throw new Error('IMO transport is not implemented yet; no login protocol is bundled.');
    }
    if (this.disconnectPromise || this.state === 'disconnecting') {
      throw new Error('Client is disconnecting');
    }
    if (this.ready) return;
    if (this.connectPromise) return this.connectPromise;

    this._clearReconnectTimer();
    this.connectLossReason = null;
    this.state = isReconnect ? 'reconnecting' : 'connecting';
    this.emit('state', this.state);

    this.connectPromise = (async () => {
      try {
        if (this.sessionStore && !this.hasInitialSession) {
          await this._loadSession();
        }
        await this.transport.connect({
          session: this.session,
          emit: (event, payload) => this._handleTransportEvent(event, payload)
        });
        if (this.connectLossReason) {
          throw this.connectLossReason instanceof Error
            ? this.connectLossReason
            : new Error('Transport closed while connecting');
        }
        await this._saveSession();
        this.state = 'ready';
        this.reconnectAttempts = 0;
        this.emit('state', this.state);
        this.emit('ready');
        if (isReconnect) this.emit('reconnected');
      } catch (error) {
        this.state = 'idle';
        this.emit('state', this.state);
        if (this.listenerCount('error') > 0) this.emit('error', error);
        if (isReconnect || this.connectLossReason) {
          queueMicrotask(() => this._scheduleReconnect(error));
        }
        throw error;
      } finally {
        this.connectPromise = null;
      }
    })();

    return this.connectPromise;
  }

  async connect() {
    this.manualDisconnect = false;
    this._clearReconnectTimer();
    return this._connect(false);
  }

  forChat(chatId) {
    return new HoonIMOContext(this, chatId);
  }

  createMessageCollector(options = {}) {
    return new MessageCollector(this, options);
  }

  waitForMessage(options = {}) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      return Promise.reject(new TypeError('waitForMessage options must be an object'));
    }
    const { filter, timeout = 0, signal } = options;
    if (filter !== undefined && typeof filter !== 'function') {
      return Promise.reject(new TypeError('waitForMessage filter must be a function'));
    }
    if (!Number.isFinite(timeout) || timeout < 0) {
      return Promise.reject(new RangeError('waitForMessage timeout must be a non-negative number'));
    }
    if (signal !== undefined && (!signal || typeof signal.addEventListener !== 'function')) {
      return Promise.reject(new TypeError('waitForMessage signal must be an AbortSignal'));
    }
    if (signal?.aborted) {
      const error = new Error('Waiting for a message was aborted');
      error.name = 'AbortError';
      return Promise.reject(error);
    }

    return new Promise((resolve, reject) => {
      let timer = null;
      let unsubscribe = () => {};
      const cleanup = () => {
        unsubscribe();
        if (timer) clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      };
      const onAbort = () => {
        cleanup();
        const error = new Error('Waiting for a message was aborted');
        error.name = 'AbortError';
        reject(error);
      };
      unsubscribe = this.onMessage(message => {
        let matched;
        try { matched = filter ? filter(message) : true; }
        catch (error) { cleanup(); reject(error); return; }
        if (matched && typeof matched.then === 'function') {
          Promise.resolve(matched).catch(() => {});
          cleanup();
          reject(new TypeError('waitForMessage filter must be synchronous'));
          return;
        }
        if (matched) { cleanup(); resolve(message); }
      });
      signal?.addEventListener('abort', onAbort, { once: true });
      if (timeout > 0) {
        timer = setTimeout(() => {
          cleanup();
          const error = new Error('Timed out waiting for a message');
          error.code = 'ERR_MESSAGE_TIMEOUT';
          reject(error);
        }, timeout);
      }
    });
  }

  getCapabilities() {
    const transport = this.transport || {};
    return Object.freeze({
      sendMessage: typeof transport.sendMessage === 'function',
      attachments: typeof transport.sendMessage === 'function' &&
        transport.capabilities?.attachments === true,
      typing: typeof transport.sendTypingIndicator === 'function',
      readReceipts: typeof transport.markAsRead === 'function',
      reactions: typeof transport.setMessageReaction === 'function',
      editMessage: typeof transport.editMessage === 'function',
      unsendMessage: typeof transport.unsendMessage === 'function'
    });
  }

  _callTransport(method, args, label) {
    if (!this.ready) return Promise.reject(new Error('Client is not connected'));
    if (!this.transport || typeof this.transport[method] !== 'function') {
      return Promise.reject(new Error(`The configured transport does not support ${label}`));
    }
    return Promise.resolve().then(() => this.transport[method](...args));
  }

  sendTypingIndicator(chatId) {
    if (typeof chatId !== 'string' || !chatId.trim()) {
      return Promise.reject(new TypeError('chatId is required'));
    }
    return this._callTransport('sendTypingIndicator', [chatId], 'typing indicators');
  }

  markAsRead(chatId, messageId) {
    if (typeof chatId !== 'string' || !chatId.trim()) return Promise.reject(new TypeError('chatId is required'));
    if (typeof messageId !== 'string' || !messageId.trim()) return Promise.reject(new TypeError('messageId is required'));
    return this._callTransport('markAsRead', [chatId, messageId], 'read receipts');
  }

  setMessageReaction(chatId, messageId, emoji) {
    if (typeof chatId !== 'string' || !chatId.trim()) return Promise.reject(new TypeError('chatId is required'));
    if (typeof messageId !== 'string' || !messageId.trim()) return Promise.reject(new TypeError('messageId is required'));
    if (typeof emoji !== 'string' || !emoji.trim()) return Promise.reject(new TypeError('emoji is required'));
    return this._callTransport('setMessageReaction', [chatId, messageId, emoji], 'message reactions');
  }

  editMessage(chatId, messageId, text) {
    if (typeof chatId !== 'string' || !chatId.trim()) return Promise.reject(new TypeError('chatId is required'));
    if (typeof messageId !== 'string' || !messageId.trim()) return Promise.reject(new TypeError('messageId is required'));
    if (typeof text !== 'string' || !text.trim()) return Promise.reject(new TypeError('edited text is required'));
    return this._callTransport('editMessage', [chatId, messageId, text], 'message editing');
  }

  unsendMessage(chatId, messageId) {
    if (typeof chatId !== 'string' || !chatId.trim()) return Promise.reject(new TypeError('chatId is required'));
    if (typeof messageId !== 'string' || !messageId.trim()) return Promise.reject(new TypeError('messageId is required'));
    return this._callTransport('unsendMessage', [chatId, messageId], 'message removal');
  }

  async sendMessage(to, text, options = {}) {
    if (!this.ready) throw new Error('Client is not connected');
    if (typeof to !== 'string' || !to.trim()) throw new TypeError('Recipient is required');
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError('Message options must be an object');
    }
    const attachments = options.attachments === undefined
      ? undefined
      : normalizeAttachments(options.attachments);
    const hasAttachments = Boolean(attachments && attachments.length);
    if (typeof text !== 'string' || (!text.trim() && !hasAttachments)) {
      throw new TypeError('Message text or at least one attachment is required');
    }
    if (typeof this.transport.sendMessage !== 'function') {
      throw new Error('The configured transport does not support sending messages');
    }
    if (hasAttachments && this.transport.capabilities?.attachments !== true) {
      throw new Error('The configured transport does not support attachments');
    }
    const sendOptions = { ...options };
    if (attachments !== undefined) sendOptions.attachments = attachments;
    return this.transport.sendMessage(to, text, sendOptions);
  }

  getSession() {
    return exportSession(this.session);
  }

  async disconnect() {
    if (this.disconnectPromise) return this.disconnectPromise;

    this.manualDisconnect = true;
    this._clearReconnectTimer();
    this.disconnectPromise = (async () => {
      if (this.connectPromise) {
        try {
          await this.connectPromise;
        } catch {
          // A failed connection is already reset to idle.
        }
      }

      const previousState = this.state;
      this.state = 'disconnecting';
      this.emit('state', this.state);

      try {
        if (this.sessionStore) await this._saveSession();
        if (this.transport && typeof this.transport.disconnect === 'function') {
          await this.transport.disconnect();
        }
        this.state = 'idle';
        this.emit('state', this.state);
      } catch (error) {
        this.state = previousState === 'ready' ? 'ready' : 'idle';
        this.emit('state', this.state);
        throw error;
      }
    })();

    try {
      await this.disconnectPromise;
    } finally {
      this.disconnectPromise = null;
    }
  }
}

module.exports = { HoonIMO, normalizeDedupeOptions };
