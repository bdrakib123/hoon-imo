# @cexi/hoonimo

Unofficial, experimental IMO client foundation for Node.js.

> **Status: scaffolding only.** This package does not implement IMO authentication or
> the network protocol. It provides a transport interface and a testable incoming-message
> event contract, but no working IMO transport is bundled. It cannot yet log in to IMO,
> receive real messages, or send messages by itself.

## Requirements

- Node.js 20+

## Current foundation

- EventEmitter-based client lifecycle
- `onMessage(handler)` subscription helper with an unsubscribe function
- Versioned session export/import helpers
- Transport boundary intended to keep protocol code separate from bot commands
- Input validation for outbound text messages

## Incoming message event

A future verified transport can forward an incoming message through the client's
`emit('message', payload)` callback. Consumers can subscribe with either
`client.on('message', handler)` or the convenience method `client.onMessage(handler)`.

```js
const { HoonIMO } = require('@cexi/hoonimo');

const client = new HoonIMO({ transport: verifiedTransport });

const unsubscribe = client.onMessage(message => {
  console.log('Incoming message:', message);
});

await client.connect();

// Stop receiving callbacks in this handler when no longer needed:
unsubscribe();
```

The event payload is transport-defined for now; no IMO-specific field names or
message format have been verified. See [docs/events.md](docs/events.md) for the
proposed adapter contract.

## Planned work

1. Find a documented or explicitly authorized IMO integration method.
2. Implement and test account login and session persistence through that method.
3. Map incoming direct and group messages to the stable event contract.
4. Add outbound messages, media, contacts, reconnect handling, and safety limits.
5. Publish only after end-to-end tests against an authorized IMO test account.

The `verifiedTransport` interface is intentionally not shipped yet. Never commit
OTPs, passwords, device identifiers, or live session data.
