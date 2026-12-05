'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { IMO_WEB_URL, launchIMOWebSession } = require('../src/imo-web-session');

function makePlaywright() {
  const calls = { launch: null, goto: null, wait: null, closed: 0 };
  const page = {
    async goto(url, options) { calls.goto = { url, options }; },
    async waitForSelector(selector, options) { calls.wait = { selector, options }; }
  };
  const context = {
    pages: () => [page],
    async newPage() { return page; },
    async close() { calls.closed += 1; }
  };
  return {
    calls,
    playwright: {
      chromium: {
        async launchPersistentContext(userDataDir, options) {
          calls.launch = { userDataDir, options };
          return context;
        }
      }
    }
  };
}

test('launches a visible persistent IMO Web session for manual QR login', async () => {
  const mock = makePlaywright();
  const session = await launchIMOWebSession({
    userDataDir: '/tmp/hoonimo-test-profile',
    playwright: mock.playwright
  });

  assert.equal(mock.calls.launch.userDataDir, '/tmp/hoonimo-test-profile');
  assert.equal(mock.calls.launch.options.headless, false);
  assert.equal(mock.calls.goto.url, IMO_WEB_URL);
  assert.equal(session.page !== undefined, true);
  await session.waitForLogin('[data-user-verified-login-state]', { timeout: 1000 });
  assert.deepEqual(mock.calls.wait, {
    selector: '[data-user-verified-login-state]',
    options: { state: 'visible', timeout: 1000 }
  });
  await session.close();
  await session.close();
  assert.equal(mock.calls.closed, 1);
});

test('requires a persistent profile and rejects headless login', async () => {
  await assert.rejects(launchIMOWebSession({}), /userDataDir is required/);
  await assert.rejects(
    launchIMOWebSession({ userDataDir: '/tmp/profile', headless: true }),
    /must remain visible/
  );
});

test('requires a user-verified login selector', async () => {
  const mock = makePlaywright();
  const session = await launchIMOWebSession({
    userDataDir: '/tmp/hoonimo-test-profile',
    playwright: mock.playwright
  });
  await assert.rejects(session.waitForLogin(''), /post-login selector is required/);
  await session.close();
});
