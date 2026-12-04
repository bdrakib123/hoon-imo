'use strict';

class HoonIMOContext {
  constructor(client, chatId) {
    if (!client || typeof client.onMessage !== 'function') {
      throw new TypeError('A compatible HoonIMO client is required');
    }
    if (typeof chatId !== 'string' || !chatId.trim()) {
      throw new TypeError('chatId must be a non-empty string');
    }
    this.client = client;
    this.chatId = chatId.trim();
  }

  getCapabilities() { return this.client.getCapabilities(); }

  sendTypingIndicator() { return this.client.sendTypingIndicator(this.chatId); }

  markAsRead(messageId) { return this.client.markAsRead(this.chatId, messageId); }

  setMessageReaction(messageId, emoji) {
    return this.client.setMessageReaction(this.chatId, messageId, emoji);
  }

  editMessage(messageId, text) { return this.client.editMessage(this.chatId, messageId, text); }

  unsendMessage(messageId) { return this.client.unsendMessage(this.chatId, messageId); }

  sendMessage(text, options = {}) {
    return this.client.sendMessage(this.chatId, text, options);
  }

  onMessage(handler) {
    if (typeof handler !== 'function') throw new TypeError('Message handler must be a function');
    return this.client.onMessage(message => {
      if (message.chatId === this.chatId) handler(message);
    });
  }

  waitForMessage(options = {}) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      return Promise.reject(new TypeError('waitForMessage options must be an object'));
    }
    const { filter, ...rest } = options;
    if (filter !== undefined && typeof filter !== 'function') {
      return Promise.reject(new TypeError('waitForMessage filter must be a function'));
    }
    return this.client.waitForMessage({
      ...rest,
      filter: message => message.chatId === this.chatId && (!filter || filter(message))
    });
  }

  createMessageCollector(options = {}) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError('Collector options must be an object');
    }
    const { filter, ...rest } = options;
    if (filter !== undefined && typeof filter !== 'function') {
      throw new TypeError('Collector filter must be a function');
    }
    return this.client.createMessageCollector({
      ...rest,
      filter: message => message.chatId === this.chatId && (!filter || filter(message))
    });
  }
}

module.exports = { HoonIMOContext };
