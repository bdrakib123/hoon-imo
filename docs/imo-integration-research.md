# IMO integration research

Research snapshot: 2026-12-04.

## Findings

- Official IMO Terms: https://imo.im/policies/terms_of_service
- Official Acceptable Use Policy: https://imo.im/policies/acceptable_use_policy.html
- The public official materials reviewed did not identify a supported public bot API, developer SDK, or documented third-party bot integration for consumer IMO. This does not rule out a private partner program.
- The official Acceptable Use Policy restricts unauthorized access, interference with security features, circumvention of technical measures, probing systems, and reverse engineering.
- IMO Terms describe a limited, revocable, personal, non-exclusive, non-transferable license for personal, non-commercial app use.

## Project decision

Do not implement a private login/message protocol from guessed endpoints, captured credentials, undocumented packet formats, or reverse engineering. Do not bypass TLS pinning, authentication, device checks, or other access controls.

A real transport can be added only if IMO publishes a documented interface permitting this use, or provides written authorization covering the intended automation and account.

## Safe work

- Keep the transport-neutral client, canonical message schema, tests, and TESSA bridge.
- Test adapter behavior with synthetic local fixtures only.
- Keep credentials, OTPs, device identifiers, and live sessions out of source control and logs.
- Add integration tests only against an authorized test account and approved interface.

## Limitation

No IMO transport is included. Installing this package does not log in, receive real IMO messages, or send messages to IMO. A verified transport remains necessary.

## Current policy check

Checked again on 2026-12-04 against the official IMO Terms page, which identifies itself as last updated December 2024:

- Section 2(A) describes the app license as personal and non-commercial.
- Section 5 incorporates the Acceptable Use Policy and says users agree to comply with it.
- The official policy page does not document a consumer bot API or public Node.js SDK in the materials reviewed.
- The Terms page lists `privacy@imo.im` for questions about the Service and its policies.

These terms do not by themselves establish whether IMO would approve a narrowly scoped personal integration. Ask IMO directly and obtain written confirmation before implementing any network transport. A request template is in [authorization-request.md](./authorization-request.md).

Sources:
- https://imo.im/policies/terms_of_service
- https://imo.im/policies/acceptable_use_policy.html


## Login feasibility re-check

Research snapshot: 2026-12-05.

### What official IMO documents confirm

- The official [imo Web login guide](https://imo.im/blog/guides/how-to-log-in-imo-web-browser), published 2026-04-22, says an account must already be active in the mobile app. On Web, a user can sign in by scanning a QR code with the imo app or by entering their phone number and the four-digit verification code delivered inside the app. It describes Web as syncing chats with the mobile app.
- The official [More Ways to Login FAQ](https://imo.im/bn/faq/More-Ways-to-Login) likewise documents phone-number login on mobile and phone-number or QR login on desktop/Web.
- These are interactive end-user login instructions. They do **not** document a bot login API, SDK, OAuth flow, supported headless login, or a programmatic session interface. Therefore they do not provide a safe implementation path for `@cexi/hoonimo`.
- The official [Acceptable Use Policy](https://imo.im/policies/acceptable_use_policy.html) expressly restricts unauthorized access, probing/testing systems or authentication measures, bypassing security features, accessing non-public technical areas, and reverse engineering. The [Terms of Service](https://imo.im/policies/terms_of_service) incorporate that policy.

### Decision

1. Do not implement browser automation or reuse Web login state as a bot transport unless IMO explicitly confirms that this use is permitted and documents an approved integration method.
2. Do not inspect private Web/mobile traffic, infer undocumented endpoints, extract browser/app tokens, replay login material, bypass device checks, or defeat security controls.
3. Keep the existing transport-neutral package and test harness, but mark real IMO login and messaging as blocked.
4. The only viable next step for a real account connection is an official documented interface or written IMO authorization that specifically covers this personal automation use. The existing authorization request template remains available; silence is not approval.

### Current verdict

**No approved programmatic login route has been verified.** QR/phone-number login for a human using imo Web is confirmed, but that is not equivalent to a supported bot login. Do not claim that `@cexi/hoonimo` can log in or exchange live IMO messages.


## Android companion feasibility check

Research snapshot: 2026-12-05.

A separate Android companion application may offer a limited, user-controlled integration without implementing IMO's private network protocol. This is an experiment, not a confirmed IMO integration.

### Potential inbound path

- Android provides `NotificationListenerService`, which a user can explicitly enable in system settings.
- IMO's official notification help documents message notification and preview settings. If the user enables previews, a companion may be able to receive the notification text exposed by Android.
- This is notification-level data only: it may be truncated, hidden by privacy settings, unavailable when notifications are disabled, or absent while the app is foregrounded. It is not a complete or reliable chat history API.
- Treat notification contents as private data. Process locally by default, require explicit user consent before forwarding to another service, and never log message contents or OTPs.

### Potential outbound path

- Android supports direct-reply notification actions through `RemoteInput`, but this works only when the target app publishes a reply action in its notification.
- No official IMO documentation found in this pass confirms that IMO message notifications expose such a reply action. This must be checked manually on the actual device and app version.
- If IMO exposes no reply action, do not simulate taps, scrape UI, or use accessibility automation as a workaround. Outbound messaging remains unavailable through this companion approach.

### Device test required

On the maintainer's Redmi 10C / Android 13 / IMO 2026.11.1031:

1. Enable IMO message notifications and preview in IMO settings.
2. Receive a normal test message while IMO is in the background.
3. Inspect the Android notification: does it expose sender and message preview?
4. Expand the notification: is there a Reply action / text input?
5. If present, manually test the Reply action in Android before considering a companion implementation.
6. Repeat with screen locked and with IMO foregrounded to document limitations.

Do not share screenshots containing phone numbers, message content, or other people's personal information. Do not grant notification access to an untrusted app.

### Verdict

- **Inbound notification bridge:** technically plausible, subject to on-device verification and user-granted notification access.
- **Outbound reply:** unknown until an actual IMO notification exposes a supported direct-reply action.
- **Full bot client:** not achieved. Notification access is not equivalent to IMO login, a session API, full message sync, group operations, media transfer, or a supported bot transport.
- **Recommendation:** keep the repository for now and prototype only the generic Android notification companion after the device test confirms useful notification data. If no direct-reply action exists and full two-way messaging is required, this route will not meet the project's goal.


## IMO Web QR browser prototype update (2026-12-05)

The maintainer confirmed that manual QR login to IMO Web works and that the visible Web UI can send and receive messages.

A small experimental helper, `launchIMOWebSession()`, has now been added. It launches the official IMO Web URL in a visible Chromium window using a persistent local Playwright profile. The user completes QR login manually. The helper intentionally does not inspect cookies, local storage, private network traffic, or hidden application state, and it does not automate messaging.

This is a feasibility checkpoint, not a working IMO transport. Before any later UI automation is considered:
- confirm the visible UI controls and accessibility semantics manually;
- verify whether the intended automation is permitted under current IMO policies;
- do not use hidden endpoints, private protocols, session extraction, or access-control bypasses;
- keep the browser profile local and private.

See [imo-web-browser-prototype.md](./imo-web-browser-prototype.md). A successful manual QR login is not proof of authorization for automation.
