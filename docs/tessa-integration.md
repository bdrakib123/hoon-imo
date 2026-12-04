# TESSA adapter bridge

A small FCA-compatible bridge lets TESSA consume HoonIMO's transport-neutral events.

## Scope

Supported by the adapter contract: incoming canonical direct/group messages, reply references, attachment metadata, outgoing text, and forwarding opaque attachment references to a capable transport; listener teardown.

The transport must explicitly implement attachment sending. HoonIMO passes the `attachments` array through in the send options; it does not upload files, interpret local paths, or fetch URLs. Attachment objects are transport-specific and must be supported by the configured transport.

Not implemented: IMO login, OTP, device registration, network transport, media transfer, group administration, reactions, edits, unsend, typing, read receipts, or profile APIs. Unsupported FCA methods are not faked.

## Example

```js
const { HoonIMO, makeTessaAdapter } = require('@cexi/hoonimo');
const imo = new HoonIMO({ transport: authorizedTransport });
const api = makeTessaAdapter(imo, { userId: 'your-account-id' });
const listener = api.listenMqtt((error, event) => {
  if (error) return console.error(error);
  console.log(event.threadID, event.senderID, event.body, event.attachments);
});
await imo.connect();
await api.sendMessage({ body: 'Replying', replyTo: 'message-id' }, 'conversation-id');
await api.sendMessage({ attachments: [{ type: 'image', url: 'transport-specific-reference' }] }, 'conversation-id');
listener.stop();
await imo.disconnect();
```

`userId` is optional and must come from a trusted, documented account identity source. It is not inferred. The returned listener's `stop()` method or `api.disconnectListener()` removes the subscription. Disconnect HoonIMO separately. The adapter's `sendMessage()` returns a Promise and also supports the FCA-style callback: it calls the callback once with `(null, result)` on success or `(error)` on validation/transport failure; the Promise still rejects on failure.

This bridge is only an adapter contract. It does not connect to IMO or guarantee that any transport supports media.
