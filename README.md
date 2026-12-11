# QA Platform

Monorepo da plataforma de QA com autenticação por sessão, organizações isoladas por row-level security e RBAC zero-trust por projeto.

## Subir localmente

Requer Node.js 22+, pnpm e PostgreSQL 16.

```bash
docker compose up -d
pnpm install
cp apps/api/.env.example apps/api/.env
pnpm db:migrate
pnpm db:seed
pnpm --filter api start:dev
pnpm --filter web dev
```

A API sobe em `http://localhost:3001` (OpenAPI em `/docs`) e a interface em `http://localhost:3000`.

A API conecta como `db_app`, um papel sem superusuário e sem dono das tabelas, então o PostgreSQL aplica as políticas de RLS. Migrações e o seed usam o superusuário `postgres`.

## Credenciais de demonstração

Senha de todos os usuários semeados: `Password123!`

| E-mail | Organização | Papel | O que você vê |
| --- | --- | --- | --- |
| `alice@acme.test` | Acme e Globex | Owner na Acme, Admin na Globex | Todos os projetos da organização ativa. Pode convidar membros. |
| `bob@acme.test` | Acme | Member | Nenhum projeto. Acesso zero-trust: a lista fica vazia e a URL direta de um projeto não revela que ele existe. |
| `carol@globex.test` | Globex | Owner | O projeto `PAY`. |

Projetos semeados: `WEB` e `API` na Acme, `PAY` na Globex.

## Verificação

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm test:unit
pnpm test:integration
pnpm test:e2e
```

Os testes de integração usam o banco `qa_test` e a conexão `db_app`. O Playwright usa o banco `qa` já semeado.
