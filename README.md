# @cexi/hoonimo

Unofficial, experimental IMO client foundation for Node.js.

> **Status: scaffolding only.** No IMO authentication or network transport is bundled.
> The APIs below are transport-neutral and can currently be tested only with a local
> test transport; they do not connect to IMO or receive real messages.

## Requirements

- Node.js 20+

## Current foundation

- EventEmitter-based client lifecycle
- `onMessage(handler)` subscription helper with an unsubscribe function
- Canonical message validation via `normalizeMessage(payload)`
- Generic `message` plus `private_message` / `group_message` events
- Versioned session export/import helpers
- Transport boundary separating protocol code from bot commands

## Message events

A future documented or explicitly authorized transport maps source fields to the
canonical shape and calls `emit('message', payload)`. The client validates and
freezes the message, then emits `message` and one chat-specific event.

```js
const { HoonIMO } = require('@cexi/hoonimo');

const client = new HoonIMO({ transport: verifiedTransport });
client.onMessage(message => console.log(message));
client.on('private_message', message => console.log('DM', message));
client.on('group_message', message => console.log('Group', message));

await client.connect();
```

Canonical fields: `id`, `chatId`, `chatType` (`private` or `group`), `senderId`,
`contentType` (`text`, `image`, `video`, `audio`, `file`, or `unknown`), optional
`text`, and optional `timestamp`. See [docs/events.md](docs/events.md).

## Planned work

1. Identify a documented or explicitly authorized IMO integration method.
2. Implement account login and session persistence through that method.
3. Map verified direct and group messages to the canonical event contract.
4. Add outbound messages, media, contacts, reconnect handling, and safety limits.
5. Publish only after end-to-end tests against an authorized IMO test account.

The `verifiedTransport` interface is not shipped. Never commit OTPs, passwords,
device identifiers, or live session data.
