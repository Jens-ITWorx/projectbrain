# ADR-0013: Repository portfolio analysis is a persistent background job

Status: accepted — 2026-08-26

## Context

Large synchronous Gitea analyses caused ChatGPT to retain many tool responses and MCP widgets in the browser. This consumed enough client memory to freeze or crash Chrome. Moving the same unbounded workload into the API process would merely transfer that failure mode to the ProjectBrain server.

## Decision

ProjectBrain persists repository-analysis jobs and per-repository results in PostgreSQL. A separately supervised worker claims one job at a time, uses at most two repository operations concurrently, applies a total job deadline, supports cancellation and stale-job recovery, and removes expired jobs after thirty days.

An unscoped portfolio job refreshes the repositories visible to the server-held Gitea account when the job is created. Its immutable item snapshots therefore include newly added and not-yet-linked repositories. A project-scoped job continues to use only explicit ProjectBrain repository links, preserving the project-context boundary.

The MCP contract separates control and presentation. Start, list, status, result and cancel tools return compact structured data. Results are limited to ten repositories and 32,000 detail characters per call. Only the render tool binds the lightweight `ui://` resource, and that widget performs a finite hydration sequence rather than continuous browser polling.

Deployment manifests give the worker explicit CPU, memory and PID budgets. The current single-container Unraid shape supervises the worker as a lower-priority child with its own Node heap; environments that support multiple containers run the same worker image as an isolated service.

## Consequences

- Browser memory grows with the small result page being viewed, not with the complete portfolio.
- Jobs survive browser refreshes, reconnects and API restarts.
- Partial repository failures remain inspectable and do not discard successful findings.
- PostgreSQL is the queue and result store; ProjectBrain does not require Redis solely for this workload.
- Interactive ProjectBrain remains available when background analysis is cancelled, times out or exceeds its worker budget.
