'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { exportSession, importSession } = require('../src/session');

test('session round-trips data without sharing references', () => {
  const source = { token: 'example', nested: { value: 1 } };
  const saved = exportSession(source);
  const restored = importSession(saved);
  assert.deepEqual(restored, source);
  restored.nested.value = 2;
  assert.equal(source.nested.value, 1);
});

test('rejects unsupported session versions', () => {
  assert.throws(() => importSession({ version: 99, data: {} }), /Unsupported session version/);
});
