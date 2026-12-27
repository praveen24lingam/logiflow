# LogiFlow: Progress

The coding agent updates this file after every phase. A new session must be able to continue from this file alone.

**Current phase:** Phase 2 (Design tokens, app shell and sign-in screens)
**Next step:** Phase 2, task 2.1
**Waiting for the owner:** Start Docker Desktop to verify `docker compose up -d --wait` twice (optional for tests, which use `MongoMemoryReplSet`)

## Overview

| Phase | Name | Status |
|---|---|---|
| 0 | Repository and tooling | done |
| 1 | Database foundation and auth API | done |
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

### Phase 1: Database foundation and auth API

Status: done
Finished on: 2026-12-27
Commit: pending (will be committed right after this update)

What was built:
- Six Version 1 Mongoose models with `strict: 'throw'`, `$jsonSchema` validators, and exact indexes from `DATABASE.md`: `User`, `Shipment`, `TrackingEvent`, `AuditLog`, `IdempotencyKey`, and `RefreshToken` (`notifications` was not created).
- `db/ensureDatabase.ts` (creates collections/validators or updates via `collMod`, then creates indexes idempotently) and `db/withTransaction.ts` (`readConcern: 'snapshot'`, `writeConcern: 'majority'`).
- Auth module (`modules/auth/auth.schemas.ts`, `auth.service.ts`, `auth.routes.ts`): `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh` (30s grace period, family revocation on reuse after 30s), `POST /api/auth/logout`, `GET /api/auth/me`.
- Middleware: `validate.ts` (Zod strict schemas, writes validated query/params/body to `res.locals`), `requireAuth.ts`, `requireRole.ts`, `requireOrigin.ts`, `rateLimits.ts` (global 600/15m, login IP+email 10/15m & IP 50/15m skipping successes, register 10/1h, exported booking limiter 30/1h).
- Wired `helmet()`, `cookieParser()`, `globalLimiter`, `ensureDatabase()`, and `listRegisteredRoutes()` into `app.ts` and `server.ts`.
- Tests: `test/database.test.ts`, `test/auth.test.ts`, `test/access.test.ts`. Key proof tests:
  - Database refuses two active shipments for one driver: `database foundation > database itself refuses two active shipments for the same driver` (`test/database.test.ts`).
  - Old refresh token ends the session family: `auth API > rotates refresh token, allows reuse within 30s, and ends family after 30s` (`test/auth.test.ts`).
  - Access test fails when a route is missing: `access matrix > detects when a registered route is missing from the access table` (`test/access.test.ts`).

Test results (`npm run check` + `npm run build`):
- `npm run typecheck`: passed (`apps/api` and `apps/web`)
- `npm run lint`: passed (0 errors, 0 warnings)
- `npm test`: 5 test files passed, 18 tests passed (`replicaSet.test.ts`: 1, `health.test.ts`: 4, `database.test.ts`: 5, `access.test.ts`: 3, `auth.test.ts`: 5)
- `npm run build`: both workspaces built cleanly

Screens checked at 375px and 1440px: not applicable (web app not changed in Phase 1).

Known problems:
- Minor deprecation warning from `express-rate-limit` about default export vs named `{ rateLimit }`.

Changes to the documents, and why:
- None.

Suggestions for the owner:
- None for Phase 1.

Next step: Phase 2, task 2.1 (`tokens.css`, font packages, and `check:tokens`).

In simple words:
Phase 1 builds the database safety nets and user authentication. MongoDB itself now enforces rules like "one active shipment per driver" and "a customer cannot have an `activeShipmentId`" using `$jsonSchema` validators and partial unique indexes, so even a bug in application code cannot corrupt the data. Login uses short-lived JWT access tokens in memory and rotating refresh tokens in an `HttpOnly` `SameSite=Strict` cookie; if an old refresh token is reused after 30 seconds, the entire login session family is revoked to protect against stolen tokens.

Files to read, in this order:
1. `apps/api/src/models/User.ts`
2. `apps/api/src/models/Shipment.ts`
3. `apps/api/src/db/ensureDatabase.ts`
4. `apps/api/src/db/withTransaction.ts`
5. `apps/api/src/modules/auth/auth.service.ts`
6. `apps/api/src/middleware/requireAuth.ts`
7. `apps/api/src/middleware/rateLimits.ts`
8. `apps/api/test/access.test.ts`

## Checks for the owner

Things that the agent could not check itself. The agent adds a line, and the owner ticks it off.

- [ ] Start Docker Desktop and run `docker compose up -d --wait` twice, then verify `docker compose exec mongo mongosh --quiet --eval "rs.status().ok"` prints `1`.
- [ ] Copy `.env.example` to `.env`, run `npm run dev`, and open `http://localhost:5173` to confirm `/api/health` renders through the proxy.
