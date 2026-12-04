# IMO protocol research

**Status: blocked pending reproducible, authorized protocol evidence.**

## Target test environment

- IMO Android app version reported by maintainer: `2026.11.1031`.
- Device: Xiaomi Redmi 10C.
- Android OS version reported by maintainer: Android 13.
- Android build/security patch level: not yet confirmed.
- Account: a separate IMO test account owned by the maintainer, not their personal account.

The exact app version reported by the maintainer was not independently matched to a public release listing during this research pass. Public third-party listings surfaced nearby but different version numbers; they must not be substituted for the installed build.

## Findings

- The public Node.js project [DanH42/imoapi-nodejs](https://github.com/DanH42/imoapi-nodejs) targets an older browser-channel API. Its README explicitly says the original service is no longer functional. It is not a viable transport.
- The 2018 paper, [Forensics study of IMO call and chat app](https://doi.org/10.1016/j.diin.2018.04.006), reports encrypted chat/call traffic and says IMO's communication protocol and security architecture were not known in public literature.
- A current curated list of unofficial messenger APIs, [awesome-unofficial-api](https://github.com/unosmm/awesome-unofficial-api), does not list a maintained IMO client or IMO bot SDK in its messenger sections.
- No official, public IMO bot API or supported Node.js client has been verified in this research pass.
- IMO's published Terms of Service describe a limited, revocable license to use its apps on devices the user owns or controls and restrict use to personal, non-commercial purposes; the terms also incorporate its Acceptable Use Policy. This is not a legal determination about a specific test. Obtain permission/clarification from IMO before distributing or operating an automated client.

## Consequence

Do not invent endpoints, login requests, signatures, device IDs, tokens, or message payloads. Do not label a mock transport as a working IMO connection. The client currently exposes a transport boundary only.

## Evidence needed before implementing a transport

1. Confirm the Android OS/build version from Settings → About phone on the Redmi 10C.
2. Keep using the dedicated test account owned by the project maintainer.
3. Record user-visible actions and timestamps for a minimal test: app launch, login, opening a test chat, receiving a test message, and sending a test message.
4. Prefer official documentation or written authorization from IMO for programmatic access. If using device diagnostics, collect only metadata from a user-authorized diagnostic process; do not defeat TLS pinning, extract credentials, bypass access controls, or replay authentication material.
5. Separate documented observations from hypotheses. Redact phone numbers, account identifiers, authorization headers, cookies, OTPs, and message content before sharing artifacts.
6. Confirm that any automation method is permitted by IMO's current terms and applicable law before implementing or publishing it.

## Acceptance gates

- [ ] Current login flow is understood from supported/authorized evidence.
- [ ] Login works on a dedicated test account without hard-coded secrets.
- [ ] Session can be saved securely and restored after process restart.
- [ ] Incoming direct messages are received exactly once or have documented deduplication semantics.
- [ ] Outgoing text messages are sent and verified in the IMO app.
- [ ] Reconnect and expired-session behavior are tested.
- [ ] Tests run without real credentials in CI.

Until these gates pass, authentication and messaging are **not implemented**.
