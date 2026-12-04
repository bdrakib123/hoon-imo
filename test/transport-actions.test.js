'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { HoonIMO } = require('../src');

test('delegates optional chat actions only to explicitly configured transport methods', async () => {
  const calls = [];
  const client = new HoonIMO({ transport: {
    async connect() {},
    async sendTypingIndicator(chatId) { calls.push(['typing', chatId]); },
    async markAsRead(chatId, messageId) { calls.push(['read', chatId, messageId]); },
    async setMessageReaction(chatId, messageId, emoji) { calls.push(['react', chatId, messageId, emoji]); },
    async editMessage(chatId, messageId, text) { calls.push(['edit', chatId, messageId, text]); },
    async unsendMessage(chatId, messageId) { calls.push(['unsend', chatId, messageId]); }
  } });
  const chat = client.forChat('chat-1');
  await client.connect();
  assert.deepEqual(chat.getCapabilities(), {
    sendMessage: false, attachments: false, typing: true, readReceipts: true,
    reactions: true, editMessage: true, unsendMessage: true
  });
  await chat.sendTypingIndicator();
  await chat.markAsRead('msg-1');
  await chat.setMessageReaction('msg-2', '👍');
  await chat.editMessage('msg-3', 'edited');
  await chat.unsendMessage('msg-4');
  assert.deepEqual(calls, [
    ['typing', 'chat-1'], ['read', 'chat-1', 'msg-1'],
    ['react', 'chat-1', 'msg-2', '👍'], ['edit', 'chat-1', 'msg-3', 'edited'],
    ['unsend', 'chat-1', 'msg-4']
  ]);
  await client.disconnect();
});

test('optional actions fail clearly when unsupported or disconnected', async () => {
  const client = new HoonIMO({ transport: { async connect() {} } });
  await assert.rejects(client.sendTypingIndicator('chat-1'), /not connected/);
  await client.connect();
  await assert.rejects(client.setMessageReaction('chat-1', 'msg-1', '👍'), /does not support/);
  await assert.rejects(client.editMessage('', 'msg-1', 'text'), /chatId/);
  await client.disconnect();
});
