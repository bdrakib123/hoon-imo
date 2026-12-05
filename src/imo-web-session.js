'use strict';

const IMO_WEB_URL = 'https://web.imo.im/';

function validateOptions(options) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('IMO Web session options must be an object');
  }
  if (typeof options.userDataDir !== 'string' || !options.userDataDir.trim()) {
    throw new TypeError('userDataDir is required for a persistent, user-controlled browser profile');
  }
  if (options.headless === true) {
    throw new Error('IMO Web QR login must remain visible; headless mode is not supported');
  }
  if (options.launchOptions !== undefined &&
      (!options.launchOptions || typeof options.launchOptions !== 'object' ||
       Array.isArray(options.launchOptions))) {
    throw new TypeError('launchOptions must be an object');
  }
}

async function launchIMOWebSession(options = {}) {
  validateOptions(options);
  let playwright = options.playwright;
  if (!playwright) {
    try {
      playwright = require('playwright');
    } catch {
      throw new Error('Playwright is required. Install it with: npm install playwright');
    }
  }
  if (!playwright.chromium ||
      typeof playwright.chromium.launchPersistentContext !== 'function') {
    throw new TypeError('playwright must expose chromium.launchPersistentContext()');
  }

  const context = await playwright.chromium.launchPersistentContext(
    options.userDataDir,
    { ...(options.launchOptions || {}), headless: false }
  );

  try {
    const page = context.pages()[0] || await context.newPage();
    await page.goto(IMO_WEB_URL, { waitUntil: 'domcontentloaded' });

    let closed = false;
    return Object.freeze({
      page,
      context,
      async waitForLogin(selector, waitOptions = {}) {
        if (typeof selector !== 'string' || !selector.trim()) {
          throw new TypeError('A visible, user-verified post-login selector is required');
        }
        if (!waitOptions || typeof waitOptions !== 'object' || Array.isArray(waitOptions)) {
          throw new TypeError('waitOptions must be an object');
        }
        await page.waitForSelector(selector, {
          state: 'visible',
          timeout: waitOptions.timeout ?? 0
        });
        return page;
      },
      async close() {
        if (closed) return;
        closed = true;
        await context.close();
      }
    });
  } catch (error) {
    await context.close().catch(() => {});
    throw error;
  }
}

module.exports = { IMO_WEB_URL, launchIMOWebSession };
