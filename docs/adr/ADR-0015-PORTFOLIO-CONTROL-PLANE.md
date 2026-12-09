# ADR-0015: ProjectBrain owns durable portfolio intent and onboarding

## Context

Unscoped Gitea analysis could discover repositories that had no ProjectBrain project or repository link. Those repositories were visible to a scan but unavailable to project-scoped context, findings, approvals and governed delivery. New repositories therefore required manual linking, and the project health score represented filled-in modules rather than live operational risk.

## Decision

ProjectBrain persists a catalog entry for every repository visible to its scoped Gitea identity. A repository has one durable state: `discovered`, `onboarded`, `excluded` or `unavailable`. Reconciliation is idempotent and either matches an existing project or creates one, establishes the strongest permitted link, configures the signed webhook and applies a conservative automatic policy: critical severity, two observations and at most two issues per project per run. Existing system-managed policies are aligned to the same baseline, while an explicit owner-edited policy is preserved.

The analysis worker applies reconciliation every `PROJECTBRAIN_REPOSITORY_RECONCILE_SECONDS` seconds (60 by default) when `PROJECTBRAIN_AUTO_ONBOARD_REPOSITORIES=true`. Explicit exclusions are never overridden. The same pass retries durable ProjectBrain-to-Gitea provisioning operations that failed because of a temporary dependency outage. The central `/portfolio` UI and compact MCP portfolio tools use the same service and database state.

Project health becomes operational: structural completeness remains the baseline, while active warning/critical findings, regressions and degraded repository sync subtract bounded penalties. Successful or failed analyses update each link's sync timestamp and status.

## Consequences

- Existing and future repositories enter the same context, approval, analysis and delivery loop.
- Heavy discovery and analysis stay on the server; ChatGPT receives compact summaries and paginated details.
- Automatic issue creation remains bounded and evidence-based rather than creating an issue for every first observation.
- The ITWorx MCP Hub remains the canonical production entry point; ProjectBrain owns portfolio state and domain policy, while Gitea owns code and CI truth.
- Arbitrary shell, default-branch writes, merges and ChatGPT self-approval remain outside the boundary.
