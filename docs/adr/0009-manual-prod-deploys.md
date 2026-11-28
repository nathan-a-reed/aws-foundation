# 0009: Deploy prod only by a manual workflow run

## Status

Accepted. Supersedes the prod trigger in [ADR 0006](0006-deploy-workload-stacks-from-github-actions.md).

## Context

ADR 0006 starts the prod deploy after every successful test deploy and relies on a required reviewer in the `prod` environment to hold it. In practice that made each merge wait on an approval, and with the reviewer removed, every merge would change prod. Prod should change only when someone decides to deploy it (FND-14).

## Decision

- `Deploy test` (`.github/workflows/deploy-test.yml`) runs on every push to `main` and deploys `Test/*`, as in ADR 0006.
- `Deploy prod` (`.github/workflows/deploy-prod.yml`) runs only on `workflow_dispatch`. Its job runs only when started from `main`, in the `prod` environment, and deploys `Prod/*` from the latest commit on `main`.
- Starting the workflow is the deliberate step, so neither environment requires a reviewer. The `prod` environment still allows deployments only from `main`.
- Account isolation, credentials, permissions, and concurrency per environment are unchanged from ADR 0006.

## Alternatives

- **Keep the chained prod job with a required reviewer:** a single run covers both environments, but every merge leaves a prod deploy waiting, and a newer run cancels an older one still waiting in the queue.
- **Deploy prod from release tags:** records what was deployed, but adds a tagging step that one maintainer does not need yet.

## Consequences

- Run `Deploy prod` after `Deploy test` succeeds for the commit to promote. It deploys whatever is on `main` at that moment, which may include commits merged after the last test deploy.
- Prod can lag behind `main`. Changes to `/foundation/` parameters reach prod applications only after a prod run.
- Removing the `main` branch rule from the `prod` environment leaves the job's `main` check as the only branch guard.
