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

## Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm --filter @qa/api test:integration
pnpm build
pnpm --filter @qa/web test:e2e
```
