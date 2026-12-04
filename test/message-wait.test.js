'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { HoonIMO } = require('../src');

function makeClient() {
  let emit;
  const client = new HoonIMO({ transport: { async connect(context) { emit = context.emit; } } });
  return { client, connect: () => client.connect(), send: payload => emit('message', payload) };
}

const msg = (id, extra = {}) => ({
  id, chatId: 'chat-1', chatType: 'private', senderId: 'user-1',
  contentType: 'text', text: id, ...extra
});

test('waitForMessage resolves only after its filter matches', async () => {
  const fixture = makeClient();
  await fixture.connect();
  const waiting = fixture.client.waitForMessage({
    filter: message => message.senderId === 'wanted',
    timeout: 100
  });
  fixture.send(msg('ignored'));
  fixture.send(msg('match', { senderId: 'wanted' }));
  const result = await waiting;
  assert.equal(result.id, 'match');
  assert.equal(fixture.client.listenerCount('message'), 0);
  await fixture.client.disconnect();
});

test('waitForMessage rejects with a stable timeout code and cleans up', async () => {
  const fixture = makeClient();
  await fixture.connect();
  await assert.rejects(
    fixture.client.waitForMessage({ timeout: 5 }),
    error => error.code === 'ERR_MESSAGE_TIMEOUT'
  );
  assert.equal(fixture.client.listenerCount('message'), 0);
  await fixture.client.disconnect();
});

test('waitForMessage supports AbortSignal', async () => {
  const fixture = makeClient();
  await fixture.connect();
  const controller = new AbortController();
  const waiting = fixture.client.waitForMessage({ signal: controller.signal });
  controller.abort();
  await assert.rejects(waiting, error => error.name === 'AbortError');
  assert.equal(fixture.client.listenerCount('message'), 0);
  await fixture.client.disconnect();
});

test('waitForMessage rejects invalid and asynchronous filters', async () => {
  const fixture = makeClient();
  await fixture.connect();
  await assert.rejects(fixture.client.waitForMessage({ filter: async () => true }), /synchronous/);
  await assert.rejects(fixture.client.waitForMessage({ filter: 'bad' }), /filter/);
  await assert.rejects(fixture.client.waitForMessage({ timeout: -1 }), /timeout/);
  await fixture.client.disconnect();
});

test('createMessageCollector is exposed on the public client', async () => {
  const fixture = makeClient();
  await fixture.connect();
  const collector = fixture.client.createMessageCollector({ max: 1 });
  const ended = new Promise(resolve => collector.once('end', (_items, reason) => resolve(reason)));
  fixture.send(msg('one'));
  assert.equal(await ended, 'limit');
  await fixture.client.disconnect();
});
