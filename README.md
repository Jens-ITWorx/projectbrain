# ProjectBrain

**A self-hosted workspace that turns software requests into traceable, reviewable delivery.**

Open a project, describe the outcome you want, and follow every decision, check and piece of delivery evidence in one place. ProjectBrain keeps repository context and earlier decisions next to the work, so anyone can pick a project up again without reconstructing its history.

![ProjectBrain catalogue with the current project, next action and portfolio totals](docs/screenshots/mock-portfolio.png)

*The demo mode shows two fictional sample projects.*

## Contents

- [Features](#features)
- [How it works](#how-it-works)
- [Quick start: demo mode](#quick-start-demo-mode)
- [Self-hosting](#self-hosting)
- [Configuration](#configuration)
- [Development](#development)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [Security](#security)
- [License](#license)

## Features

- **Portfolio overview** – what needs attention, active work, recovery and recent delivery across all projects.
- **Project workspace** – overview, request form, attention inbox, results and a chronological activity log.
- **Repository intake and analysis** – project knowledge with provenance, freshness and conflict signals, plus supplementary source libraries.
- **Work graphs** – durable tasks with dependencies, priorities, bounded recovery and explicit completion criteria.
- **Governed Gitea delivery** – work branches, exact-head validation, pull requests and controlled merges.
- **Evidence and release tracking** – implemented, validated, merged, deployed and runtime-verified are kept as separate outcomes.
- **Context packs and MCP** – hand bounded project context to external AI assistants and coding agents through an authenticated MCP endpoint.
- **Single sign-on** – optional Microsoft Entra ID login next to the built-in owner account.

High-risk or destructive work always stays a human decision. A reachable endpoint, mock success or a passing build is never treated as proof of a production deployment.

## How it works

```mermaid
flowchart LR
  A[Project and repository] --> B[Request and constraints]
  B --> C[Plan and governed execution]
  C --> D[Validate and recover]
  D --> E[Result and evidence]
  C --> F[Human decision when required]
  F --> C
```

![ProjectBrain request workspace with the request form and connection checklist](docs/screenshots/mock-project-overview.png)

The request workspace shows the goal, the part of the project in focus, and which connections are ready. Use **Your attention** for genuine product and risk decisions, **Results** for completed work and its evidence, and **Activity** for history and recovery.

## Quick start: demo mode

The frontend ships a development-only mock client, so you can explore the product without a database or repository credentials.

Requirements: **Node.js 24** and **pnpm 11** (see `.nvmrc` and `package.json`).

```bash
pnpm install --frozen-lockfile
VITE_PROJECTBRAIN_CLIENT_MODE=mock pnpm dev
```

PowerShell:

```powershell
$env:VITE_PROJECTBRAIN_CLIENT_MODE = 'mock'; pnpm dev
```

Open the URL Vite prints. Mock data is synthetic; production builds refuse mock mode.

## Self-hosting

Requirements: Docker with Compose and persistent storage for PostgreSQL.

```bash
git clone https://github.com/Jens-ITWorx/projectbrain.git
cd projectbrain
cp .env.example .env
# Edit .env: set a unique database password, owner login and auth secret.
docker compose up -d --build
```

ProjectBrain is then available on port `1209`. The stack contains:

| Service | Role |
| --- | --- |
| `frontend` | React app served by nginx, proxies `/api` to the backend |
| `backend` | Fastify API (auth, projects, delivery, MCP) |
| `analysis-worker` | Background repository analysis and reconciliation |
| `postgres` | PostgreSQL database (Prisma migrations run on start) |

The server refuses to start in production with the placeholder secrets from `.env.example`.

**Upgrading:** back up the database volume, pull the new version, review new Prisma migrations in `backend/prisma/migrations`, run `docker compose up -d --build` and check that sign-in and a project page still work.

**Unraid:** a single-container image is available through `Dockerfile.unraid` and the templates in `unraid/` and `docker/unraid/`.

## Configuration

All settings live in `.env` (start from [`.env.example`](.env.example)). The most important ones:

| Variable | Purpose |
| --- | --- |
| `POSTGRES_PASSWORD`, `DATABASE_URL` | Database credentials |
| `PROJECTBRAIN_OWNER_USERNAME`, `PROJECTBRAIN_OWNER_PASSWORD` | Built-in owner account |
| `PROJECTBRAIN_AUTH_SECRET` | Session signing secret (at least 32 random characters) |
| `PROJECTBRAIN_PUBLIC_URL` | Public URL of your instance |
| `PROJECTBRAIN_WEB_PORT` | Host port of the web interface (default `1209`) |
| `PROJECTBRAIN_GITEA_URL`, `PROJECTBRAIN_GITEA_TOKEN` | Read access to your Gitea server |
| `PROJECTBRAIN_GITEA_WRITE_TOKEN` | Optional separate token for governed writes |
| `PROJECTBRAIN_GITEA_MERGE_POLICIES_JSON` | Per-repository merge policies (see `config/`) |
| `PROJECTBRAIN_MCP_ENABLED` | Enable the authenticated MCP endpoint |
| `PROJECTBRAIN_ENTRA_*` | Optional Microsoft Entra ID login ([guide](docs/MICROSOFT_ENTRA_LOGIN.md)) |

Give the read token access only to the repositories you want ProjectBrain to see. Configure the write token only if you want governed execution. Tokens, webhook secrets and MCP credentials stay on the server and never reach the browser.

## Development

```bash
pnpm install --frozen-lockfile

# Database for local development
docker compose -f docker-compose.dev.yml up -d postgres

# Frontend (Vite) and backend (Fastify) in two terminals
pnpm dev
pnpm --filter projectbrain-api run dev
```

Set a local `DATABASE_URL` and apply migrations through the backend scripts (see [backend/README.md](backend/README.md)). The development database credentials are for local use only.

Checks to run before opening a pull request:

```bash
pnpm run typecheck
pnpm run lint
pnpm run test
pnpm run build
pnpm --filter projectbrain-api run typecheck
pnpm --filter projectbrain-api run test
```

Browser tests use Playwright (`pnpm run test:e2e`). Tests that need a real database or authenticated flows require disposable infrastructure; fixture tests alone only prove development behaviour.

## Project structure

| Path | Contents |
| --- | --- |
| `src/` | React frontend: features, API clients and synthetic demo data |
| `backend/` | Fastify API, workers, Prisma schema and migrations |
| `packages/contracts/` | Shared TypeScript contracts between frontend and backend |
| `config/` | Architecture budgets, contract freeze and example merge policies |
| `docker/`, `unraid/` | nginx configuration and self-hosting templates |
| `e2e/` | Playwright browser tests |
| `scripts/` | Build, release and audit tooling |
| `docs/` | Product, architecture and operations documentation |

## Documentation

See [docs/README.md](docs/README.md) for the full index. Good starting points:

- [Product and UX contract](docs/UX_AUTONOMY_PRODUCT_CONTRACT.md)
- [Backend architecture decision](docs/REAL_BACKEND_ARCHITECTURE_DECISION.md)
- [Architecture decision records](docs/adr/)
- [API (OpenAPI)](docs/openapi/projectbrain-v1.json)

## Security

Please report vulnerabilities privately; see [SECURITY.md](SECURITY.md). Contribution guidelines are in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

No open-source license has been selected yet. The source is visible, but that does not grant rights to reuse, modify or redistribute it. See [docs/LICENSING.md](docs/LICENSING.md).
