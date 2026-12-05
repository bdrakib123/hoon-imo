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

test('applies synchronous message middleware before dispatch', async () => {
  let emitFromTransport;
  const client = new HoonIMO({
    transport: { async connect({ emit }) { emitFromTransport = emit; } }
  });
  const seen = [];
  client.useMessageMiddleware(message => ({ ...message, text: message.text.toUpperCase() }));
  client.onMessage(message => seen.push(message));
  await client.connect();
  emitFromTransport('message', makeMessage());
  assert.equal(seen.length, 1);
  assert.equal(seen[0].text, 'HELLO BOT');
  assert.equal(Object.isFrozen(seen[0]), true);
});

test('runs middleware in registration order and validates replacement messages', async () => {
  let emitFromTransport;
  const client = new HoonIMO({
    transport: { async connect({ emit }) { emitFromTransport = emit; } }
  });
  const order = [];
  const errors = [];
  client.useMessageMiddleware(message => {
    order.push('first');
    return { ...message, text: 'updated' };
  });
  client.useMessageMiddleware(message => {
    order.push('second');
    return { ...message, senderId: 'verified-sender' };
  });
  client.useMessageMiddleware(() => ({ id: 'invalid' }));
  client.on('middleware_error', error => errors.push(error));
  await client.connect();
  emitFromTransport('message', makeMessage());
  assert.deepEqual(order, ['first', 'second']);
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /chatType/);
});

test('allows middleware to drop a message without dispatching it', async () => {
  let emitFromTransport;
  const client = new HoonIMO({
    transport: { async connect({ emit }) { emitFromTransport = emit; } }
  });
  let delivered = 0;
  let dropped = 0;
  client.useMessageMiddleware(() => null);
  client.onMessage(() => { delivered += 1; });
  client.on('message_dropped', () => { dropped += 1; });
  await client.connect();
  emitFromTransport('message', makeMessage());
  assert.equal(delivered, 0);
  assert.equal(dropped, 1);
});

test('reports middleware errors and skips only the affected message', async () => {
  let emitFromTransport;
  const client = new HoonIMO({
    transport: { async connect({ emit }) { emitFromTransport = emit; } }
  });
  const failure = new Error('middleware failed');
  const errors = [];
  let delivered = 0;
  client.useMessageMiddleware(() => { throw failure; });
  client.on('middleware_error', error => errors.push(error));
  client.onMessage(() => { delivered += 1; });
  await client.connect();
  emitFromTransport('message', makeMessage());
  assert.deepEqual(errors, [failure]);
  assert.equal(delivered, 0);
});

test('requires synchronous middleware and provides independent unsubscribe handles', async () => {
  let emitFromTransport;
  const client = new HoonIMO({
    transport: { async connect({ emit }) { emitFromTransport = emit; } }
  });
  const middleware = message => message;
  const removeFirst = client.useMessageMiddleware(middleware);
  const removeSecond = client.useMessageMiddleware(middleware);
  assert.equal(removeFirst(), true);
  assert.equal(removeFirst(), false);
  const errors = [];
  client.useMessageMiddleware(async message => message);
  client.on('middleware_error', error => errors.push(error));
  await client.connect();
  emitFromTransport('message', makeMessage());
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /must be synchronous/);
  assert.equal(removeSecond(), true);
});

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

test('allows attachment-only outgoing messages for capable transports', async () => {
  const sent = [];
  const client = new HoonIMO({
    transport: {
      capabilities: { attachments: true },
      async connect() {},
      async sendMessage(to, body, options) {
        sent.push({ to, body, options });
        return { id: 'media-1' };
      }
    }
  });
  await client.connect();
  const attachments = [{ type: 'image', url: 'https://cdn.example/image.jpg' }];
  await client.sendMessage('chat-1', '', { attachments });
  assert.deepEqual(sent, [{ to: 'chat-1', body: '', options: { attachments } }]);
  await assert.rejects(client.sendMessage('chat-1', ' ', {}), /text or at least one attachment/);
  await assert.rejects(client.sendMessage('chat-1', '', { attachments: 'bad' }), /attachments must be an array/);
  await assert.rejects(client.sendMessage('chat-1', 'hello', {
    attachments: [{ type: 'image' }]
  }), /must include id or url/);
  await assert.rejects(client.sendMessage('chat-1', 'hello', {
    attachments: [{ type: 'sticker', url: 'https://cdn.example/sticker.webp' }]
  }), /unsupported type/);
  await assert.rejects(client.sendMessage('chat-1', 'hello', {
    attachments: [{ type: 'image', url: 'javascript:alert(1)' }]
  }), /url/);
  await assert.rejects(client.sendMessage('chat-1', 'hello', null), /options must be an object/);
  await assert.rejects(client.sendMessage('chat-1', 'hello', []), /options must be an object/);
});

test('rejects attachments unless the transport explicitly advertises support', async () => {
  const client = new HoonIMO({
    transport: {
      async connect() {},
      async sendMessage() { throw new Error('must not be called'); }
    }
  });
  await client.connect();
  await assert.rejects(
    client.sendMessage('chat-1', '', {
      attachments: [{ type: 'image', id: 'asset-1' }]
    }),
    /transport does not support attachments/
  );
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


test('loads a stored session before connecting and saves the updated session', async () => {
  const calls = [];
  const store = {
    async load() {
      calls.push('load');
      return { version: 1, createdAt: '2026-01-01T00:00:00.000Z', data: { account: 'test' } };
    },
    async save(session) {
      calls.push(['save', session.data.account, session.version]);
    }
  };
  const transport = {
    async connect({ session }) {
      calls.push(['connect', session.account]);
      session.refreshMarker = 'updated';
    },
    async disconnect() { calls.push('disconnect'); }
  };
  const client = new HoonIMO({ transport, sessionStore: store });
  await client.connect();
  assert.deepEqual(calls.slice(0, 3), [
    'load',
    ['connect', 'test'],
    ['save', 'test', 1]
  ]);
  await client.disconnect();
  assert.deepEqual(calls.slice(3), [
    ['save', 'test', 1],
    'disconnect'
  ]);
  assert.equal(client.getSession().data.refreshMarker, 'updated');
});

test('explicit session takes precedence over the session store', async () => {
  let loads = 0;
  let connectedSession;
  const client = new HoonIMO({
    session: { version: 1, data: { source: 'explicit' } },
    sessionStore: {
      async load() { loads += 1; return { version: 1, data: { source: 'stored' } }; },
      async save() {}
    },
    transport: { async connect({ session }) { connectedSession = session; } }
  });
  await client.connect();
  assert.equal(loads, 0);
  assert.equal(connectedSession.source, 'explicit');
});

test('validates the session store interface', () => {
  assert.throws(
    () => new HoonIMO({ sessionStore: { load() {} } }),
    /sessionStore must implement load\(\) and save\(session\)/
  );
});

test('does not connect when loading a stored session fails', async () => {
  let connectCalls = 0;
  const failure = new Error('storage unavailable');
  const client = new HoonIMO({
    sessionStore: { async load() { throw failure; }, async save() {} },
    transport: { async connect() { connectCalls += 1; } }
  });
  await assert.rejects(client.connect(), error => error === failure);
  assert.equal(connectCalls, 0);
  assert.equal(client.state, 'idle');
});


test('retries when the transport closes during the initial connection', async () => {
  let connectCalls = 0;
  const client = new HoonIMO({
    reconnect: { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 1, jitter: 0 },
    transport: {
      async connect({ emit }) {
        connectCalls += 1;
        if (connectCalls === 1) emit('close', new Error('closed during handshake'));
      }
    }
  });
  const reconnected = new Promise(resolve => client.once('reconnected', resolve));
  await assert.rejects(client.connect(), /closed during handshake/);
  await reconnected;
  assert.equal(connectCalls, 2);
  assert.equal(client.ready, true);
  await client.disconnect();
});

test('reconnects after an unexpected transport close', async () => {
  let emitFromTransport;
  let connectCalls = 0;
  const client = new HoonIMO({
    reconnect: { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 2, jitter: 0 },
    transport: {
      async connect({ emit }) {
        connectCalls += 1;
        emitFromTransport = emit;
      }
    }
  });
  await client.connect();
  const reconnected = new Promise(resolve => client.once('reconnected', resolve));
  emitFromTransport('close', new Error('network lost'));
  await reconnected;
  assert.equal(connectCalls, 2);
  assert.equal(client.ready, true);
  await client.disconnect();
});

test('stops reconnecting after the configured attempt limit', async () => {
  let emitFromTransport;
  let connectCalls = 0;
  const client = new HoonIMO({
    reconnect: { maxAttempts: 2, baseDelayMs: 1, maxDelayMs: 2, jitter: 0 },
    transport: {
      async connect({ emit }) {
        connectCalls += 1;
        emitFromTransport = emit;
        if (connectCalls > 1) throw new Error('still offline');
      }
    }
  });
  await client.connect();
  const failed = new Promise(resolve => client.once('reconnect_failed', resolve));
  emitFromTransport('close', new Error('network lost'));
  await failed;
  assert.equal(connectCalls, 3);
  assert.equal(client.ready, false);
  assert.equal(client.state, 'idle');
});

test('does not report reconnect failure after a manual disconnect', async () => {
  let emitFromTransport;
  const client = new HoonIMO({
    reconnect: { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1, jitter: 0 },
    transport: {
      async connect({ emit }) { emitFromTransport = emit; },
      async disconnect() {}
    }
  });
  let failedEvents = 0;
  client.on('reconnect_failed', () => { failedEvents += 1; });
  await client.connect();
  emitFromTransport('close', new Error('network lost'));
  await client.disconnect();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(failedEvents, 0);
  assert.equal(client.state, 'idle');
});

test('manual disconnect cancels a pending reconnect', async () => {
  let emitFromTransport;
  let connectCalls = 0;
  let disconnectCalls = 0;
  const client = new HoonIMO({
    reconnect: { maxAttempts: 2, baseDelayMs: 30, maxDelayMs: 30, jitter: 0 },
    transport: {
      async connect({ emit }) { connectCalls += 1; emitFromTransport = emit; },
      async disconnect() { disconnectCalls += 1; }
    }
  });
  await client.connect();
  emitFromTransport('close', new Error('network lost'));
  await client.disconnect();
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(connectCalls, 1);
  assert.equal(disconnectCalls, 1);
  assert.equal(client.state, 'idle');
});

test('validates constructor and reconnect option types', () => {
  assert.throws(() => new HoonIMO(null), /options must be an object/);
  assert.throws(() => new HoonIMO([]), /options must be an object/);
  assert.throws(() => new HoonIMO({ reconnect: 0 }), /reconnect must be true or an options object/);
  assert.throws(() => new HoonIMO({ reconnect: '' }), /reconnect must be true or an options object/);
  assert.doesNotThrow(() => new HoonIMO({ reconnect: false }));
});

test('validates reconnect configuration', () => {
  assert.throws(() => new HoonIMO({ reconnect: { maxAttempts: 0 } }), /maxAttempts/);
  assert.throws(() => new HoonIMO({ reconnect: { jitter: 2 } }), /jitter/);
});
