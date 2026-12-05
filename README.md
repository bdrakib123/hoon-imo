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
- Per-conversation contexts via `forChat(chatId)`
- Filtered `waitForMessage()` with timeout and AbortSignal support
- `createMessageCollector()` with filters, maximum count, overall/idle timeouts, and cleanup
- Canonical message validation via `normalizeMessage(payload)`
- Generic `message` plus `private_message` / `group_message` events
- Optional reply references and validated attachment metadata (HTTP(S)-only URLs)
- Versioned session export/import helpers
- Optional async session storage adapter (`load` / `save`)
- Optional bounded reconnect manager with exponential backoff
- Optional bounded incoming-message deduplication by conversation and message ID
- Optional transport-delegated typing, read receipts, reactions, edit and unsend actions with capability detection
- Small FCA-compatible TESSA bridge for incoming events, replies and outgoing text/attachment references (attachments require explicit transport capability)
- IMO integration research and documented capability boundaries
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
`text`, `timestamp`, `replyTo`, and `attachments`. See [docs/events.md](docs/events.md).

## Incoming message middleware

Register synchronous middleware before connecting to validate, transform, or filter
canonical incoming messages:

```js
const removeLogger = client.useMessageMiddleware(message => {
  console.log('Incoming:', message.chatType, message.text);
  return undefined; // keep the message unchanged
});

client.useMessageMiddleware(message => {
  if (message.text?.startsWith('!internal ')) return null; // drop it
  return message;
});

// Later:
removeLogger();
```

Middleware receives a frozen, normalized message. Return `undefined` to keep it,
a replacement canonical message to transform it, or `null` to drop it. Middleware
must be synchronous. Failures and async middleware are reported through
`middleware_error(error, message)` and the affected message is not dispatched.
Dropped messages emit `message_dropped(message)`. Each registration has its own
unsubscribe function.

## Conversation contexts

Bind a client to one conversation, like the thread context pattern used in the other
Hoon packages. All subscriptions, waits, collectors and sends are scoped to that chat:

```js
const chat = client.forChat(threadId);
chat.onMessage(message => console.log(message.text));
await chat.sendMessage('Hello');
const reply = await chat.waitForMessage({
  filter: message => message.senderId === expectedUserId,
  timeout: 30_000
});
```

A context does not create a new connection or hold separate session state; it delegates
to the parent client and only scopes operations by conversation ID.

## Waiting for messages and collecting events

Wait for the next message that matches a synchronous filter:

```js
const reply = await client.waitForMessage({
  filter: message => message.chatId === chatId && message.senderId === userId,
  timeout: 30_000
});
```

Pass an `AbortSignal` to cancel the wait. For multiple messages, create a collector:

```js
const collector = client.createMessageCollector({
  filter: message => message.chatId === chatId,
  max: 10,
  time: 60_000,
  idle: 15_000
});
collector.on('collect', message => console.log(message.text));
collector.on('end', (messages, reason) => console.log('Collector ended:', reason));
// Stop early with collector.stop('cancelled').
```

Collector filters are synchronous. `end` receives a snapshot of collected messages and a reason (`limit`, `time`, `idle`, `stopped`, or `filter_error`). A thrown filter error is reported through `collector_error` and ends the collector.

## Optional messaging actions

A future transport can opt into additional actions by implementing methods such as
`sendTypingIndicator`, `markAsRead`, `setMessageReaction`, `editMessage`, and
`unsendMessage`. HoonIMO validates the inputs and delegates to those methods; it
does not assume that IMO supports them.

Check what the configured transport actually provides:

```js
console.log(client.getCapabilities());
// { sendMessage, attachments, typing, readReceipts, reactions, editMessage, unsendMessage }

const chat = client.forChat(chatId);
if (chat.getCapabilities().reactions) {
  await chat.setMessageReaction(messageId, '👍');
}
```

Unsupported actions reject with a clear error. These are extension points only, not
claims about available IMO features.

## IMO Web manual QR session (experimental)

A visible browser session can be opened for the user to scan IMO Web's QR code manually.
This is only a browser bootstrap helper; it is **not** an IMO bot transport and does not
read browser cookies, call private endpoints, or send/receive messages automatically.

Install Playwright separately:

```bash
npm install playwright
npx playwright install chromium
```

Then open a persistent local browser profile:

```js
const { launchIMOWebSession } = require('@cexi/hoonimo/imo-web-session');

const session = await launchIMOWebSession({
  userDataDir: './.local/imo-web-profile'
});

// Scan the QR code manually in the visible browser window.
// Keep this profile private; it contains sensitive login state.
// Close the browser when finished, but the profile is preserved.
await session.close();
```

The profile directory should be excluded from Git and protected like a password.
Do not upload it, copy it to a server, or share it. Use only a browser/UI workflow
that is permitted by IMO's current terms. No DOM selectors for message sending or
receiving are assumed: those must be verified from the visible UI first. This helper
does not claim to provide a working IMO login API or message transport.

## TESSA integration

The package exports `makeTessaAdapter(client, { userId })` for TESSA's existing message dispatcher. It maps normalized incoming direct/group messages, reply references and attachment metadata to adapter events. Outgoing text and attachment references are passed to the configured transport. A transport must explicitly support attachments; this package does not upload or download media. See [docs/tessa-integration.md](docs/tessa-integration.md). Unsupported FCA features are not simulated.

## IMO integration status

No public official IMO bot API or documented third-party SDK was identified in the reviewed official materials. See [docs/imo-integration-research.md](docs/imo-integration-research.md). A real connection requires a documented permitted interface or written authorization; the TESSA bridge itself does not connect to IMO.

## Planned work

1. Identify a documented or explicitly authorized IMO integration method.
2. Implement account login and session persistence through that method.
3. Map verified direct and group messages to the canonical event contract.
4. Add verified outbound media, contacts, and safety limits.
5. Publish only after end-to-end tests against an authorized IMO test account.

The `verifiedTransport` interface is not shipped. Never commit OTPs, passwords,
device identifiers, or live session data.

## Incoming message deduplication

Deduplication is opt-in. It suppresses repeated deliveries with the same message ID
inside the same chat, which can happen when a transport reconnects and replays events:

```js
const client = new HoonIMO({
  transport: verifiedTransport,
  deduplicate: { maxSize: 5000, ttlMs: 5 * 60 * 1000 }
});
client.on('duplicate_message', message => {
  console.log('Ignored repeated delivery:', message.id);
});
```

Use `deduplicate: true` for the defaults, or `false` to disable it. The in-memory
cache is bounded by `maxSize`; entries expire after `ttlMs`. It is not persisted
between process restarts.

## Reconnect handling

Reconnect is opt-in. When a transport reports an unexpected `emit('close', reason)`
or `emit('disconnect', reason)`, HoonIMO can retry `transport.connect()` with
bounded exponential backoff. Manual `disconnect()` cancels pending retries.

```js
const client = new HoonIMO({
  transport: verifiedTransport,
  reconnect: {
    maxAttempts: 5,
    baseDelayMs: 1000,
    maxDelayMs: 30000,
    jitter: 0.2
  }
});

client.on('connection_lost', reason => console.warn('Connection lost', reason));
client.on('reconnecting', ({ attempt, delay }) => {
  console.log(`Reconnect attempt ${attempt} in ${delay}ms`);
});
client.on('reconnected', () => console.log('Transport reconnected'));
client.on('reconnect_failed', reason => console.error('Reconnect limit reached', reason));
```

The transport must emit `close` or `disconnect` through the callback supplied to
`connect({ session, emit })`. Reconnect is disabled by default and does not implement
or bypass IMO authentication. A transport must itself support reconnecting with the
provided session.

## Session storage

Provide an application-owned store to persist the versioned session envelope. The store
must implement async `load()` and `save(session)` methods. `load()` returns a value
created by `exportSession()`, or `null` when no session exists. An explicitly supplied
`session` option takes precedence over the store.

```js
const client = new HoonIMO({
  transport: verifiedTransport,
  sessionStore: {
    async load() {
      return await secureStore.read('imo-session'); // null when absent
    },
    async save(session) {
      await secureStore.write('imo-session', session);
    }
  }
});
```

The `secureStore` above is an application-provided example, not a package export.
Use encrypted storage appropriate to your environment. HoonIMO does not write files,
encrypt secrets, or log session contents.
