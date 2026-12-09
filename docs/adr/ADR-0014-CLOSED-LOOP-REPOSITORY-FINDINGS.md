# ADR-0014: Repository findings use an evidence-gated closed loop

## Context

Analysis summaries were transient. ChatGPT could describe a problem, but there was no durable identity connecting repeated detections, a Gitea issue, investigation, approved code delivery and proof that the merge actually fixed the original condition. Repeating large repository reads in the browser also recreated the memory pressure addressed by ADR-0013.

## Decision

ProjectBrain fingerprints every finding from repository, rule and subject. Repeated observations update one lifecycle record and one Gitea issue carrying a hidden ProjectBrain marker. Occurrences remain tied to immutable analysis-job items. Ordinary findings require two clean scans before resolution; a finding-linked merged delivery triggers a targeted scan and resolves only when that exact finding is absent.

Investigations are durable server objects. ProjectBrain assembles a bounded context pack containing compact repository metadata, branch/PR/action summaries, root entries and short issue context. ChatGPT persists a diagnosis and proposed changes. A resulting delivery inherits the existing owner-approval, isolated branch, optimistic SHA, Actions and pull-request gates.

Signed Gitea issue, comment and pull-request webhooks reconcile external state. Delivery merges move the investigation to verification. Successful verification marks the delivery and finding resolved and optionally closes the issue; recurrence marks the finding regressed and leaves the issue actionable.

The focused Hub endpoint `/mcp/gitea-loop/prod` exposes only the tools needed for this flow. Existing `gitea-all/prod` clients inherit its binding, while policy and ProjectBrain still enforce every write precondition.

## Consequences

Each repository analysis records explicit `evaluatedRuleCodes` alongside findings.
Only an evaluated rule may accumulate a clean occurrence or increase `clearCount`.
Omitted coverage is unknown and fails closed: partial Actions, branches or PR
scans cannot resolve findings for skipped checks. Topic-branch Actions coverage
requires both Actions and PR observations. Two distinct evaluated clean scans
still resolve ordinary findings; retries of the same job remain idempotent.

Delivery verification additionally requires a succeeded analysis item and an
explicit occurrence for the exact finding. `observed: false` proves a clean check;
absence of an occurrence does not. Failed/pending/cancelled items or unchecked
findings remain unverified and cannot mark a delivery fixed or close its issue.

- Findings, issues, investigations, deliveries and verification evidence are traceable end to end.
- Retries do not create duplicate issues or investigations.
- Current and future linked repositories inherit the project policy and scan cadence.
- Browser memory stays bounded; worker concurrency, deadlines, heaps and container limits protect the server.
- ChatGPT can investigate and implement, but cannot approve its own delivery or claim a fix without a clean server-side rescan.
