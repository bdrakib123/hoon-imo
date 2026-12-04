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
