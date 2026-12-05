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
