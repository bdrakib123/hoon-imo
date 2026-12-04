'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { makeTessaAdapter, toTessaEvent } = require('../src/tessa-adapter');
function makeClient() {
  const emitter = new EventEmitter();
  return { emitter, onMessage(fn) { emitter.on('message', fn); return () => emitter.off('message', fn); },
    async sendMessage(to, text, options) { return { id: 'out-1', to, text, options }; } };
}
const message = { id: 'in-1', chatId: 'group-1', chatType: 'group', senderId: 'user-2', contentType: 'text', text: 'hello', timestamp: 1764800000000 };
test('maps canonical message to TESSA event', () => {
  const event = toTessaEvent(message, 'bot-1');
  assert.equal(event.threadID, 'group-1'); assert.equal(event.senderID, 'user-2');
  assert.equal(event.userID, 'bot-1'); assert.equal(event.body, 'hello');
  assert.equal(event.messageID, 'in-1'); assert.equal(event.isGroup, true);
});
test('listenMqtt forwards messages and stop unsubscribes', () => {
  const client = makeClient(); const api = makeTessaAdapter(client, { userId: 'bot-1' }); const seen = [];
  const listener = api.listenMqtt((error, event) => { assert.equal(error, null); seen.push(event); });
  client.emitter.emit('message', message); assert.equal(seen.length, 1);
  listener.stop(); client.emitter.emit('message', message); assert.equal(seen.length, 1);
});
test('prevents duplicate active listeners', () => {
  const api = makeTessaAdapter(makeClient()); api.listenMqtt(() => {});
  assert.throws(() => api.listenMqtt(() => {}), /already active/); api.disconnectListener();
});
test('sends TESSA text messages through HoonIMO', async () => {
  const api = makeTessaAdapter(makeClient()); const result = await api.sendMessage({ body: 'hello' }, 'chat-9');
  assert.equal(result.messageID, 'out-1'); assert.equal(result.threadID, 'chat-9'); assert.equal(result.raw.text, 'hello');
});
test('rejects empty text messages', async () => {
  const api = makeTessaAdapter(makeClient()); await assert.rejects(api.sendMessage({ body: ' ' }, 'chat-9'), /body is required/);
});
