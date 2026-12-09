# ProjectBrain v1.0 Decisions

## D-001 — v1.0 deployment boundary

- Date: 2026-07-29
- Context: ProjectBrain is self-hosted and stores sensitive project context. The API currently has no identity boundary.
- Options: trusted LAN without auth; authenticated private network; public multi-tenant SaaS.
- Decision: v1.0 supports an authenticated private-network deployment. Public internet exposure is unsupported without a documented TLS reverse proxy and equivalent perimeter controls.
- Reason: authentication is required even on a home or office network, while multi-tenant SaaS scope would delay the core release.
- Trade-off: owner bootstrap and session operations become mandatory; multi-tenant administration remains deferred.
- Rollback: trusted-LAN demo mode may exist only as an explicit development configuration and never as a production default.

## D-002 — supported runtime baseline

- Date: 2026-07-29
- Updated: 2026-08-23
- Decision: Node.js 24 LTS, pnpm 11.5.2 (lockfile package-manager version), PostgreSQL 16, and Playwright-managed current Chromium/Firefox/WebKit are the v1.0 validation baseline.
- Managed validation bounds its PostgreSQL service to 0.5 CPU, 512 MiB, and 128 PIDs under the Docker cgroup parent; the full browser validation remains enabled.
- Reason: Node 24 is the active LTS line and is validated consistently across local tooling, CI and release containers; the repository already targets PostgreSQL 16 and pins pnpm 11.5.2.
- Trade-off: Node 22 is no longer a release-proof environment for new ProjectBrain builds.
- Rollback: expand the support matrix only after CI proves another version.

## D-003 — evidence hierarchy

- Date: 2026-07-29
- Decision: runtime, database, browser and recovery evidence outrank source guards. Existing RC checks remain classified historical safeguards until consolidated.
- Reason: source-pattern checks can pass while behavior is broken.
- Consequence: `audit:all` passing is necessary only where retained, never sufficient for release.

## D-004 — owner authentication and sessions

- Date: 2026-07-29
- Context: v1.0 needs a secure self-host bootstrap without expanding into multi-tenant administration.
- Options: reverse-proxy basic auth; stateless JWT; database-backed server sessions.
- Decision: bootstrap one owner from installation secrets, hash passwords with Node's scrypt, store only SHA-256/HMAC-contextualized random session-token hashes, use signed HTTP-only SameSite=Strict cookies, and require a per-session CSRF token for mutations.
- Reason: server sessions support immediate logout and credential rotation, keep authorization state server-side and avoid long-lived bearer tokens in browser storage.
- Trade-offs: database availability is required for production login; fixture mode has an isolated in-memory store solely for development/tests.
- Consequences: production secrets are generated during Unraid installation; changing the owner password increments a credential version and revokes all sessions.
- Rollback: the auth plugin is centralized and can be replaced without changing domain routes; disabling auth in production is not supported.

## D-005 — Unraid single-container init privilege exception

- Date: 2026-07-29
- Context: the standard frontend and backend images can run unprivileged, but the supported Unraid single-container artifact initializes/chowns a persistent PostgreSQL directory before dropping PostgreSQL to its dedicated account.
- Options: keep root without documentation; split Unraid into multiple containers; use a root init process with unprivileged service processes.
- Decision: standard frontend and backend images run as non-root. The v1.0 Unraid compatibility image retains a root init process solely for volume initialization and process supervision; PostgreSQL runs as `postgres`, nginx workers drop privileges, no Docker socket is mounted and no additional capabilities are granted.
- Reason: preserves the existing one-container Unraid installation contract without running the database as root.
- Risk: a compromise of the init/supervisor context has greater impact than in the split deployment.
- Compensating controls: authenticated private-network boundary, no privileged mode, no host namespaces/socket, minimal Alpine packages, read-only application source, dedicated database user, scanner exception limited to `DS-0002` in this Dockerfile.
- Exit/revisit: prefer the split non-root Compose deployment where practical; remove the exception when the Unraid template can migrate without breaking existing data volumes.

## D-006 — critical-domain coverage baseline

- Date: 2026-07-29
- Decision: the first independent frontend-domain gate enforces at least 55% statements, 45% branches, 45% functions and 55% lines across audit scoring, evidence closure, context selection, runtime normalization, release readiness, blueprint and brainstorm engines.
- Evidence: the initial seven-rule suite measures 61.30% statements, 46.97% branches, 46.59% functions and 60.26% lines.
- Reason: these thresholds fail on meaningful regression while remaining achievable before the large blueprint and brainstorm engines are split by responsibility.
- Ratchet: thresholds may only rise. Phase 6 must either raise them after decomposition or record a specific exception for unreachable defensive paths.

## D-007 — durable mutation replay and conflict semantics

- Date: 2026-07-29
- Decision: database-mode core-loop mutations persist response envelopes in `IdempotencyRecord` for 24 hours; replay returns the original status and body after API restart.
- Concurrency rule: final review decisions and project-update application are atomic one-winner transitions. A later or concurrent non-idempotent attempt receives `409` instead of silently overwriting state or duplicating side effects.
- Fixture mode retains the process-local store because it is development-only and not release evidence.

## D-008 — canonical transport contracts

- Date: 2026-07-29
- Decision: `@projectbrain/contracts` owns canonical Zod runtime schemas, transport types and persistent-core route paths. Backend route validation, frontend response parsing and the generated OpenAPI 3.1 artifact consume this package.
- Drift rule: `pnpm audit:openapi` compares the generated document byte-for-byte with the committed artifact and runs in CI.
- Runtime rule: every JSON response crossing the real HTTP boundary must match the canonical success/error envelope; malformed responses fail with `API_CONTRACT_VIOLATION`.
- Production rule: an explicit `VITE_PROJECTBRAIN_CLIENT_MODE=mock` production build is rejected; an unspecified production build selects real mode.
- Scope: persistence records remain Prisma-owned and are not exported as transport DTOs. The Vite middleware remains a development compatibility surface and receives no new product endpoints.

## D-009 — architecture and bundle budgets

- Date: 2026-07-29
- Decision: new TypeScript modules are limited to 800 lines. Nineteen named legacy modules have documented temporary ceilings that forbid further growth while extraction work continues.
- Bundle budgets: the uncompressed application entry chunk is limited to 525 kB and each non-vendor lazy route chunk to 130 kB.
- Enforcement: `pnpm audit:architecture` requires a production build, rejects the deprecated UI/layout compatibility tree and runs in CI.
- Ratchet: ceilings may decrease but may not increase without a new decision that names the regression and compensating evidence.

## D-010 — minimum operational telemetry

- Date: 2026-07-29
- Decision: `/api/metrics` exposes content-free Prometheus metrics for HTTP rate/error/latency and PostgreSQL dependency state. Structured completion logs include only sanitized correlation identifiers, route templates, status and duration.
- Privacy rule: bodies, cookies, authorization/CSRF headers, usernames, passwords, captured content, summaries and imported output are redacted by default.
- Correlation rule: caller-supplied request/operation IDs must match a bounded safe-character format; unsafe values are replaced or ignored to prevent log injection.
- Artifact rule: every push release-result job generates CycloneDX 1.6 source dependency metadata and SLSA v1-shaped provenance, while BuildKit attaches image-level SBOM/provenance to commit-tagged OCI artifacts.

## D-011 — release-image evidence and scanner pinning

- Date: 2026-07-29
- Decision: the release job records SHA-256 digests for both commit-tagged OCI archives and scans the extracted backend and frontend OCI layouts, not only the source tree.
- Failure rule: any unaccepted high/critical vulnerability, misconfiguration or secret fails the job; JSON reports upload even when either scan fails.
- Supply-chain rule: the Trivy action is pinned to the immutable commit behind v0.36.0 rather than a mutable version tag.
- Evidence boundary: workflow configuration is not release proof. Phase 8 remains open until a successful remote run and target-host digest comparison are retained.

## D-012 — immutable staging transport

- Date: 2026-07-29
- Decision: a release candidate is transported as the two CI-produced OCI archives plus their digest manifest. The supported staging helper verifies hashes, imports through Skopeo and starts a commit-tagged Compose override with `--no-build --pull never`.
- Isolation rule: staging receives its own Compose project name, container names, PostgreSQL volume and external port; it cannot replace the active stack implicitly.
- Evidence rule: the helper records archive hashes, loaded image IDs, readiness response and UTC verification time beside the downloaded evidence.
- Promotion boundary: traffic switching remains an explicit operator action after browser, migration and telemetry checks; static validation of the helper does not count as a deployment.

## D-013 — explicit TypeScript project coverage

- Date: 2026-07-29
- Context: the root solution-style `tsconfig.json` contains no source files, so `tsc --noEmit` could report success without compiling the application or Vite configuration.
- Decision: the root `typecheck` command must compile `tsconfig.app.json` and `tsconfig.node.json` explicitly. `audit:typecheck-gate` verifies both project arguments before the quality suite runs.
- Evidence: enabling the real gate exposed more than 100 latent errors across DTOs, runtime models, mocks, UI adapters and Vite middleware; these were repaired and the dual-config compiler, lint, build, unit and architecture gates now pass.
- Ratchet: a solution-only or implicit root compiler command is prohibited even if it currently exits successfully.

## D-014 — project command-service extraction

- Date: 2026-07-29
- Decision: cohesive mutation domains leave `ProjectContext` as dependency-injected command factories before any persistence behavior is changed. The context remains the composition boundary; services own domain transformations and evidence-log creation.
- First boundaries: brainstorm lifecycle/conversions, Source Library capture/review/archive, a shared archive service for ten evidence types, and all repo blueprint/expansion/delivery/work-plan/state generators.
- Evidence rule: an archive record may only be appended after the target entity is resolved; unknown IDs are no-ops and must not create success history.
- Delivery rule: a repo delivery package requires a non-empty explicit file manifest derived from a blueprint, expansion brief or imported-gap file list; an empty executable-looking package is invalid.
- State rule: a work plan without source packages remains draft with a blocked bootstrap item; a repo snapshot is explicitly ProjectBrain-derived and must expose missing prerequisites as gaps rather than imply live filesystem truth.
- Feedback rule: pasted execution reports remain review-gated; accepted evidence may create only an explicitly ProjectBrain-derived snapshot, and follow-up handoff identity must be identical in the returned entity, persisted entity and audit log.
- Bridge rule: Browser Bridge is a user-controlled copy/paste transport, not runtime truth; blank responses create nothing and every parsed result remains `needs-review` with bridge/session/handoff links.
- Guided-evidence rule: checklist evidence starts unrouted and `needs-review`; follow-up closure owns one stable review identity, while acceptance resolves that same review and routes the session as release proof.
- History rule: hiding is a reversible presentation mutation and is idempotent; original module data remains intact, while receipts and release archives require non-empty identities and are rebound to the requested project before storage.
- Skill rule: manual and recommended skill selections upsert by skill identity, preserve one active selection per skill and refuse blank identities without an audit success write.
- Intake rule: repository input is imported evidence rather than filesystem truth; downstream expansion or delivery generation requires an active intake, a matching gap and that gap's explicit capability flag, while both source IDs remain attached to the resulting artifact.
- First-run rule: only known action/review identities may mutate state; starter sprint IDs are collision-refused, all generated output enters review-gated, and implementation-task refresh preserves the original identity, creation time and operator approval.
- Testability rule: time, project lookup and selector dependencies are injectable so success, missing-entity and deduplication behavior can be proven without rendering React.
- Ratchet: each extraction must lower the context ceiling and preserve browser, real-mode and aggregate quality evidence.

## D-015 — serialized work-graph decisions

- Date: 2026-10-04
- Decision: work-graph reconciliation, dependency edits, ready-work claims and expired-work reclaim serialize through a transaction-scoped `FOR NO KEY UPDATE` lock on the existing Project row. This remains compatible with the `KEY SHARE` foreign-key checks used by existing node-first completion transactions. Multi-node expiry reclaim joins the project-first order before selecting or locking nodes, preventing it from inverting row locks with reconciliation. Reconciliation and derived-edge replacement commit atomically, and a claim reconciles, ranks and performs its lease CAS in the same transaction.
- Lease rule: a live claim keeps the derived dependency set it was issued against; source-derived edge changes apply after that lease expires. Explicit dependency edits are rejected for a live lease. Expired claims re-enter ranking only after dependency and scope checks.
- Boundary: the Project lock coordinates these work-graph operations across processes. Source-domain writers that do not acquire it are not serialized by this decision. Work-graph transactions contain database work only; they do not perform remote I/O.
