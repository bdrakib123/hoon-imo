# Architecture

HoonIMO is split into a platform-neutral client API and a future IMO transport.

## Layers

- **Public client** (`src/client.js`): lifecycle, event emitter, validation, and transport delegation.
- **Message normalizer** (`src/message.js`): validates the canonical message shape and emits a safe copy without unknown transport fields.
- **Session helpers** (`src/session.js`): versioned serialization. Applications are responsible for encrypting session data at rest.
- **Optional session store**: an application-provided async adapter with `load()` and `save(session)` methods. HoonIMO never writes session data to disk itself.
- **Reconnect manager**: opt-in bounded exponential retries after transport `close` / `disconnect` events; manual disconnect cancels retries.
- **Message collector**: filtered event collection with maximum count, overall timeout, idle timeout, and explicit cleanup.
- **Conversation context**: a lightweight `forChat(chatId)` view that scopes sends, subscriptions, waits, and collectors without creating another connection.
- **Duplicate delivery guard**: optional bounded in-memory cache keyed by conversation and message ID; duplicate events are surfaced as `duplicate_message` and not dispatched twice.
- **IMO transport (not implemented)**: future authentication, connection, event parsing, message send/receive, and reconnect logic through a documented or explicitly authorized interface.
- **TESSA adapter (separate project)**: maps canonical HoonIMO events and methods into TESSA's existing command/event contract. Bot commands must not depend on IMO protocol details.

## Transport contract

A future transport may implement `connect({ session, emit })`, `sendMessage(recipient, text, options)`, and `disconnect()`. For incoming messages it calls `emit('message', canonicalPayload)` after mapping documented source fields to the canonical shape in `docs/events.md`.

This is an extension point only; no compatible IMO transport currently exists.

## Design requirements

- No credentials or OTPs in logs.
- No session files committed to Git.
- Typed, normalized errors before public release.
- Idempotent disconnect and opt-in bounded reconnect with backoff.
- Optional deduplication must remain bounded and must never persist message contents.
- Message IDs remain strings.
- Deduplicate incoming messages across reconnects where the server provides stable IDs.
- Keep protocol code isolated so changes do not require rewriting TESSA commands.
