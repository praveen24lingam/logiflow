# LogiFlow: Progress

The coding agent updates this file after every phase. A new session must be able to continue from this file alone.

**Current phase:** Phase 1 (Database foundation and auth API)
**Next step:** Phase 1, task 1.1
**Waiting for the owner:** Start Docker Desktop to verify `docker compose up -d --wait` twice (optional for tests, which use `MongoMemoryReplSet`)

## Overview

| Phase | Name | Status |
|---|---|---|
| 0 | Repository and tooling | done |
| 1 | Database foundation and auth API | not started |
| 2 | Design tokens, app shell and sign-in screens | not started |
| 3 | Booking with idempotency | not started |
| 4 | Driver assignment and status rules | not started |
| 5 | Search, filters and pagination | not started |
| 6 | Seed data, demo logins and Version 1 deployment | not started |
| 7 | Notification outbox and email worker | not started |
| 8 | Failed jobs and sent emails | not started |
| 9 | Audit log screen and dashboard | not started |
| 10 | Full tests, Swagger and CI | not started |
| 11 | Final review and Version 2 deployment | not started |

Status is one of: `not started`, `in progress`, `done`, `waiting for the owner`.

## How to fill in a phase

Copy this block below "Phase notes" for each phase.

```
### Phase N: name

Status:
Finished on:
Commit:

What was built:
-

Test results (paste the summary of `npm run check`):

Screens checked at 375px and 1440px (or: could not take screenshots, please check):

Known problems:
-

Changes to the documents, and why:
-

Next step:

In simple words:
What was built, why it is built this way, and what would go wrong without it.

Files to read, in this order:
1.
```

## Phase notes

### Phase 0: Repository and tooling

Status: done
Finished on: 2026-12-27
Commit: pending (will be committed right after this update)

What was built:
- Root npm workspaces (`apps/api`, `apps/web`), TypeScript 6.0 (`~6.0.3`) strict mode via `tsconfig.base.json`, ESLint flat config (`eslint.config.mjs`), `.nvmrc` (`24`), `.gitignore`, `.env.example` (all V1/V2/seed/web env vars with no real values), and root scripts (`dev`, `typecheck`, `lint`, `test`, `build`, `check`).
- `docker-compose.yml` with MongoDB 8.0 single-member replica set (`rs0`) and Valkey 8 (`noeviction`, no persistence).
- API skeleton in `apps/api`: `config/env.ts` (Zod validation), `lib/logger.ts` (`pino` with redaction), `lib/errors.ts` (`AppError` with Version 1 code table), `middleware/requestId.ts` (`X-Request-Id` and `Cache-Control: no-store`), `middleware/errorHandler.ts`, `db/connect.ts`, `modules/health/health.routes.ts` (`GET /api/health`), `app.ts`, and `server.ts` (graceful `SIGTERM`/`SIGINT` shutdown with 20s timeout).
- Web skeleton in `apps/web`: Vite 8, React 19, Tailwind CSS 4, React Router 8, TanStack Query 5, `/api` dev proxy to `http://localhost:4000`, and a minimal start page displaying `/api/health`.
- Test setup in `apps/api`: Vitest 5, Supertest, and `MongoMemoryReplSet` (1 member) in `test/globalSetup.ts` + `test/testDb.ts` (unique database per test file), with `test/health.test.ts` and `test/replicaSet.test.ts`.

Test results (`npm run check` + `npm run build` + `docker compose config --quiet`):
- `npm run typecheck`: passed (`apps/api` and `apps/web`, strict TypeScript 6.0.3)
- `npm run lint`: passed (0 errors, 0 warnings)
- `npm test`: 2 test files passed, 5 tests passed (`health.test.ts`: 4, `replicaSet.test.ts`: 1)
- `npm run build`: both workspaces built cleanly
- `docker compose config --quiet`: valid

Screens checked at 375px and 1440px: not applicable yet (no real screens or colours in Phase 0).

Known problems:
- Docker Desktop is not currently running on this machine, so `docker compose up -d --wait` could not be executed twice against a live daemon. The YAML passed `docker compose config --quiet`.
- The folder was not yet a git repository when started; `git init -b main` was run so each phase can be committed cleanly.

Changes to the documents, and why:
- Added rule 11 ("Follow exactly" clarification) to `AGENTS.md` under "How to work", per owner instruction.
- Added `apps/web/src/vite-env.d.ts` (`/// <reference types="vite/client" />`) so TypeScript 6.0 accepts side-effect CSS imports (`import './index.css'`).

Suggestions for the owner:
- None for Phase 0.

Next step: Phase 1, task 1.1 (six Version 1 collections with schemas, validators, indexes, and `ensureDatabase`).

In simple words:
Phase 0 sets up the empty foundation for both the backend (`apps/api`) and frontend (`apps/web`) in one repository. The API checks its environment variables at startup, gives every request a unique ID, turns unexpected crashes into a safe `INTERNAL_ERROR` response without leaking secrets, and shuts down cleanly on `SIGTERM`. Without the replica set setup in Docker Compose and `MongoMemoryReplSet`, MongoDB would refuse transactions in later phases.

Files to read, in this order:
1. `package.json`
2. `docker-compose.yml`
3. `apps/api/src/config/env.ts`
4. `apps/api/src/lib/errors.ts`
5. `apps/api/src/app.ts`
6. `apps/api/src/server.ts`
7. `apps/api/test/globalSetup.ts`
8. `apps/web/vite.config.ts`

## Checks for the owner

Things that the agent could not check itself. The agent adds a line, and the owner ticks it off.

- [ ] Start Docker Desktop and run `docker compose up -d --wait` twice, then verify `docker compose exec mongo mongosh --quiet --eval "rs.status().ok"` prints `1`.
- [ ] Copy `.env.example` to `.env`, run `npm run dev`, and open `http://localhost:5173` to confirm `/api/health` renders through the proxy.
