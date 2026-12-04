'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { HoonIMO } = require('../src');

function fixture(options = {}) {
  let emit;
  const client = new HoonIMO({
    ...options,
    transport: { async connect(context) { emit = context.emit; } }
  });
  return { client, connect: () => client.connect(), send: payload => emit('message', payload) };
}
const payload = (id, chatId = 'chat') => ({
  id, chatId, chatType: 'private', senderId: 'user', contentType: 'text', text: id
});

test('deduplicate suppresses repeated IDs in the same chat', async () => {
  const f = fixture({ deduplicate: true });
  const received = [];
  const duplicates = [];
  f.client.onMessage(message => received.push(message.id));
  f.client.on('duplicate_message', message => duplicates.push(message.id));
  await f.connect();
  f.send(payload('same'));
  f.send(payload('same'));
  f.send(payload('same', 'other-chat'));
  assert.deepEqual(received, ['same', 'same']);
  assert.deepEqual(duplicates, ['same']);
  await f.client.disconnect();
});

test('dedupe cache is bounded and can be disabled', async () => {
  const f = fixture({ deduplicate: { maxSize: 1, ttlMs: 1000 } });
  const received = [];
  f.client.onMessage(message => received.push(message.id));
  await f.connect();
  f.send(payload('one'));
  f.send(payload('two'));
  f.send(payload('one'));
  assert.deepEqual(received, ['one', 'two', 'one']);
  await f.client.disconnect();

  const plain = fixture();
  const count = [];
  plain.client.onMessage(message => count.push(message.id));
  await plain.connect();
  plain.send(payload('x'));
  plain.send(payload('x'));
  assert.deepEqual(count, ['x', 'x']);
  await plain.client.disconnect();
});

test('validates deduplication options', () => {
  assert.throws(() => new HoonIMO({ deduplicate: 'yes' }), /deduplicate/);
  assert.throws(() => new HoonIMO({ deduplicate: { maxSize: 0 } }), /maxSize/);
  assert.throws(() => new HoonIMO({ deduplicate: { ttlMs: -1 } }), /ttlMs/);
});
