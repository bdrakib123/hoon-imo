'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { HoonIMO } = require('../src');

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
  assert.deepEqual(sent, [{
    to: 'user-1',
    body: 'hello',
    options: { linkPreview: false }
  }]);
  await client.disconnect();
  assert.equal(client.ready, false);
});

test('shares one in-flight connection across concurrent connect calls', async () => {
  let connectCalls = 0;
  let release;
  const transport = {
    connect() {
      connectCalls += 1;
      return new Promise(resolve => { release = resolve; });
    }
  };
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
  const client = new HoonIMO({ transport: {
    async connect() { throw failure; }
  } });
  await assert.rejects(client.connect(), error => error === failure);
  assert.equal(client.state, 'idle');
  assert.equal(client.ready, false);
});
