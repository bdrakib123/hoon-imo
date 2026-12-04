# Architecture

HoonIMO is split into a platform-neutral client API and a future IMO transport.

## Layers

- **Public client** (`src/client.js`): lifecycle, event emitter, input validation, and transport delegation.
- **Session helpers** (`src/session.js`): versioned serialization. Applications are responsible for encrypting session data at rest.
- **IMO transport (not implemented)**: future protocol-specific authentication, connection, event parsing, message send/receive, and reconnect logic.
- **TESSA adapter (separate project)**: maps HoonIMO events and methods into TESSA's existing command/event contract. Bot commands must not depend on private IMO protocol details.

## Transport contract (initial)

A transport may implement:

- `connect({ session, emit })`
- `sendMessage(recipient, text, options)`
- `disconnect()`

The `emit(eventName, payload)` callback forwards normalized events to the public client.

This is an internal extension point, not a claim that a compatible IMO transport currently exists.

## Design requirements

- No credentials or OTPs in logs.
- No session files committed to Git.
- Typed, normalized errors before public release.
- Idempotent disconnect and bounded reconnect with backoff.
- Message IDs remain strings.
- Deduplicate incoming messages across reconnects where the server provides stable IDs.
- Keep protocol code isolated so changes do not require rewriting TESSA commands.
