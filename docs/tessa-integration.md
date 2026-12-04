# TESSA adapter bridge

A small FCA-compatible bridge lets TESSA consume HoonIMO's transport-neutral events.

## Scope

Supported: incoming canonical messages mapped to TESSA's `listenMqtt(callback)` event shape; outgoing text via `sendMessage(form, threadID, callback)`; listener teardown.

Not implemented: IMO login, OTP, device registration, network transport, media transfer, group administration, reactions, edits, unsend, typing, read receipts, or profile APIs. Unsupported FCA methods are not faked.

## Example

```js
const { HoonIMO, makeTessaAdapter } = require('@cexi/hoonimo');
const imo = new HoonIMO({ transport: authorizedTransport });
const api = makeTessaAdapter(imo, { userId: 'your-account-id' });
api.listenMqtt((error, event) => {
  if (error) return console.error(error);
  // Forward this event to TESSA's existing message dispatcher.
  console.log(event.threadID, event.senderID, event.body);
});
await imo.connect();
await api.sendMessage('Hello from TESSA', 'conversation-id');
```

`userId` is optional and must come from a trusted, documented account identity source. It is not inferred. The returned listener's `stop()` method or `api.disconnectListener()` removes the subscription. Disconnect HoonIMO separately.

This bridge is only an adapter contract. It does not connect to IMO or make existing media/group-management commands work.
