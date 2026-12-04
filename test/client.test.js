'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { HoonIMO } = require('../src');

function makeMessage(overrides = {}) {
  return {
    id: 'msg-1', chatId: 'chat-1', chatType: 'private', senderId: 'user-2',
    contentType: 'text', text: 'Hello bot', timestamp: 1764800000000, ...overrides
  };
}

test('does not pretend to connect without a verified transport', async () => {
  const client = new HoonIMO();
  await assert.rejects(client.connect(), /IMO transport is not implemented yet/);
  assert.equal(client.ready, false);
});

test('delegates connection and message sending to configured transport', async () => {
  const sent = [];
  const transport = {
    async connect() {},
    async sendMessage(to, body, options) {
      sent.push({ to, body, options });
      return { id: 'test-message' };
    },
    async disconnect() {}
  };
  const client = new HoonIMO({ transport });
  await client.connect();
  assert.equal(client.ready, true);
  const result = await client.sendMessage('user-1', 'hello', { linkPreview: false });
  assert.equal(result.id, 'test-message');
  assert.deepEqual(sent, [{ to: 'user-1', body: 'hello', options: { linkPreview: false } }]);
  await client.disconnect();
  assert.equal(client.ready, false);
});

test('shares one in-flight connection across concurrent connect calls', async () => {
  let connectCalls = 0;
  let release;
  const transport = { connect() { connectCalls += 1; return new Promise(resolve => { release = resolve; }); } };
  const client = new HoonIMO({ transport });
  const first = client.connect();
  const second = client.connect();
  assert.equal(connectCalls, 1);
  release();
  await Promise.all([first, second]);
  assert.equal(client.ready, true);
});

test('resets state and preserves the original error when connection fails', async () => {
  const failure = new Error('test connection failure');
  const client = new HoonIMO({ transport: { async connect() { throw failure; } } });
  await assert.rejects(client.connect(), error => error === failure);
  assert.equal(client.state, 'idle');
  assert.equal(client.ready, false);
});

test('shares concurrent disconnect calls and blocks reconnect while disconnecting', async () => {
  let disconnectCalls = 0;
  let releaseDisconnect;
  const client = new HoonIMO({ transport: {
    async connect() {},
    disconnect() { disconnectCalls += 1; return new Promise(resolve => { releaseDisconnect = resolve; }); }
  } });
  await client.connect();
  const first = client.disconnect();
  const second = client.disconnect();
  assert.equal(disconnectCalls, 1);
  assert.equal(client.state, 'disconnecting');
  await assert.rejects(client.connect(), /Client is disconnecting/);
  releaseDisconnect();
  await Promise.all([first, second]);
  assert.equal(client.state, 'idle');
  assert.equal(client.ready, false);
});

test('keeps ready state when transport disconnect fails', async () => {
  const failure = new Error('disconnect failed');
  const client = new HoonIMO({ transport: { async connect() {}, async disconnect() { throw failure; } } });
  await client.connect();
  await assert.rejects(client.disconnect(), error => error === failure);
  assert.equal(client.ready, true);
});

test('normalizes and emits incoming private messages', async () => {
  let emitFromTransport;
  const client = new HoonIMO({ transport: { async connect({ emit }) { emitFromTransport = emit; } } });
  const all = [];
  const privateMessages = [];
  client.onMessage(message => all.push(message));
  client.on('private_message', message => privateMessages.push(message));
  await client.connect();
  const incoming = makeMessage();
  emitFromTransport('message', incoming);
  assert.deepEqual(all, [incoming]);
  assert.deepEqual(privateMessages, [incoming]);
  assert.equal(Object.isFrozen(all[0]), true);
});

test('emits group messages on both generic and group-specific events', async () => {
  let emitFromTransport;
  const client = new HoonIMO({ transport: { async connect({ emit }) { emitFromTransport = emit; } } });
  const generic = [];
  const groups = [];
  client.on('message', message => generic.push(message));
  client.on('group_message', message => groups.push(message));
  await client.connect();
  emitFromTransport('message', makeMessage({ chatType: 'group', chatId: 'group-9' }));
  assert.equal(generic.length, 1);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].chatType, 'group');
});

test('onMessage returns an unsubscribe function', async () => {
  let emitFromTransport;
  const client = new HoonIMO({ transport: { async connect({ emit }) { emitFromTransport = emit; } } });
  let calls = 0;
  const unsubscribe = client.onMessage(() => { calls += 1; });
  await client.connect();
  unsubscribe();
  emitFromTransport('message', makeMessage());
  assert.equal(calls, 0);
});

test('rejects non-function message handlers', () => {
  const client = new HoonIMO();
  assert.throws(() => client.onMessage('not a function'), /Message handler must be a function/);
});
