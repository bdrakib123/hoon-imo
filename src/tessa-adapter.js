'use strict';

const { EventEmitter } = require('node:events');

function toTessaEvent(message, ownUserId = '') {
  return {
    type: 'message', threadID: message.chatId, senderID: message.senderId,
    userID: ownUserId || message.senderId, author: message.senderId,
    body: message.text || '', messageID: message.id,
    isGroup: message.chatType === 'group',
    timestamp: typeof message.timestamp === 'number' ? message.timestamp :
      message.timestamp ? Date.parse(message.timestamp) || 0 : Date.now()
  };
}

// Small FCA-compatible bridge; no IMO login or network protocol is implemented.
function makeTessaAdapter(client, options = {}) {
  if (!client || typeof client.onMessage !== 'function' || typeof client.sendMessage !== 'function') {
    throw new TypeError('A compatible HoonIMO client is required');
  }
  const emitter = new EventEmitter();
  const ownUserId = typeof options.userId === 'string' ? options.userId : '';
  let unsubscribe = null;
  return {
    emitter,
    getCurrentUserID: () => ownUserId,
    get currentUserID() { return ownUserId; },
    listenMqtt(callback) {
      if (typeof callback !== 'function') throw new TypeError('listenMqtt callback must be a function');
      if (unsubscribe) throw new Error('TESSA adapter listener is already active');
      unsubscribe = client.onMessage(message => {
        const event = toTessaEvent(message, ownUserId);
        emitter.emit('event', event);
        callback(null, event);
      });
      return { stop: () => { if (unsubscribe) unsubscribe(); unsubscribe = null; } };
    },
    async sendMessage(form, threadID, callback) {
      const data = typeof form === 'string' ? { body: form } : { ...(form || {}) };
      const body = data.body ?? data.text ?? data.caption;
      if (typeof body !== 'string' || !body.trim()) throw new TypeError('TESSA text message body is required');
      try {
        const raw = await client.sendMessage(String(threadID), body, { replyTo: data.replyTo || null });
        const result = { messageID: raw && (raw.id || raw.messageId) || null, threadID: String(threadID), raw };
        if (typeof callback === 'function') callback(null, result);
        return result;
      } catch (error) {
        if (typeof callback === 'function') callback(error);
        throw error;
      }
    },
    disconnectListener() {
      if (unsubscribe) unsubscribe();
      unsubscribe = null;
      emitter.removeAllListeners();
    }
  };
}

module.exports = { makeTessaAdapter, toTessaEvent };
