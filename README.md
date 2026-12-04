# @cexi/hoonimo

Unofficial, experimental IMO client foundation for Node.js.

> **Status: scaffolding only.** This package does not yet implement IMO authentication,
> the network protocol, message receiving, or message sending. No working IMO login
> protocol has been verified. Do not treat this as a functioning IMO bot library yet.

## Requirements

- Node.js 20+

## Current foundation

- EventEmitter-based client lifecycle
- Versioned session export/import helpers
- Transport boundary intended to keep protocol code separate from bot commands
- Input validation for outbound text messages

## Planned work

1. Research and verify the current IMO authentication and transport protocol.
2. Implement and test account login and session persistence.
3. Receive and send direct messages.
4. Add groups, media, contacts, reconnect handling, and safety limits.
5. Publish only after end-to-end tests against a real IMO account.

## API preview

```js
const { HoonIMO } = require('@cexi/hoonimo');

const client = new HoonIMO({ transport: verifiedTransport });

client.on('message', message => {
  // Handle incoming messages.
});

await client.connect();
await client.sendMessage('imo-user-id', 'Hello from HoonIMO');
```

The `verifiedTransport` interface is intentionally not shipped yet. It must be
implemented only after the current IMO protocol has been independently verified.
Never commit OTPs, passwords, device identifiers, or live session data.
