# 0011: SES sending identity for nathanreed.dev

## Status

Accepted.

## Context

`docs/standards/aws.md` requires application email to be sent through Amazon SES in prod, with Easy DKIM and a custom MAIL FROM subdomain, so the mailbox provider's records on the apex stay unchanged. The first sender is the `personal-mcp` Cognito user pool, which sends verification and recovery email from `noreply@nathanreed.dev` (FND-26). The domain's zone is in the prod account and owned by this repository, and every application in the account can share one identity.

## Decision

- `Foundation-Prod-Baseline` defines an SES domain identity for `nathanreed.dev`, from `emailSending` on the prod hosted zone in `lib/config.ts`. The test account has none.
- Easy DKIM signs with 2048-bit keys. The identity is built from the hosted zone, so CDK adds its three DKIM CNAME records to the zone in the same stack, and DKIM verification needs no manual step.
- The custom MAIL FROM domain is `mail.nathanreed.dev`, with its own MX record (`feedback-smtp.us-east-1.amazonses.com`) and SPF record (`v=spf1 include:amazonses.com ~all`). The apex MX and TXT records are unchanged.
- If SES cannot find the MAIL FROM MX record, it falls back to its own MAIL FROM domain instead of rejecting mail. DKIM still aligns with `nathanreed.dev`, so messages keep passing DMARC.
- The identity ARN is published as `/foundation/ses/identity-arn`, the contract parameter applications read.
- These records come from the identity rather than `lib/dns/prod-zone-records.ts`, because their names and values exist only after SES creates the identity.

## Alternatives

- **An identity in each application's stack:** keeps email next to its sender, but two stacks cannot own the same domain identity, and the zone's records belong to this repository.
- **Email address identities (`noreply@nathanreed.dev`):** no DNS records, but no DKIM for the domain or custom MAIL FROM, which the standard requires.
- **Cognito's default sender in prod:** no setup, but a low daily limit, an `amazonses.com` sender address, and no control over deliverability.
- **Reject mail on MAIL FROM MX failure:** stricter alignment, but a DNS problem would stop sign-up and recovery email.

## Consequences

- SES starts in the sandbox, which only delivers to verified addresses. Production access is requested once in the prod account's SES console and recorded in the AWS account setup runbook.
- Applications read `/foundation/ses/identity-arn`, so a prod application deploy fails until this stack is deployed.
- SES charges per message sent, with no idle cost.
- Deleting the identity removes its DKIM records, and mail from every application in the account stops being signed.
