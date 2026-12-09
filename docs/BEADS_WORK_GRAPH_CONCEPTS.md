# Beads-inspired work graph in ProjectBrain

ProjectBrain adopts the useful Beads concepts inside its existing Task and Auto Mode domains. It does not embed Beads, create a second task database or replace ProjectBrain's approval and evidence model.

## Adopted concepts

- Tasks form a typed work graph rather than a flat checklist.
- `blockedBy` edges determine whether a task is ready.
- Ready work is deterministic: open, valid, without unresolved blockers, ordered by priority and title.
- In-progress work is treated as claimed and is not offered as ready work.
- Missing dependencies, duplicate IDs and cycles are explicit invalid states, never silently ignored.
- `parentId` supports epic/story nesting; `originId` preserves discovered-from provenance; `assignee` records a claim owner.
- Completed work remains part of the graph and can unblock downstream tasks; it is not deleted from history.

## Current implementation

`src/shared/lib/workGraph.ts` is the pure read model used by the existing Tasks page. The Task model has optional fields so current fixture/API data remains backward compatible. The page reports ready and blocked counts and shows each task's readiness.

This is deliberately a frontend/read-model slice. Persisted dependency mutation, atomic lease tokens and audit events belong in the existing backend Task/Auto Mode boundary and require a versioned database migration plus API contract work.

## Backend follow-up contract

When persistence is added:

1. Store dependency edges as first-class rows with `blocks`, `parent-child`, `relates-to` and `discovered-from` kinds.
2. Enforce project scope, referential integrity and acyclicity on writes.
3. Expose a bounded `list_ready_work` query and an atomic claim operation with lease expiry/idempotency.
4. Append audit events for create, dependency change, claim, release, close and reopen.
5. Keep human approval, evidence and release gates authoritative; graph readiness never bypasses them.
6. Import/export external Beads data only through an explicit adapter with provenance, never by sharing a live database.

## Non-goals

- No automatic installation of the `bd` CLI.
- No replacement of Features, Initiatives, Codex Tasks or Auto Mode.
- No hidden autonomous mutation because a task became ready.
- No task deletion as a normal completion mechanism.
