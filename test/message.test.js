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

test('normalizes reply references and immutable attachment metadata', () => {
  const input = {
    ...valid,
    replyTo: 'parent-1',
    attachments: [{ type: 'image', id: 'asset-1', url: 'https://cdn.example/image.jpg', name: 'photo.jpg', size: 12 }]
  };
  const result = normalizeMessage(input);
  assert.equal(result.replyTo, 'parent-1');
  assert.equal(result.attachments[0].type, 'image');
  assert.equal(result.attachments[0].id, 'asset-1');
  assert.equal(Object.isFrozen(result.attachments), true);
  assert.equal(Object.isFrozen(result.attachments[0]), true);
  assert.equal(Object.hasOwn(result.attachments[0], 'mimeType'), false);
});

test('rejects malformed attachment metadata', () => {
  assert.throws(() => normalizeMessage({ ...valid, attachments: 'not-an-array' }), /attachments must be an array/);
  assert.throws(() => normalizeMessage({ ...valid, attachments: [{ type: 'sticker', id: 'x' }] }), /unsupported type/);
  assert.throws(() => normalizeMessage({ ...valid, attachments: [{ type: 'image' }] }), /must include id or url/);
  assert.throws(() => normalizeMessage({ ...valid, attachments: [{ type: 'file', id: 'x', size: -1 }] }), /non-negative number/);
});

test('rejects malformed message payloads and unsupported chat types', () => {
  assert.throws(() => normalizeMessage(null), /must be an object/);
  assert.throws(() => normalizeMessage({ ...valid, chatType: 'broadcast' }), /private or group/);
  assert.throws(() => normalizeMessage({ ...valid, senderId: '' }), /senderId/);
  assert.throws(() => normalizeMessage({ ...valid, contentType: 'sticker' }), /contentType/);
  assert.throws(() => normalizeMessage({ ...valid, text: 42 }), /text must be a string/);
  assert.throws(() => normalizeMessage({ ...valid, timestamp: Infinity }), /timestamp/);
});
