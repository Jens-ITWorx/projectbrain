# ProjectBrain v1.0 privacy, lifecycle and known limitations

Owner: ProjectBrain operator  
Applicable version: v1.0 candidate  
Last verified: 2026-07-29

## Stored data

PostgreSQL stores project DNA, captured source material, reviews, accepted truth, project updates, operating logs, context/handoff bundles, Codex tasks/imports, authentication identities, memberships, sessions and idempotency responses. The configured PostgreSQL volume and operator-created backups are authoritative. Browser local storage is development/UI preference state and is not release persistence.

Logs contain route templates, status, duration and sanitized request/project/operation identifiers. Bodies, credentials, cookies, authorization/CSRF values, source content, summaries and imported output are redacted. `/api/metrics` contains aggregate operational measurements without project content.

## Retention and deletion

- Sessions expire at the configured TTL and are revoked on logout/password rotation.
- Durable idempotency responses expire after 24 hours.
- Backup retention is defined in `RECOVERY_RUNBOOK.md`; backup access must be at least as restrictive as live database access.
- Release evidence and dossiers follow the documented operator retention workflow.
- v1.0 does not yet expose a complete project export-and-cryptographic-erasure UI. Database-level deletion must be planned and verified by the operator; this is a known limitation and prevents claims of automated right-to-erasure handling.

## Supported boundary

v1.0 is an authenticated, single-installation private-network deployment. Direct public exposure, multi-tenant isolation, realtime collaboration, SaaS administration, billing and marketplace plugins are unsupported. TLS termination and perimeter protection are operator responsibilities when traffic leaves a trusted private network.

## AI and integrations

External/AI material remains source input until accepted through Review Queue. Autonomous truth mutation is unsupported. OpenAI/model calls, repository-provider synchronization, scheduled notifications and plugin execution are deferred; credentials for those integrations are therefore not stored by the v1.0 core.

## Operational limitations

- PostgreSQL 16, Node.js 24 LTS and pnpm 11.5.2 are the validated baselines.
- Production requires database mode; fixture/mock mode is development-only and production builds reject an explicit mock setting.
- The release candidate is not released until remote CI, immutable image scans, clean-room target installation, timed rollback and independent-operator execution are attached to the dossier.
- Accessibility automation covers serious/critical axe findings, keyboard skip/focus, reduced motion and 200% zoom on critical Chromium journeys. Formal screen-reader/usability testing by an independent user remains required.

## Deferred after v1.0

Repository scanning, GitHub/Gitea synchronization, model integrations, MCP/ChatGPT integration, multi-user administration, notifications, scheduled health checks, extensions and autonomous mutations remain outside the frozen v1.0 surface.
