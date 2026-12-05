# TESSA adapter bridge

A small FCA-compatible bridge lets TESSA consume HoonIMO's transport-neutral events.

## Scope

Supported by the adapter contract: incoming canonical direct/group messages, reply references, attachment metadata, outgoing text, forwarding opaque attachment references to a capable transport, listener teardown, and optional transport-delegated chat actions.

The transport must explicitly implement attachment sending. HoonIMO validates attachment metadata and passes the `attachments` array through in the send options; it does not upload files, interpret local paths, or fetch URLs. An attachment must include a supported type and an `id` or valid HTTP(S) `url`.

Not implemented by the package itself: IMO login, OTP, device registration, network transport, media transfer, group administration, or profile APIs. Typing, read receipts, reactions, edits and unsend are exposed only as optional transport hooks; they work only when the configured transport implements them. Unsupported methods reject clearly and are not faked.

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
await api.sendMessage({ attachments: [{ type: 'image', id: 'transport-specific-asset-id' }] }, 'conversation-id');
if (api.getCapabilities().reactions) {
  await api.setMessageReaction('conversation-id', 'message-id', '👍');
}
listener.stop();
await imo.disconnect();
```

`userId` is optional and must come from a trusted, documented account identity source. It is not inferred. The returned listener's `stop()` method or `api.disconnectListener()` removes the message and client-error subscriptions. Client transport errors are forwarded to the FCA-style callback as `(error)` while listening. Disconnect HoonIMO separately. The adapter's `sendMessage()` returns a Promise and also supports the FCA-style callback: it calls the callback once with `(null, result)` on success or `(error)` on validation/transport failure; the Promise still rejects on failure.

This bridge is only an adapter contract. It does not connect to IMO or guarantee that any transport supports media.


## Optional action support

The adapter exposes `getCapabilities()`, `sendTypingIndicator(threadID)`,
`markAsRead(threadID, messageID)`, `setMessageReaction(threadID, messageID, emoji)`,
`editMessage(threadID, messageID, text)`, and
`unsendMessage(threadID, messageID)`. These delegate to matching HoonIMO methods.
Check capabilities before using them; an unsupported action returns a rejected Promise.
