# IMO Web browser prototype

## Goal

Test whether a user-operated, visible IMO Web browser session can serve as a practical starting point for a local integration. This prototype does not implement a bot transport.

## Current implementation

`launchIMOWebSession({ userDataDir })`:

- Starts a visible Chromium window at the official `https://web.imo.im/` URL.
- Uses a persistent local Playwright profile so the user can scan the QR code manually and keep the browser's own login state.
- Never reads cookies, local storage, tokens, or network traffic.
- Does not automate chat navigation, message reading, sending, or session extraction.
- Preserves the profile when the browser closes.

Install the optional browser dependency:

```bash
npm install playwright
npx playwright install chromium
```

Example:

```js
const { launchIMOWebSession } = require('@cexi/hoonimo/imo-web-session');

const session = await launchIMOWebSession({
  userDataDir: './.local/imo-web-profile'
});

// Scan the QR code yourself in the visible browser.
// Keep the browser open while manually checking IMO Web.
await session.close();
```

## Manual feasibility checklist

On a desktop browser with a dedicated IMO test account:

1. Scan the QR code manually.
2. Confirm that the Web session remains logged in after closing and reopening the browser profile.
3. Confirm that a new direct message appears in the visible UI.
4. Confirm that a manually sent message reaches the mobile IMO app.
5. Inspect the visible UI and accessibility tree manually to determine whether stable, user-visible controls exist for the inbox, conversation, message list, composer, and send action.
6. Check IMO's current Terms and policies before using any automation. Stop if the intended automated use is not permitted.

Do not put the profile directory in Git, send it to anyone, or upload it as a diagnostic artifact. It contains sensitive authentication state. The repository ignores `.local/imo-web-profile/`.

## Important limitation

A successful QR login only proves that a human can use IMO Web. It does not establish permission for automation or provide a supported API. The current helper is a manual browser launcher only. No real IMO login API, message transport, DOM selector set, or TESSA bridge is implemented by this prototype.

Only consider a later UI automation layer if the relevant use is permitted and stable visible UI controls can be verified without bypassing access controls or extracting private session material.
