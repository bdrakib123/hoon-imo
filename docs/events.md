# Incoming message event contract

This document describes the public event boundary only. It does not describe or
claim knowledge of IMO's private network protocol.

## Subscribe

Use `client.onMessage(handler)` to listen for incoming messages. It returns an
unsubscribe function. The standard EventEmitter API also works:

```js
client.on('message', handler);
client.off('message', handler);
```

## Transport responsibility

A future transport implementation receives an `emit(eventName, payload)` callback
from `HoonIMO.connect()`. When it has decoded a message through a documented or
explicitly authorized integration, it may call:

```js
emit('message', messagePayload);
```

The current package forwards that payload unchanged to message listeners. The
payload schema is deliberately not fixed until a supported IMO integration has
been verified. Do not assume fields such as sender IDs, chat IDs, timestamps,
message types, or group metadata are available from IMO.

## Adapter guidance

When an authorized integration becomes available, normalize its documented
message representation in the transport layer before emitting it. Keep protocol
specific details out of TESSA command handlers. Add fixtures from sanitized,
non-sensitive test messages and tests for direct messages, group messages,
media messages, duplicate delivery, and malformed payloads.

Never include OTPs, passwords, access tokens, device secrets, or live session
exports in fixtures, logs, tests, or commits.

## Current limitation

No IMO transport is included. These event APIs can be exercised with a local test
transport, but they do not receive real IMO messages yet.
