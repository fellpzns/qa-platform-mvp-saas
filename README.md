# QA Platform

Monorepo for a multi-tenant QA platform. PostgreSQL row-level security is fail-closed: a query only sees a tenant after `withTenantContext` sets `app.current_tenant_id` for that transaction.

## Layout

- `apps/api` — NestJS, Prisma, OpenAPI at `/api/docs`, `/health`
- `apps/web` — Next.js App Router
- `apps/worker` — BullMQ workers for `ci-ingestion` and `evidence-redaction`
- `packages/shared` — roles, Zod schemas, queue names
- `docker-compose.yml` — PostgreSQL 16, Redis 7, MinIO (`staging`, `evidence`)

## Local stack

```bash
cp .env.example .env
docker compose up -d
set -a && source .env && set +a
pnpm install
pnpm db:migrate
pnpm db:seed
```

`db_migrator` owns the schema and runs migrations. `db_app` is `NOINHERIT LOGIN NOBYPASSRLS` and is the runtime role. Tenant-scoped tables force row-level security. `audit_logs` and `test_case_versions` reject `UPDATE` and `DELETE`.

Sessions live in `sessions`. The cookie stores an opaque token; the database stores only its SHA-256. Passwords use argon2id. Member invitations live in `tenant_invitations` and store only a SHA-256 of the invite token. The invited person opens `/invitations/:token`, sets a password when the account is new, or proves an existing account with its current password or a matching session. The raw invite token is returned only when `NODE_ENV` is not `production` and `EXPOSE_INVITE_TOKEN_FOR_DEV=true`. Open http://localhost:3000/login after seeding.

## Demo credentials

Password for every seeded user: `Password123!`

| Email | Organization | Role |
| --- | --- | --- |
| `alice@acme.test` | Acme and Globex | Owner on Acme, Admin on Globex |
| `bob@acme.test` | Acme | Member with no projects |
| `carol@globex.test` | Globex | Owner |
| `ada@acme.test` | Acme | Owner |
| `grace@acme.test` | Acme | Member on project `WEB` |
| `bob@globex.test` | Globex | Owner |

## Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:integration
pnpm build
pnpm test:e2e
```
