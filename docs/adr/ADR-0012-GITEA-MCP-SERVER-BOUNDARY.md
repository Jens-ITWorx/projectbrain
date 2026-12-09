# ADR-0012: ProjectBrain is the server-side Gitea/MCP policy boundary

Status: accepted — 2026-08-21

## Context

ChatGPT in the browser must be able to work on repositories hosted in the private Gitea ecosystem. A local Codex client cannot be a runtime dependency, and exposing an unrestricted repository token or shell through MCP would bypass ProjectBrain governance.

## Decision

The existing ProjectBrain Fastify service hosts the remote MCP endpoint and OAuth authorization server. It uses a server-held Gitea service token and persists only non-secret repository links and audit metadata. ChatGPT operates on ProjectBrain project identifiers; ProjectBrain resolves those identifiers to allowlisted Gitea repositories.

Repository mutations are constrained to `chatgpt/*` work branches and terminate in pull requests. Direct default-branch writes and merges are outside the MCP contract.

## Consequences

- The local client is optional and has no production runtime role.
- One deployment artifact owns UI, API, OAuth, MCP, policy, and audit behavior.
- Public browser integration requires an externally reachable HTTPS ProjectBrain origin.
- The Gitea token remains a server secret and can be rotated independently.
- “Full project work” means governed repository read/write and pull-request delivery, not arbitrary host shell access.
