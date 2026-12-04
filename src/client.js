'use strict';

const { EventEmitter } = require('node:events');
const { exportSession, importSession } = require('./session');
const { normalizeMessage } = require('./message');

class HoonIMO extends EventEmitter {
  constructor(options = {}) {
    super();
    this.options = options;
    this.transport = options.transport || null;
    this.sessionStore = options.sessionStore || null;
    if (this.sessionStore && (
      typeof this.sessionStore.load !== 'function' ||
      typeof this.sessionStore.save !== 'function'
    )) {
      throw new TypeError('sessionStore must implement load() and save(session)');
    }
    this.session = options.session ? importSession(options.session) : {};
    this.hasInitialSession = Boolean(options.session);
    this.connectPromise = null;
    this.disconnectPromise = null;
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

  async connect() {
    if (!this.transport || typeof this.transport.connect !== 'function') {
      throw new Error('IMO transport is not implemented yet; no login protocol is bundled.');
    }
    if (this.disconnectPromise || this.state === 'disconnecting') {
      throw new Error('Client is disconnecting');
    }
    if (this.ready) return;
    if (this.connectPromise) return this.connectPromise;

    this.state = 'connecting';
    this.emit('state', this.state);

    this.connectPromise = (async () => {
      try {
        if (this.sessionStore && !this.hasInitialSession) {
          await this._loadSession();
        }
        await this.transport.connect({
          session: this.session,
          emit: (event, payload) => {
            if (event !== 'message') {
              this.emit(event, payload);
              return;
            }
            const message = normalizeMessage(payload);
            this.emit('message', message);
            this.emit(message.chatType === 'group' ? 'group_message' : 'private_message', message);
          }
        });
        await this._saveSession();
        this.state = 'ready';
        this.emit('state', this.state);
        this.emit('ready');
      } catch (error) {
        this.state = 'idle';
        this.emit('state', this.state);
        if (this.listenerCount('error') > 0) this.emit('error', error);
        throw error;
      } finally {
        this.connectPromise = null;
      }
    })();

    return this.connectPromise;
  }

  async sendMessage(to, text, options = {}) {
    if (!this.ready) throw new Error('Client is not connected');
    if (typeof to !== 'string' || !to.trim()) throw new TypeError('Recipient is required');
    if (typeof text !== 'string' || !text.trim()) throw new TypeError('Message text is required');
    if (typeof this.transport.sendMessage !== 'function') {
      throw new Error('The configured transport does not support sending messages');
    }
    return this.transport.sendMessage(to, text, options);
  }

  getSession() {
    return exportSession(this.session);
  }

  async disconnect() {
    if (this.disconnectPromise) return this.disconnectPromise;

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
        // Persist before closing so a storage failure does not silently lose state.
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

module.exports = { HoonIMO };
