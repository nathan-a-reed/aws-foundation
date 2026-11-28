# 0010: Delegate test.nathanreed.dev with a static NS record

## Status

Accepted

## Context

`docs/standards/aws.md` puts a `test.nathanreed.dev` zone in the test account, delegated from the `nathanreed.dev` zone in prod, with the same `/foundation/dns/` parameters as prod (FND-17). The two zones are in different accounts, and the prod zone's delegation record must hold the test zone's name servers, which Route 53 assigns when the zone is created.

## Decision

- `Foundation-Test-Baseline` defines the public hosted zone `test.nathanreed.dev`, publishes `/foundation/dns/zone-name` and `/foundation/dns/zone-id` in test, and outputs the zone's name servers. The zone has no records of its own; applications add theirs.
- The test zone is retained if its stack is deleted, unlike other test resources, so its name servers never change under the delegation.
- The prod zone delegates `test` with an NS record whose values are the test zone's name servers, listed in `lib/dns/prod-zone-records.ts` like every other prod record. The test zone is deployed first, and the record is added in a second change once its name servers are known.

## Alternatives

- **Cross-account delegation record (`CrossAccountZoneDelegationRecord`):** writes the NS record automatically, but needs a delegation role in prod that the test account can assume, a fixed role name, and a Lambda-backed custom resource. That machinery pays off with many delegated zones, not one.
- **Keep `test.nathanreed.dev` records in the prod zone:** no delegation, but test applications would need access to the prod account to manage their records.

## Consequences

- Adding another delegated zone repeats the two steps: deploy the zone, then add its name servers to `lib/dns/prod-zone-records.ts`.
- If the test zone is ever recreated, its new name servers must replace the old ones in the delegation record.
- Records in the test zone resolve publicly only once the prod zone is the domain's live zone and contains the delegation.
