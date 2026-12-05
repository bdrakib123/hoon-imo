'use strict';

const { EventEmitter } = require('node:events');
const { normalizeMessage } = require('./message');

function toTessaEvent(message, ownUserId = '') {
  message = normalizeMessage(message);
  const event = {
    type: 'message',
    threadID: message.chatId,
    senderID: message.senderId,
    userID: ownUserId || message.senderId,
    author: message.senderId,
    body: message.text || '',
    messageID: message.id,
    isGroup: message.chatType === 'group',
    timestamp: typeof message.timestamp === 'number' ? message.timestamp :
      message.timestamp ? Date.parse(message.timestamp) || 0 : Date.now()
  };

  if (message.replyTo) event.replyTo = message.replyTo;
  if (message.attachments) {
    event.attachments = message.attachments.map(attachment => ({
      type: attachment.type,
      ...(attachment.id ? { ID: attachment.id } : {}),
      ...(attachment.url ? { url: attachment.url } : {}),
      ...(attachment.name ? { filename: attachment.name, name: attachment.name } : {}),
      ...(attachment.mimeType ? { mimeType: attachment.mimeType } : {}),
      ...(attachment.size !== undefined ? { size: attachment.size } : {})
    }));
  }
  return event;
}

// Small FCA-compatible bridge; no IMO login or network protocol is implemented.
function makeTessaAdapter(client, options = {}) {
  if (!client || typeof client.onMessage !== 'function' || typeof client.sendMessage !== 'function') {
    throw new TypeError('A compatible HoonIMO client is required');
  }
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('TESSA adapter options must be an object');
  }
  const emitter = new EventEmitter();
  const ownUserId = typeof options.userId === 'string' ? options.userId : '';
  let activeStop = null;

  function stopActiveListener() {
    if (activeStop) {
      const stop = activeStop;
      activeStop = null;
      stop();
    }
  }

  function callChatAction(method, args, label) {
    if (typeof client[method] !== 'function') {
      return Promise.reject(new Error(`The configured HoonIMO client does not support ${label}`));
    }
    return Promise.resolve().then(() => client[method](...args));
  }

  return {
    emitter,
    getCurrentUserID: () => ownUserId,
    get currentUserID() { return ownUserId; },
    listenMqtt(callback) {
      if (typeof callback !== 'function') throw new TypeError('listenMqtt callback must be a function');
      if (activeStop) throw new Error('TESSA adapter listener is already active');

      const unsubscribe = client.onMessage(message => {
        let event;
        try {
          event = toTessaEvent(message, ownUserId);
          emitter.emit('event', event);
        } catch (error) {
          callback(error);
          return;
        }
        callback(null, event);
      });
      const onClientError = error => {
        if (emitter.listenerCount('error') > 0) emitter.emit('error', error);
        callback(error instanceof Error ? error : new Error(String(error)));
      };
      const listensForErrors = typeof client.on === 'function' && typeof client.off === 'function';
      if (listensForErrors) client.on('error', onClientError);
      let stopped = false;
      const stop = () => {
        if (stopped) return;
        stopped = true;
        unsubscribe();
        if (listensForErrors) client.off('error', onClientError);
        if (activeStop === stop) activeStop = null;
      };
      activeStop = stop;
      return { stop };
    },
    async sendMessage(form, threadID, callback) {
      let callbackCalled = false;
      const notify = (error, result) => {
        if (typeof callback === 'function' && !callbackCalled) {
          callbackCalled = true;
          callback(error, result);
        }
      };

      try {
        const data = typeof form === 'string' ? { body: form } : { ...(form || {}) };
        const body = data.body ?? data.text ?? data.caption ?? '';
        const attachments = data.attachments === undefined
          ? (data.attachment === undefined ? [] : [data.attachment])
          : data.attachments;

        if (typeof body !== 'string') throw new TypeError('TESSA message body must be a string');
        if (!Array.isArray(attachments)) throw new TypeError('TESSA attachments must be an array');
        if (!body.trim() && attachments.length === 0) {
          throw new TypeError('TESSA message needs text or at least one attachment');
        }
        if (attachments.length) {
          const capabilities = typeof client.getCapabilities === 'function'
            ? client.getCapabilities() || {}
            : {};
          if (capabilities.attachments !== true) {
            throw new Error('The configured HoonIMO client does not support attachments');
          }
        }
        if (typeof threadID !== 'string' || !threadID.trim()) {
          throw new TypeError('TESSA threadID must be a non-empty string');
        }
        if (data.replyTo !== undefined &&
            (typeof data.replyTo !== 'string' || !data.replyTo.trim())) {
          throw new TypeError('TESSA replyTo must be a non-empty string');
        }

        const sendOptions = { ...data, replyTo: data.replyTo || null };
        delete sendOptions.body;
        delete sendOptions.text;
        delete sendOptions.caption;
        delete sendOptions.attachment;
        if (attachments.length) sendOptions.attachments = attachments;
        else delete sendOptions.attachments;

        const raw = await client.sendMessage(threadID, body, sendOptions);

        const result = {
          messageID: raw && (raw.id || raw.messageId) || null,
          threadID,
          raw
        };
        notify(null, result);
        return result;
      } catch (error) {
        notify(error);
        throw error;
      }
    },
    getCapabilities() {
      const capabilities = typeof client.getCapabilities === 'function'
        ? client.getCapabilities() || {}
        : {};
      return Object.freeze({
        sendMessage: typeof client.sendMessage === 'function',
        attachments: capabilities.attachments === true,
        typing: typeof client.sendTypingIndicator === 'function',
        readReceipts: typeof client.markAsRead === 'function',
        reactions: typeof client.setMessageReaction === 'function',
        editMessage: typeof client.editMessage === 'function',
        unsendMessage: typeof client.unsendMessage === 'function'
      });
    },
    sendTypingIndicator(threadID) {
      return callChatAction('sendTypingIndicator', [threadID], 'typing indicators');
    },
    markAsRead(threadID, messageID) {
      return callChatAction('markAsRead', [threadID, messageID], 'read receipts');
    },
    setMessageReaction(threadID, messageID, emoji) {
      return callChatAction('setMessageReaction', [threadID, messageID, emoji], 'message reactions');
    },
    editMessage(threadID, messageID, text) {
      return callChatAction('editMessage', [threadID, messageID, text], 'message editing');
    },
    unsendMessage(threadID, messageID) {
      return callChatAction('unsendMessage', [threadID, messageID], 'message removal');
    },
    disconnectListener() {
      stopActiveListener();
      emitter.removeAllListeners();
    }
  };
}

module.exports = { makeTessaAdapter, toTessaEvent };
