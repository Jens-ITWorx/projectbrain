# Docker and Unraid setup

ProjectBrain can run as a multi-container Docker Compose stack or as a single Unraid container.

## Docker Compose

1. Copy `.env.example` to `.env` and replace every placeholder secret.
2. Start the stack with `docker compose up -d --build`.
3. Open `http://<host>:1209` and sign in with the owner account from `.env`.

The `frontend`, `backend`, `analysis-worker` and `postgres` services share an internal network. Only the web port is published. Database migrations run when the backend starts.

## Unraid

Two templates are provided:

| Mode | Template | Environment example |
| --- | --- | --- |
| Single container (recommended) | `docker/unraid/projectbrain-container-template.xml` | `docker/unraid/projectbrain-container.env.example` |
| Compose-based | `docker/unraid/projectbrain-compose-template.xml` | `docker/unraid/projectbrain.env.example` |

The single-container image is built from `Dockerfile.unraid` and runs nginx, the Fastify backend and an embedded PostgreSQL with persistent appdata storage.

Helper scripts:

- `scripts/deploy-unraid-single.sh` builds and (re)starts the single-container image.
- `scripts/deploy-unraid.sh` builds and (re)starts the Compose-based stack.

Both scripts expect a checkout on the Unraid host and a filled-in environment file. See [`docker/unraid/README.md`](../docker/unraid/README.md) for the full walkthrough, including volumes, upgrades and backups.

## Before upgrading

- Back up the PostgreSQL data directory or volume.
- Review new migrations in `backend/prisma/migrations`.
- After the upgrade, check that sign-in and a project page still work.
