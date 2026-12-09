# Contributing

Thanks for your interest in ProjectBrain. Contributions must preserve project isolation, auditability and governed repository delivery.

## Ground rules

- Use synthetic project data and isolated test repositories.
- Never commit imported private source, session packs, screenshots of real projects, credentials, `.env` files or runtime databases.
- Keep external writes on explicit change branches and require validation of the exact head before review.
- Document changes to data retention, authorization, webhooks and MCP boundaries.
- Add regression tests for approval, idempotency, path containment and export boundaries.
- Keep generated files and editor state out of Git.

## Before opening a pull request

```bash
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run lint
pnpm run test
pnpm run build
pnpm --filter projectbrain-api run typecheck
pnpm --filter projectbrain-api run test
```

Run `pnpm run audit:openapi` and `pnpm run audit:architecture` when you change API routes or module structure.

## Security issues

Do not report vulnerabilities in public issues. Follow [SECURITY.md](SECURITY.md).
