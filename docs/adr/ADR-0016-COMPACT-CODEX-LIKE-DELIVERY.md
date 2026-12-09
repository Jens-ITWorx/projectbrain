# ADR-0016: Compact Codex-like delivery over MCP

## Status

Accepted — 2026-08-27.

## Context

Repeated one-file MCP writes and a separate manual merge step made realistic
repository work verbose and increased the number of tool results retained by
ChatGPT in the browser. Exposing a host shell would move the trust boundary
from a repository to the complete Unraid server and would not bound CPU,
memory, credentials or destructive side effects.

## Decision

ProjectBrain exposes two intent-level delivery operations in addition to its
compatible single-file tools:

- `apply_feature_changeset` preflights at most 25 unique paths, an exact branch
  head, all expected file SHAs, the sensitive-path policy, a 512 KiB per-file
  limit and a 1 MiB total content payload before it starts repository writes. The
  response contains only the changed paths and final head. A partial remote
  failure is durably recorded and marked as an uncertain external operation.
- `merge_feature_delivery` verifies the reviewed pull request, exact head SHA,
  persisted validation evidence and successful Gitea Actions, then merges,
  reconciles the delivery, queues finding verification and optionally removes
  the work branch.

The tools perform infrastructure work on the server and return compact state.
They do not expose arbitrary shell, host filesystem, Docker socket or
credentials through MCP.

General ProjectBrain tool results keep narration in `content` and the payload
in `structuredContent`; they no longer duplicate the complete JSON in both.
The standard connector-compatible `search` and `fetch` tools retain their
required single JSON-encoded text item.

## Consequences

- Multi-file changes need one MCP result instead of one result per file.
- Normal tool results no longer make ChatGPT retain two copies of the payload.
- ChatGPT can complete the approved repository loop without switching to a
  separate connector for merge and cleanup.
- Optimistic concurrency and CI gates remain identical for browser and MCP
  delivery flows.
- ProjectBrain becomes closer to Codex at the repository-workflow level while
  the Unraid host remains outside the model's direct trust boundary.
