'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { MessageCollector } = require('../src/collector');

function makeClient() {
  const emitter = new EventEmitter();
  return {
    emitter,
    onMessage(handler) {
      emitter.on('message', handler);
      return () => emitter.off('message', handler);
    }
  };
}

const message = text => ({ id: text, text });

test('collects matching messages and stops at max', () => {
  const client = makeClient();
  const collector = new MessageCollector(client, {
    filter: item => item.text.startsWith('!'),
    max: 2
  });
  const collected = [];
  let ended;
  collector.on('collect', item => collected.push(item.text));
  collector.on('end', (items, reason) => { ended = { items, reason }; });
  client.emitter.emit('message', message('hello'));
  client.emitter.emit('message', message('!one'));
  client.emitter.emit('message', message('!two'));
  client.emitter.emit('message', message('!three'));
  assert.deepEqual(collected, ['!one', '!two']);
  assert.equal(ended.reason, 'limit');
  assert.equal(ended.items.length, 2);
  assert.equal(client.emitter.listenerCount('message'), 0);
});

test('manual stop is idempotent and returns a snapshot', () => {
  const client = makeClient();
  const collector = new MessageCollector(client);
  let endCalls = 0;
  collector.on('end', (items, reason) => {
    endCalls += 1;
    assert.deepEqual(items, []);
    assert.equal(reason, 'manual');
  });
  collector.stop('manual');
  collector.stop('again');
  assert.equal(endCalls, 1);
  assert.equal(collector.ended, true);
});

test('ends after idle timeout once a message is collected', async () => {
  const client = makeClient();
  const collector = new MessageCollector(client, { idle: 10 });
  const ended = new Promise(resolve => collector.once('end', (_items, reason) => resolve(reason)));
  client.emitter.emit('message', message('hello'));
  assert.equal(await ended, 'idle');
});

test('ends after overall timeout', async () => {
  const client = makeClient();
  const collector = new MessageCollector(client, { time: 10 });
  const ended = new Promise(resolve => collector.once('end', (_items, reason) => resolve(reason)));
  assert.equal(await ended, 'time');
});

test('filter errors stop collection without an unhandled error event', () => {
  const client = makeClient();
  const collector = new MessageCollector(client, { filter() { throw new Error('bad filter'); } });
  let failure;
  let reason;
  collector.on('collector_error', error => { failure = error; });
  collector.on('end', (_items, value) => { reason = value; });
  client.emitter.emit('message', message('hello'));
  assert.match(failure.message, /bad filter/);
  assert.equal(reason, 'filter_error');
});

test('validates collector options', () => {
  const client = makeClient();
  assert.throws(() => new MessageCollector(client, { max: 0 }), /max/);
  assert.throws(() => new MessageCollector(client, { time: -1 }), /time/);
  assert.throws(() => new MessageCollector(client, { filter: 'nope' }), /filter/);
});

test('stopping inside collect callback does not leave an idle timer', () => {
  const client = makeClient();
  const collector = new MessageCollector(client, { idle: 60000 });
  collector.on('collect', () => collector.stop('handled'));
  client.emitter.emit('message', message('hello'));
  assert.equal(collector.ended, true);
  assert.equal(collector._idleTimer, null);
});

