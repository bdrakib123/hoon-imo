'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src');

test('exports the documented public API from the package root', () => {
  for (const name of [
    'HoonIMO',
    'MessageCollector',
    'HoonIMOContext',
    'makeTessaAdapter',
    'toTessaEvent',
    'normalizeMessage',
    'SESSION_VERSION',
    'exportSession',
    'importSession',
    'IMO_WEB_URL',
    'launchIMOWebSession'
  ]) {
    assert.ok(Object.hasOwn(api, name), `missing export: ${name}`);
  }
  assert.equal(typeof api.HoonIMO, 'function');
  assert.equal(typeof api.MessageCollector, 'function');
  assert.equal(typeof api.HoonIMOContext, 'function');
  assert.equal(typeof api.makeTessaAdapter, 'function');
  assert.equal(typeof api.normalizeMessage, 'function');
  assert.equal(api.IMO_WEB_URL, 'https://web.imo.im/');
  assert.equal(typeof api.launchIMOWebSession, 'function');
});
