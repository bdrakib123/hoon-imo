'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { makeTessaAdapter, toTessaEvent } = require('../src/tessa-adapter');

function makeClient() {
  const emitter = new EventEmitter();
  const sent = [];
  return {
    emitter,
    sent,
    getCapabilities() { return { attachments: true }; },
    onMessage(fn) {
      emitter.on('message', fn);
      return () => emitter.off('message', fn);
    },
    async sendMessage(to, text, options) {
      sent.push({ to, text, options });
      return { id: 'out-1', to, text, options };
    }
  };
}

const message = {
  id: 'in-1', chatId: 'group-1', chatType: 'group', senderId: 'user-2',
  contentType: 'text', text: 'hello', timestamp: 1764800000000,
  replyTo: 'parent-1',
  attachments: [{ type: 'image', id: 'asset-1', url: 'https://cdn.example/photo.jpg', name: 'photo.jpg' }]
};

test('maps group message, reply reference and media metadata to TESSA event', () => {
  const event = toTessaEvent(message, 'bot-1');
  assert.equal(event.threadID, 'group-1');
  assert.equal(event.senderID, 'user-2');
  assert.equal(event.userID, 'bot-1');
  assert.equal(event.body, 'hello');
  assert.equal(event.messageID, 'in-1');
  assert.equal(event.isGroup, true);
  assert.equal(event.replyTo, 'parent-1');
  assert.deepEqual(event.attachments[0], {
    type: 'image', ID: 'asset-1', url: 'https://cdn.example/photo.jpg', filename: 'photo.jpg', name: 'photo.jpg'
  });
});

test('validates exported TESSA event input with the canonical message contract', () => {
  assert.throws(() => toTessaEvent({ id: 'missing-fields' }), /chatType/);
});

test('rejects invalid adapter options', () => {
  assert.throws(() => makeTessaAdapter(makeClient(), null), /options must be an object/);
  assert.throws(() => makeTessaAdapter(makeClient(), []), /options must be an object/);
});

test('maps private messages without marking them as groups', () => {
  const event = toTessaEvent({ ...message, chatType: 'private', chatId: 'dm-1', attachments: undefined });
  assert.equal(event.threadID, 'dm-1');
  assert.equal(event.isGroup, false);
  assert.equal(event.attachments, undefined);
});

test('listenMqtt forwards messages and stop unsubscribes idempotently', () => {
  const client = makeClient();
  const api = makeTessaAdapter(client, { userId: 'bot-1' });
  const seen = [];
  const listener = api.listenMqtt((error, event) => {
    assert.equal(error, null);
    seen.push(event);
  });
  client.emitter.emit('message', message);
  assert.equal(seen.length, 1);
  listener.stop();
  listener.stop();
  client.emitter.emit('message', message);
  assert.equal(seen.length, 1);
});

test('prevents duplicate active listeners and allows a fresh listener after stop', () => {
  const client = makeClient();
  const api = makeTessaAdapter(client);
  const first = api.listenMqtt(() => {});
  assert.throws(() => api.listenMqtt(() => {}), /already active/);
  first.stop();
  const second = api.listenMqtt(() => {});
  second.stop();
});

test('disconnectListener tears down the active listener and event listeners', () => {
  const client = makeClient();
  const api = makeTessaAdapter(client);
  let calls = 0;
  api.emitter.on('event', () => { calls += 1; });
  const listener = api.listenMqtt(() => { calls += 1; });
  api.disconnectListener();
  client.emitter.emit('message', message);
  listener.stop();
  assert.equal(calls, 0);
  assert.equal(api.emitter.listenerCount('event'), 0);
});

test('sends TESSA text and reply reference through HoonIMO', async () => {
  const client = makeClient();
  const api = makeTessaAdapter(client);
  const result = await api.sendMessage({ body: 'hello', replyTo: 'parent-9' }, 'chat-9');
  assert.equal(result.messageID, 'out-1');
  assert.equal(result.threadID, 'chat-9');
  assert.equal(client.sent[0].options.replyTo, 'parent-9');
});

test('preserves additional transport-specific send options', async () => {
  const client = makeClient();
  const api = makeTessaAdapter(client);
  await api.sendMessage({
    body: 'hello',
    mentions: ['user-7'],
    linkPreview: false,
    metadata: { source: 'tessa' }
  }, 'chat-9');
  assert.deepEqual(client.sent[0].options, {
    mentions: ['user-7'],
    linkPreview: false,
    metadata: { source: 'tessa' },
    replyTo: null
  });
});

test('forwards attachment-only and text-plus-attachment messages', async () => {
  const client = makeClient();
  const api = makeTessaAdapter(client);
  const attachment = { type: 'image', url: 'https://cdn.example/image.jpg' };
  await api.sendMessage({ attachments: [attachment] }, 'chat-9');
  await api.sendMessage({ body: 'caption', attachments: [attachment] }, 'chat-9');
  assert.equal(client.sent[0].text, '');
  assert.deepEqual(client.sent[0].options.attachments, [attachment]);
  assert.equal(client.sent[1].text, 'caption');
});

test('rejects TESSA attachments when the client does not advertise support', async () => {
  const client = makeClient();
  client.getCapabilities = () => ({ attachments: false });
  const api = makeTessaAdapter(client);
  await assert.rejects(
    api.sendMessage({ attachments: [{ type: 'image', id: 'asset-1' }] }, 'chat-9'),
    /client does not support attachments/
  );
});

test('rejects empty messages, invalid attachments and missing thread IDs', async () => {
  const api = makeTessaAdapter(makeClient());
  await assert.rejects(api.sendMessage({ body: ' ' }, 'chat-9'), /needs text or at least one attachment/);
  await assert.rejects(api.sendMessage({ body: 'hello', attachments: 'bad' }, 'chat-9'), /attachments must be an array/);
  await assert.rejects(api.sendMessage({ body: 'hello' }, ''), /threadID/);
});

test('invokes the callback once on transport errors', async () => {
  const failure = new Error('send failed');
  const client = makeClient();
  client.sendMessage = async () => { throw failure; };
  const api = makeTessaAdapter(client);
  let calls = 0;
  await assert.rejects(api.sendMessage({ body: 'hello' }, 'chat-9', error => {
    calls += 1;
    assert.equal(error, failure);
  }), error => error === failure);
  assert.equal(calls, 1);
});


test('invokes the callback once with the result after a successful send', async () => {
  const api = makeTessaAdapter(makeClient());
  let calls = 0;
  const result = await api.sendMessage({ body: 'hello' }, 'chat-9', (error, value) => {
    calls += 1;
    assert.equal(error, null);
    assert.equal(value.threadID, 'chat-9');
    assert.equal(value.messageID, 'out-1');
  });
  assert.equal(result.messageID, 'out-1');
  assert.equal(calls, 1);
});

test('invokes the callback for validation errors', async () => {
  const api = makeTessaAdapter(makeClient());
  let calls = 0;
  const failure = await api.sendMessage({ body: ' ' }, 'chat-9', error => {
    calls += 1;
    assert.match(error.message, /needs text or at least one attachment/);
  }).catch(error => error);
  assert.match(failure.message, /needs text or at least one attachment/);
  assert.equal(calls, 1);
});


test('exposes optional chat actions and capability detection through the TESSA adapter', async () => {
  const calls = [];
  const client = makeClient();
  client.getCapabilities = () => ({ attachments: true });
  client.sendTypingIndicator = async chatId => calls.push(['typing', chatId]);
  client.markAsRead = async (chatId, messageId) => calls.push(['read', chatId, messageId]);
  client.setMessageReaction = async (chatId, messageId, emoji) => calls.push(['reaction', chatId, messageId, emoji]);
  client.editMessage = async (chatId, messageId, text) => calls.push(['edit', chatId, messageId, text]);
  client.unsendMessage = async (chatId, messageId) => calls.push(['unsend', chatId, messageId]);
  const api = makeTessaAdapter(client);
  assert.deepEqual(api.getCapabilities(), {
    sendMessage: true, attachments: true, typing: true, readReceipts: true,
    reactions: true, editMessage: true, unsendMessage: true
  });
  await api.sendTypingIndicator('chat-1');
  await api.markAsRead('chat-1', 'msg-1');
  await api.setMessageReaction('chat-1', 'msg-2', '👍');
  await api.editMessage('chat-1', 'msg-3', 'edited');
  await api.unsendMessage('chat-1', 'msg-4');
  assert.deepEqual(calls, [
    ['typing', 'chat-1'], ['read', 'chat-1', 'msg-1'],
    ['reaction', 'chat-1', 'msg-2', '👍'], ['edit', 'chat-1', 'msg-3', 'edited'],
    ['unsend', 'chat-1', 'msg-4']
  ]);
});

test('handles a compatible client returning no capability metadata', () => {
  const client = makeClient();
  client.getCapabilities = () => null;
  const api = makeTessaAdapter(client);
  assert.deepEqual(api.getCapabilities(), {
    sendMessage: true, attachments: false, typing: false, readReceipts: false,
    reactions: false, editMessage: false, unsendMessage: false
  });
});

test('reports unsupported TESSA adapter actions without pretending they worked', async () => {
  const api = makeTessaAdapter(makeClient());
  assert.equal(api.getCapabilities().reactions, false);
  await assert.rejects(api.setMessageReaction('chat-1', 'msg-1', '👍'), /does not support/);
});


test('forwards client errors to the FCA-style listener callback and cleans up', () => {
  const client = makeClient();
  const errors = new EventEmitter();
  client.on = errors.on.bind(errors);
  client.off = errors.off.bind(errors);
  const api = makeTessaAdapter(client);
  const failure = new Error('transport disconnected');
  const seen = [];
  const listener = api.listenMqtt(error => seen.push(error));
  errors.emit('error', failure);
  assert.deepEqual(seen, [failure]);
  listener.stop();
  errors.emit('error', new Error('after stop'));
  assert.deepEqual(seen, [failure]);
});


test('does not call the TESSA callback twice when the callback itself throws', () => {
  const client = makeClient();
  const api = makeTessaAdapter(client);
  let calls = 0;
  const failure = new Error('consumer callback failed');
  api.listenMqtt(() => {
    calls += 1;
    throw failure;
  });
  assert.throws(() => client.emitter.emit('message', message), error => error === failure);
  assert.equal(calls, 1);
  api.disconnectListener();
});
