'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeMessage } = require('../src');

const valid = {
  id: 'm-1', chatId: 'c-1', chatType: 'private', senderId: 'u-1',
  contentType: 'text', text: 'hello'
};

test('normalizes a copy of a valid message without mutating its input', () => {
  const input = { ...valid, extraProtocolData: 'not exposed' };
  const result = normalizeMessage(input);
  assert.deepEqual(result, valid);
  assert.notEqual(result, input);
  assert.equal(Object.hasOwn(result, 'extraProtocolData'), false);
  assert.equal(Object.isFrozen(result), true);
});

test('defaults an omitted content type to unknown', () => {
  const { contentType, ...input } = valid;
  assert.equal(normalizeMessage(input).contentType, 'unknown');
});

test('rejects malformed message payloads and unsupported chat types', () => {
  assert.throws(() => normalizeMessage(null), /must be an object/);
  assert.throws(() => normalizeMessage({ ...valid, chatType: 'broadcast' }), /private or group/);
  assert.throws(() => normalizeMessage({ ...valid, senderId: '' }), /senderId/);
  assert.throws(() => normalizeMessage({ ...valid, contentType: 'sticker' }), /contentType/);
  assert.throws(() => normalizeMessage({ ...valid, text: 42 }), /text must be a string/);
  assert.throws(() => normalizeMessage({ ...valid, timestamp: Infinity }), /timestamp/);
});
