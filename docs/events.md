# Incoming message event contract

This describes the public, transport-neutral event boundary. It does not claim knowledge of IMO's private network protocol.

## Canonical message shape

A verified transport must map only documented or explicitly authorized source fields into this shape:

- `id`: stable message identifier string
- `chatId`: conversation identifier string
- `chatType`: `private` or `group`
- `senderId`: sender identifier string
- `contentType`: `text`, `image`, `video`, `audio`, `file`, or `unknown` (defaults to `unknown`)
- `text`: optional string
- `timestamp`: optional string or finite number

`normalizeMessage(payload)` validates, copies, and freezes this shape. Unrecognized transport fields are intentionally not copied. It does not guess aliases or derive values from undocumented protocol data.

## Events

`client.onMessage(handler)` subscribes to every normalized incoming message and returns an unsubscribe function. The EventEmitter equivalents are also available:

```js
client.on('message', handler);
client.on('private_message', handler);
client.on('group_message', handler);
```

Every valid incoming payload emits `message` and exactly one chat-specific event (`private_message` or `group_message`).

## Transport responsibility

A future transport receives `emit(eventName, payload)` from `HoonIMO.connect()`. Once it has decoded a message using a documented or explicitly authorized integration, it can call `emit('message', canonicalPayload)`. Invalid payloads throw a validation error rather than emitting a partial or guessed event.

## Adapter guidance

Keep protocol-specific details in the transport layer. TESSA handlers should consume only the canonical message shape. Add sanitized fixtures for direct messages, group messages, media, duplicate delivery, and malformed payloads when a supported integration exists.

Never include OTPs, passwords, access tokens, device secrets, or live session exports in fixtures, logs, or commits.

## Current limitation

No IMO transport is included. These events can currently be exercised only with a local test transport; they do not receive real IMO messages.
