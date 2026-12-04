'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { HoonIMO } = require('../src');

function setup() {
  let emit;
  const sent = [];
  const client = new HoonIMO({ transport: {
    async connect(context) { emit = context.emit; },
    async sendMessage(to, text, options) { sent.push({ to, text, options }); return { id: 'out' }; }
  } });
  return {
    client, sent,
    async connect() { await client.connect(); },
    send(payload) { emit('message', payload); }
  };
}
const msg = (id, chatId) => ({
  id, chatId, chatType: 'private', senderId: 'user',
  contentType: 'text', text: id
});

test('forChat scopes subscriptions and outgoing messages', async () => {
  const f = setup();
  await f.connect();
  const chat = f.client.forChat('chat-a');
  const seen = [];
  chat.onMessage(message => seen.push(message.id));
  f.send(msg('wrong', 'chat-b'));
  f.send(msg('right', 'chat-a'));
  await chat.sendMessage('hello');
  assert.deepEqual(seen, ['right']);
  assert.deepEqual(f.sent, [{ to: 'chat-a', text: 'hello', options: {} }]);
  await f.client.disconnect();
});

test('forChat waitForMessage and collector remain scoped', async () => {
  const f = setup();
  await f.connect();
  const chat = f.client.forChat('chat-a');
  const waiting = chat.waitForMessage({ timeout: 100 });
  f.send(msg('other', 'chat-b'));
  f.send(msg('target', 'chat-a'));
  assert.equal((await waiting).id, 'target');

  const collector = chat.createMessageCollector({ max: 1 });
  const ended = new Promise(resolve => collector.once('end', (items, reason) => resolve({ items, reason })));
  f.send(msg('other-2', 'chat-b'));
  f.send(msg('target-2', 'chat-a'));
  const result = await ended;
  assert.equal(result.reason, 'limit');
  assert.equal(result.items[0].chatId, 'chat-a');
  await f.client.disconnect();
});

test('forChat validates chat identifiers and callbacks', () => {
  const f = setup();
  assert.throws(() => f.client.forChat(' '), /chatId/);
  assert.throws(() => f.client.forChat('chat').createMessageCollector({ filter: 'bad' }), /filter/);
});
