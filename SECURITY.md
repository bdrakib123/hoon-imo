# Security policy

HoonIMO is experimental and does not currently implement IMO authentication or messaging.

## Secrets

Never commit phone numbers, OTPs, passwords, cookies, access tokens, device identifiers, or live session exports. Redact them from issue reports and diagnostic logs.

Session exports may contain account access material. Store them outside the repository and encrypt them at rest. Do not share a session export with maintainers.

## Testing

Use a dedicated account that you own and can recover. Do not automate unsolicited bulk messaging, spam, scraping of private conversations, or access to accounts you do not control.

## Reporting

Open a private security advisory for vulnerabilities involving credentials, session handling, or account access. Do not publish working secrets or exploit details in public issues.
