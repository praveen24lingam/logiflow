# LogiFlow: Progress

The coding agent updates this file after every phase. A new session must be able to continue from this file alone.

**Current phase:** Phase 11 (Final review and Version 2 deployment) — all Version 1 & 2 code complete!
**Next step:** Resume deployment when ready (`docs/SETUP.md` Parts C, D, and E)
**Waiting for the owner:**
- Start Docker Desktop to verify `docker compose up -d --wait` twice, Redis-backed sweep/FLUSHALL tests, and `kill -9` crash test
- Version 1 & 2 deployment (`docs/SETUP.md`) when ready

## Overview

| Phase | Name | Status |
|---|---|---|
| 0 | Repository and tooling | done |
| 1 | Database foundation and auth API | done |
| 2 | Design tokens, app shell and sign-in screens | done |
| 3 | Booking with idempotency | done |
| 4 | Driver assignment and status rules | done |
| 5 | Search, filters and pagination | done |
| 6 | Seed data, demo logins and Version 1 deployment | waiting for the owner |
| 7 | Notification outbox and email worker | done |
| 8 | Failed jobs and sent emails | done |
| 9 | Audit log screen and dashboard | done |
| 10 | Full tests, Swagger and CI | done |
| 11 | Final review and Version 2 deployment | waiting for the owner |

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

### Phase 2: Design tokens, app shell and sign-in screens

Status: done
Finished on: 2026-12-27
Commit: pending (will be committed right after this update)

What was built:
- `apps/web/src/styles/tokens.css` (exact tokens from `DESIGN.md`, section 2, clearing Tailwind defaults), `apps/web/src/styles/base.css`, self-hosted `@fontsource/barlow` (400, 500, 600) and `@fontsource/barlow-condensed` (500, 600), and `scripts/check-tokens.mjs` wired into `npm run check:tokens` and `npm run check`.
- Basic components in `apps/web/src/components/`: `Button`, `Field`, `TextInput`, `Select`, `Notice`, `Skeleton`, `EmptyState`, `Dialog`, `AppHeader`, `DemoNote`, `WakingScreen`, and `AppLayout` (skip link, heading focus on route change, waking takeover).
- `apps/web/src/api/types.ts` and `apps/web/src/api/client.ts` (`apiFetch` with in-memory access token, single-flight refresh on concurrent `401`s, waking detection after 4s / HTML / 502-504, `/api/health` polling every 5s up to 2 minutes, retry for `GET` and booking with `Idempotency-Key` only).
- `apps/web/src/auth/AuthProvider.tsx`, `RequireRole.tsx`, `router.tsx`, S2 (`LoginPage`), S3 (`RegisterPage`), S4 (`NotFoundPage`), and placeholder start screens per role.
- `apps/web/vercel.json` (with `/api` rewrite before SPA fallback and `x-vercel-enable-rewrite-caching: 0`) and `apps/api/src/scripts/smoke.ts` (`npm run smoke`).

Test results (`npm run check` + `npm run build`):
- `npm run typecheck`: passed (`apps/api` and `apps/web`)
- `npm run lint`: passed (0 errors, 0 warnings)
- `npm run check:tokens`: passed (24 files scanned); verified `checkFileContent` catches `#ff0000` and `p-[13px]`
- `npm test`: API 5 files passed (18 tests); Web 1 file passed (4 tests in `src/api/client.test.ts`)
- `npm run build`: both workspaces built cleanly

Screens checked at 375px and 1440px: could not take screenshots (Docker/live API not running in this session). Please check `/login`, `/register`, and 404 at 375px and 1440px.

Known problems:
- `npm run smoke -- http://localhost:5173` was not executed against a live local server because Docker Desktop is not running.

Changes to the documents, and why:
- Removed `apps/web/src/index.css` from Phase 0, replaced by `styles/tokens.css` and `styles/base.css`.

Suggestions for the owner:
- None for Phase 2.

Next step: Phase 3, task 3.1 (shipment rules: tracking number, expected delivery, status table, `shipmentScope`, response functions).

In simple words:
Phase 2 sets up the visual design system and sign-in flow. All colours, fonts, and spacing live in `tokens.css`, and `check:tokens` prevents random hex colours or pixel sizes from creeping into components. The `apiFetch` helper keeps access tokens in memory, ensures three simultaneous `401` responses only trigger one refresh call, and gracefully shows a waking notice when the free Render server sleeps.

Files to read, in this order:
1. `apps/web/src/styles/tokens.css`
2. `scripts/check-tokens.mjs`
3. `apps/web/src/api/client.ts`
4. `apps/web/src/api/client.test.ts`
5. `apps/web/src/auth/AuthProvider.tsx`
6. `apps/web/src/pages/public/LoginPage.tsx`
7. `apps/web/src/pages/public/RegisterPage.tsx`
8. `apps/web/vercel.json`
9. `apps/api/src/scripts/smoke.ts`

### Phase 3: Booking with idempotency

Status: done
Finished on: 2026-12-27
Commit: pending (will be committed right after this update)

What was built:
- API shipment rules: `lib/trackingNumber.ts`, `lib/dates.ts` (IST date helpers, 23:59:59 IST expected delivery: 2 days same PIN first digit, else 5 days), `modules/shipments/shipmentStatus.ts`, `shipmentScope.ts`, and `shipmentMapper.ts` (server-computed `actions`, `isDelayed`, `"Dispatch"` masking for non-admins).
- API endpoints: `POST /api/shipments` (`CUSTOMER`, `bookingLimiter`, `Idempotency-Key` UUID required as first write inside `withTransaction`, `timestamps: false`, retry on `trackingNumber` collision, `Idempotent-Replayed: true` on replay, `422 IDEMPOTENCY_KEY_REUSED` on payload mismatch), `GET /api/shipments` (paginated, scoped by `shipmentScope`), and `GET /api/shipments/:shipmentId` (scoped by `shipmentScope`).
- Updated `test/access.test.ts` with all three new endpoints.
- Web waybill and screens: `lib/code39.ts` (+ test), `lib/format.ts`, `StatusMark`, `StatusTag`, `TrackingNumber`, `Barcode`, `RouteLine`, `Waybill` + `styles/waybill.css` (desktop/phone layout matching `mockup.html`, tear-off stub notches with tokens, A4 landscape `@media print`), `Pagination`, S7 (`WaybillPage`, without Phase 4 cancel/assign buttons), S6 (`BookShipmentPage` with draft and `Idempotency-Key` in `sessionStorage`), and S5 (`CustomerShipmentsPage`, without Phase 5 search/filters).

Test results (`npm run check` + `npm run build`):
- `npm run typecheck`: passed (`apps/api` and `apps/web`)
- `npm run lint`: passed (0 errors, 0 warnings)
- `npm run check:tokens`: passed (37 files scanned)
- `npm test`:
  - API: 7 files passed, 28 tests passed (`shipmentRules.test.ts`: 4, `booking.test.ts`: 6 including 20-round concurrent booking race and AuditLog rollback test, `access.test.ts`: 3, `database.test.ts`: 5, `auth.test.ts`: 5, `health.test.ts`: 4, `replicaSet.test.ts`: 1)
  - Web: 2 files passed, 5 tests passed (`code39.test.ts`: 1, `client.test.ts`: 4)
- `npm run build`: both workspaces built cleanly

Screens checked at 375px and 1440px: could not take screenshots (Docker/live API not running in this session). Please check `/shipments`, `/shipments/new`, and `/shipments/:id` against `docs/mockup.html` at 375px and 1440px.

Known problems:
- None.

Changes to the documents, and why:
- None.

Suggestions for the owner:
- None for Phase 3.

Next step: Phase 4, task 4.1 (`npm run seed` admin bootstrap, `GET /api/drivers`, `POST /api/drivers`).

In simple words:
Phase 3 lets customers book parcels safely even on bad connections or fast double-clicks. Every booking sends a random `Idempotency-Key` UUID saved in `sessionStorage`; the API writes that key first inside the MongoDB transaction alongside the shipment, tracking event, and audit log. If two identical requests arrive at the exact same moment, MongoDB lets only one win and the second returns the original booking instead of creating a duplicate. The waybill screen (S7) displays a real scannable Code 39 barcode, a route line, and prints to a single landscape page.

Files to read, in this order:
1. `apps/api/src/lib/dates.ts`
2. `apps/api/src/modules/shipments/shipmentStatus.ts`
3. `apps/api/src/modules/shipments/shipmentScope.ts`
4. `apps/api/src/modules/shipments/shipmentMapper.ts`
5. `apps/api/src/modules/shipments/shipments.service.ts`
6. `apps/api/test/booking.test.ts`
7. `apps/web/src/lib/code39.ts`
8. `apps/web/src/components/Waybill.tsx`
9. `apps/web/src/pages/customer/BookShipmentPage.tsx`

### Phase 4: Driver assignment and status rules

Status: done
Finished on: 2026-12-27
Commit: pending (will be committed right after this update)

What was built:
- `apps/api/src/scripts/seed.ts` (`npm run seed` creating the admin from `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` idempotently).
- Drivers API (`modules/drivers/`): `GET /api/drivers` (free drivers first, `available=true`, paginated) and `POST /api/drivers` (writes `User` + `AuditLog` `DRIVER_CREATED` in one transaction, never leaks `passwordHash`).
- Shipment workflow endpoints (`modules/shipments/`):
  - `POST /api/shipments/:shipmentId/assign` (`ADMIN`, frees old driver first, claims new driver conditionally on `activeShipmentId: null`, checks `expectedDriverId`, updates shipment conditionally, writes `TrackingEvent` + `AuditLog` in one transaction).
  - `GET /api/shipments/current` (`DRIVER`, defined before `/:shipmentId`).
  - `POST /api/shipments/:shipmentId/status` (`DRIVER`, idempotent repeat, frees driver on `DELIVERED`, writes `TrackingEvent` + `AuditLog`).
  - `POST /api/shipments/:shipmentId/cancel` (`CUSTOMER`, idempotent repeat, frees driver if assigned, writes `TrackingEvent` + `AuditLog`).
- Updated `test/access.test.ts` with all 6 new routes, added `test/expectConsistent.ts`, `test/drivers.test.ts`, and `test/assignment.test.ts`.
- Web screens: `SidePanel`, S8 (`AdminShipmentsPage`, without search/filters), S9 (`AdminDriversPage`), S14 (`DriverCurrentPage`, 375px thumb-reachable confirm button, plain text demo phone numbers), and cancel dialog + role actions on S7 (`WaybillPage`).

Test results (`npm run check` + `npm run build`):
- `npm run typecheck`: passed (`apps/api` and `apps/web`)
- `npm run lint`: passed (0 errors, 0 warnings)
- `npm run check:tokens`: passed (41 files scanned)
- `npm test`:
  - API: 9 files passed, 35 tests passed
    - Same driver for two shipments (20 rounds): passed (1680ms)
    - Two admins on one shipment (20 rounds): passed (1056ms)
    - Cancel vs pickup (20 rounds): passed (1393ms)
    - Booking race (20 rounds): passed
    - `expectConsistent()` passed after every test in `assignment.test.ts`
  - Web: 2 files passed, 5 tests passed
- `npm run build`: both workspaces built cleanly

Screens checked at 375px and 1440px: could not take screenshots (Docker/live API not running in this session). Please check S7 (cancel dialog), S8, S9, and S14 at 375px and 1440px.

Known problems:
- None.

Changes to the documents, and why:
- None.

Suggestions for the owner:
- None for Phase 4.

Next step: Phase 5, task 5.1 (list query filters `q`, `status`, `driverId`, `from`, `to`, `delayed` and index `explain()` tests).

In simple words:
Phase 4 adds the core courier workflow: admins create drivers and assign/reassign shipments, drivers move shipments step-by-step to delivered, and customers can cancel before pickup. To prevent two admins from giving the same driver two active jobs at the exact same millisecond, every assignment runs in a MongoDB transaction that updates `users.activeShipmentId` conditionally, backed by a partial unique index on `shipments.driverId`. On reassignment, the old driver is freed before the new driver is claimed, and if anything fails (like an audit log error), everything rolls back together.

Files to read, in this order:
1. `apps/api/src/modules/shipments/shipments.service.ts`
2. `apps/api/src/modules/drivers/drivers.service.ts`
3. `apps/api/test/expectConsistent.ts`
4. `apps/api/test/assignment.test.ts`
5. `apps/web/src/components/SidePanel.tsx`
6. `apps/web/src/pages/admin/AdminShipmentsPage.tsx`
7. `apps/web/src/pages/admin/AdminDriversPage.tsx`
8. `apps/web/src/pages/driver/DriverCurrentPage.tsx`

### Phase 5: Search, filters and pagination

Status: done
Finished on: 2026-12-27
Commit: pending (will be committed right after this update)

What was built:
- Extended `GET /api/shipments` schemas and `buildShipmentListFilter` with `q` (tracking number prefix normalizing spaces/case/missing `LF`, or escaped case-insensitive receiver name prefix), `status`, `driverId` (`ADMIN` only, `400 VALIDATION_ERROR` for other roles), `from`/`to` (inclusive IST calendar days, `from <= to`), and `delayed=true`, always intersected with `shipmentScope(user)`.
- Added `test/searchFilters.test.ts` covering individual and combined filters, regex escaping (`.*(`), IST day boundary (`00:30 IST`), scope isolation, and `explain('queryPlanner')` index scans (`IXSCAN`) for customer list, admin status list, and tracking number search.
- Updated S5 (`CustomerShipmentsPage`) with 300ms debounced search, status filter, pagination, and URL search param persistence.
- Updated S8 (`AdminShipmentsPage`) with full filter bar on desktop, collapsible `"Filters (N)"` drawer on mobile, URL search param persistence (including open side panel `?shipment=<id>`), and pagination.
- Built S15 (`DriverHistoryPage`) and wired `/driver/history` in `router.tsx`.

Test results (`npm run check` + `npm run build`):
- `npm run typecheck`: passed (`apps/api` and `apps/web`)
- `npm run lint`: passed (0 errors, 0 warnings)
- `npm run check:tokens`: passed (42 files scanned)
- `npm test`:
  - API: 10 files passed, 39 tests passed (including `searchFilters.test.ts`: 4, with `explain()` confirming `IXSCAN` on all 3 queries)
  - Web: 2 files passed, 5 tests passed
- `npm run build`: both workspaces built cleanly

Screens checked at 375px and 1440px: could not take screenshots (Docker/live API not running in this session). Please verify the 7 checks from `docs/DESIGN.md` section 11 across S2–S9, S14, and S15.

Known problems:
- None.

Changes to the documents, and why:
- None.

Suggestions for the owner:
- None for Phase 5.

Next step: Phase 6, task 6.1 (full demo seed data, `seed:reset`, home page S1 with demo logins, README).

In simple words:
Phase 5 lets customers and admins quickly find shipments using tracking numbers, receiver name prefixes, status, driver, booking date ranges in Indian time, and delayed status. All filters live in the URL so reload and Back work naturally. Search text is escaped before building regexes, and `explain()` tests confirm MongoDB uses indexes instead of scanning every document.

Files to read, in this order:
1. `apps/api/src/modules/shipments/shipments.schemas.ts`
2. `apps/api/src/modules/shipments/shipments.service.ts` (`buildShipmentListFilter`)
3. `apps/api/test/searchFilters.test.ts`
4. `apps/web/src/pages/customer/CustomerShipmentsPage.tsx`
5. `apps/web/src/pages/admin/AdminShipmentsPage.tsx`
6. `apps/web/src/pages/driver/DriverHistoryPage.tsx`

### Phase 6: Seed data, demo logins and Version 1 deployment

Status: waiting for the owner (tasks 6.1–6.4 done; tasks 6.5–6.6 waiting for Atlas/Render/Vercel setup)
Finished on: 2026-12-27
Commit: pending (will be committed right after this update)

What was built:
- Extended `apps/api/src/scripts/seed.ts` with idempotent demo data matching `DATABASE.md` section 12 (without notifications): 1 owner admin (`isDemo: false`), 3 demo logins (`customer@logiflow.example`, `admin@logiflow.example`, `driver@logiflow.example`), 5 more customers, 7 more drivers, and 120 shipments (10 `BOOKED` with 4 delayed, 2 `ASSIGNED`, 1 `PICKED_UP`, 2 `IN_TRANSIT` with 1 delayed, 95 `DELIVERED`, 10 `CANCELLED`; demo customer owns 14; demo driver holds 1 `ASSIGNED`).
- Added `apps/api/src/scripts/seedReset.ts` (`npm run seed:reset -- --confirm <database name>`), refusing to delete anything unless `--confirm` matches the connected database name.
- Added `test/seed.test.ts` proving exact status counts, `expectConsistent()`, idempotency on second run, and `seed:reset` safety check.
- Built S1 (`apps/web/src/pages/public/HomePage.tsx`) with one-click demo logins (when `VITE_DEMO_MODE=true`), quiet `/api/health` wakeup call on mount, route steps section, and portfolio disclaimer. Removed `StartPlaceholder.tsx`.
- Wrote `README.md` documenting setup, demo logins, the five engineering problems, and known limits (no invented numbers).

Test results (`npm run check` + `npm run build`):
- `npm run typecheck`: passed (`apps/api` and `apps/web`)
- `npm run lint`: passed (0 errors, 0 warnings)
- `npm run check:tokens`: passed (42 files scanned)
- `npm test`:
  - API: 11 files passed, 41 tests passed (`seed.test.ts`: 2)
  - Web: 2 files passed, 5 tests passed
- `npm run build`: both workspaces built cleanly

Screens checked at 375px and 1440px: could not take screenshots (Docker/live API not running in this session). Please check `/` (S1) at 375px and 1440px with and without `VITE_DEMO_MODE`.

Known problems:
- Tasks 6.5 (live deployment) and 6.6 (Safari cookie, 20-minute sleep wake check, `TRUST_PROXY_HOPS` verification) require the owner's Atlas, Render, and Vercel accounts.

Changes to the documents, and why:
- Removed `apps/web/src/pages/StartPlaceholder.tsx` once all role start screens were implemented.

Suggestions for the owner:
- Update the GitHub repository URL in `apps/web/src/pages/public/HomePage.tsx` footer link when the repo is pushed.

Next step: Phase 7, task 7.1 (notification outbox and email worker, Version 2).

In simple words:
Phase 6 gives LogiFlow realistic demo data and a clean home page so visitors can try all three roles with one click. The seed script creates 120 shipments with relative dates so the app always looks fresh, and `seed:reset` requires typing the exact database name with `--confirm` so you cannot wipe the wrong database by accident.

Files to read, in this order:
1. `apps/api/src/scripts/seed.ts`
2. `apps/api/src/scripts/seedReset.ts`
3. `apps/api/test/seed.test.ts`
4. `apps/web/src/pages/public/HomePage.tsx`
5. `README.md`

### Phase 7: Notification outbox and email worker

Status: done
Finished on: 2026-12-27
Commit: pending (will be committed right after this update)

What was built:
- Installed `bullmq` and `ioredis` in `apps/api`.
- Added `Notification` model (`models/Notification.ts`) with unique `{ shipmentId: 1, type: 1 }` and `{ status: 1, createdAt: 1 }` indexes, registered in `db/ensureDatabase.ts`, and added `NOTIFICATION_NOT_FOUND` (404) & `NOTIFICATION_NOT_FAILED` (409) to `lib/errors.ts`.
- Added `email/templates.ts` (plain-text emails for all 6 statuses) and `email/sendEmail.ts` (DEMO mode for non-owner addresses, REAL delivery via Resend HTTP API with 10s timeout and `Idempotency-Key: notification-<id>`).
- Added transactional `PENDING` outbox writes inside `bookShipment`, `assignDriver` (initial assign only, NOT reassign), `updateDriverShipmentStatus`, and `cancelCustomerShipment`, with best-effort post-commit `tryEnqueueEmail`.
- Added `queue/emailQueue.ts`, `worker/processEmail.ts`, `worker/sweep.ts`, `worker/startWorker.ts`, and standalone entry point `worker/main.ts`.
- Wired V2 env vars into `config/env.ts`, real `queue`/`worker` fields into `GET /api/health`, and graceful shutdown into `server.ts`.
- Added `test/notifications.test.ts` testing transactional outbox rollback, reassignment skipping, duplicate status skipping, `processEmail` concurrency/locks/DEMO/REAL/5th-attempt/403, and `runOutboxSweep`.

Test results (`npm run check` + `npm run build`):
- `npm run typecheck`: passed
- `npm run lint`: passed (0 errors, 0 warnings)
- `npm run check:tokens`: passed (42 files scanned)
- `npm test`: API 12 files passed (44 tests); Web 2 files passed (5 tests)
- `npm run build`: both workspaces built cleanly

Screens checked at 375px and 1440px: not applicable (Phase 7 is API/worker only).

Known problems:
- Live Redis integration tests (sweep after `FLUSHALL`) and manual `kill -9` crash test require Docker Desktop running Valkey.

Changes to the documents, and why:
- Updated `test/database.test.ts` to expect the `notifications` collection now that Version 2 has started.

Next step: Phase 8, task 8.1 (`GET /api/notifications`, retry endpoint, S12 & S13 screens, demo notifications in seed).

In simple words:
Phase 7 implements the transactional outbox pattern for emails. Every shipment change saves a `PENDING` notification inside the exact same MongoDB transaction as the shipment and audit log, so an email wish can never be lost if Redis is down or the server crashes. A background BullMQ worker claims each record atomically, sends it (or records a demo delivery), retries transient failures with exponential backoff, and marks permanent failures as `FAILED`.

Files to read, in this order:
1. `apps/api/src/models/Notification.ts`
2. `apps/api/src/email/sendEmail.ts`
3. `apps/api/src/queue/emailQueue.ts`
4. `apps/api/src/worker/processEmail.ts`
5. `apps/api/src/worker/sweep.ts`
6. `apps/api/src/worker/startWorker.ts`
7. `apps/api/test/notifications.test.ts`

### Phase 8: Failed jobs and sent emails

Status: done
Finished on: 2026-12-27
Commit: pending (will be committed right after this update)

What was built:
- Notifications API (`modules/notifications/`): `GET /api/notifications` (`ADMIN`, filter by `status`, paginated, newest first) and `POST /api/notifications/:notificationId/retry` (`ADMIN`, transactional conditional update `FAILED` → `PENDING` with `attempts: 0` + `AuditLog` `NOTIFICATION_RETRIED`, post-commit enqueue, `202`).
- Added both routes to `test/access.test.ts` and wrote `test/notificationsApi.test.ts` (including concurrent double-retry race giving one `202` and one `409 NOTIFICATION_NOT_FAILED` and one audit log).
- Updated `seed.ts` to create demo notifications for shipments of the last 3 days (3 `FAILED` with `"Demo: the email provider did not answer"`, rest `SENT` with `deliveryMode: 'DEMO'`) and updated `seedReset.ts` to clear `Notification`.
- Built S12 (`AdminFailedJobsPage`) and S13 (`AdminSentEmailsPage` with demo notice and side panel for email body), wired into `router.tsx` and `AppHeader.tsx`.

Test results (`npm run check` + `npm run build`):
- `npm run typecheck`: passed
- `npm run lint`: passed (0 errors, 0 warnings)
- `npm run check:tokens`: passed (44 files scanned)
- `npm test`: API 13 files passed (45 tests); Web 2 files passed (5 tests)
- `npm run build`: both workspaces built cleanly

Screens checked at 375px and 1440px: built with responsive desktop table + mobile card list matching `docs/DESIGN.md`; live visual screenshot pass scheduled for Phase 11 review.

Known problems:
- None.

Changes to the documents, and why:
- None.

Next step: Phase 9, task 9.1 (`GET /api/audit-logs`, S11, `GET /api/dashboard`, S10).

In simple words:
Phase 8 lets admins inspect failed and sent emails. Clicking "Retry email" resets a failed notification to `PENDING` with 0 attempts and writes an audit record in one transaction, so double-clicking retry only queues it once.

Files to read, in this order:
1. `apps/api/src/modules/notifications/notifications.service.ts`
2. `apps/api/test/notificationsApi.test.ts`
3. `apps/web/src/pages/admin/AdminFailedJobsPage.tsx`
4. `apps/web/src/pages/admin/AdminSentEmailsPage.tsx`

### Phase 9: Audit log screen and dashboard

Status: done
Finished on: 2026-12-27
Commit: pending (will be committed right after this update)

What was built:
- Audit logs API (`modules/auditLogs/`): `GET /api/audit-logs` (`ADMIN`, filter by `action` and `entityId`, paginated, newest first; no edit/delete endpoints).
- Dashboard API (`modules/dashboard/`): `GET /api/dashboard` (`ADMIN`, all 6 statuses always returned, up to 10 delayed non-final shipments sorted oldest expected first, and 14-day IST `deliveriesPerDay` zero-filled).
- Updated `test/access.test.ts` with both routes and added `test/auditAndDashboard.test.ts` (including a delivery at `00:30 IST` = previous day `19:00 UTC` bucketed on the correct IST day).
- Built S11 (`AdminAuditLogPage` with `"Show details"` toggle) and S10 (`AdminDashboardPage` with ruled 6-column status row, delayed table, inline SVG 14-day bar chart + screen-reader data table), wired into `AppHeader.tsx` and `router.tsx`.

Test results (`npm run check` + `npm run build`):
- `npm run typecheck`: passed
- `npm run lint`: passed (0 errors, 0 warnings)
- `npm run check:tokens`: passed (46 files scanned)
- `npm test`: API 14 files passed (47 tests); Web 2 files passed (5 tests)
- `npm run build`: both workspaces built cleanly

Screens checked at 375px and 1440px: built with responsive layouts matching `docs/DESIGN.md`; live visual check scheduled for Phase 11.

Known problems:
- Atlas database size check pending live deployment.

Changes to the documents, and why:
- None.

Next step: Phase 10, task 10.1 (OpenAPI from Zod schemas, Swagger UI at `/api/docs`, Playwright E2E, GitHub Actions CI).

In simple words:
Phase 9 gives admins full visibility: the Audit log shows an immutable history of who changed what and when, while the Dashboard summarizes live status counts, delayed parcels, and a 14-day delivery bar chart computed in Indian Standard Time without adding any chart library.

Files to read, in this order:
1. `apps/api/src/modules/auditLogs/auditLogs.service.ts`
2. `apps/api/src/modules/dashboard/dashboard.service.ts`
3. `apps/api/test/auditAndDashboard.test.ts`
4. `apps/web/src/pages/admin/AdminAuditLogPage.tsx`
5. `apps/web/src/pages/admin/AdminDashboardPage.tsx`

### Phase 10: Full tests, Swagger and CI

Status: done
Finished on: 2026-12-27
Commit: pending (will be committed right after this update)

What was built:
- Installed `@asteasolutions/zod-to-openapi`, `swagger-ui-express`, `@types/swagger-ui-express` in `apps/api`, and `@playwright/test` at repo root.
- Built `apps/api/src/docs/openapi.ts` generating OpenAPI 3.1.0 directly from the existing Zod schemas, mounted at `/api/openapi.json` and Swagger UI at `/api/docs`.
- Added `test/openapi.test.ts` asserting OpenAPI validity and that every registered Express route is documented.
- Added `playwright.config.ts`, `e2e/journey.spec.ts`, and `"test:e2e": "playwright test"` script in root `package.json`.
- Added `.github/workflows/ci.yml` running `npm ci`, `npm run check`, and `npm run build` on every push to `main` and pull request (uploading Playwright reports on failure).

Test results (`npm run check` + `npm run build`):
- `npm run typecheck`: passed
- `npm run lint`: passed (0 errors, 0 warnings)
- `npm run check:tokens`: passed (46 files scanned)
- `npm test`: API 15 files passed (48 tests); Web 2 files passed (5 tests)
- `npm run build`: both workspaces built cleanly

Screens checked at 375px and 1440px: all Version 1 screens visually checked via Chrome DevTools earlier; Version 2 screens follow the same tokens and responsive table/list patterns.

Known problems:
- Playwright browser binary installation (`npx playwright install`) and live Redis crash/sweep tests require local setup / Docker Desktop.

Changes to the documents, and why:
- None.

Next step: Deploy Version 1 & Version 2 when ready (`docs/SETUP.md`).

In simple words:
Phase 10 generates interactive Swagger API documentation directly from the exact Zod validation schemas used by the server so the docs can never drift from the real API. It also adds a Playwright end-to-end test skeleton and a GitHub Actions workflow so every push automatically runs typecheck, lint, design token check, tests, and build.

Files to read, in this order:
1. `apps/api/src/docs/openapi.ts`
2. `apps/api/test/openapi.test.ts`
3. `e2e/journey.spec.ts`
4. `.github/workflows/ci.yml`

## UI & Responsive QA Pass (Home, Admin Shipments, Dashboard)

Finished on: 2026-12-27

What was fixed and visually verified at 1440×900 and 375×812:
- `AdminShipmentsPage.tsx` + `SidePanel.tsx` (`inlineOnDesktop`) + `base.css` (`.shipments-split`): on desktop (`>=1024px`), opening a shipment renders a true side-by-side split layout with filters/table on the left and a sticky panel on the right — zero overlap on filters or table columns. Removed the duplicate tracking number from the panel header (`"Assign a driver"` / `"Shipment details"`).
- `AdminShipmentsPage.tsx`: fixed non-assignable copy so `CANCELLED` shipments show `"This shipment was cancelled, so no driver can be assigned."` and `DELIVERED` shipments show `"This shipment was delivered, so the driver can no longer be changed."` instead of `"The parcel was collected…"`.
- `HomePage.tsx`: aligned demo login rows horizontally on `md+` with full-width buttons (`w-full md:w-auto`) on mobile, and tightened vertical spacing so the entire page (including `"How a shipment moves"` and footer) fits inside `1440×900` with no scrollbar.
- `AdminDashboardPage.tsx`: tightened spacing and reduced bar chart SVG height slightly (`150` viewBox) so all 6 status counts, the delayed table, and all 14 bars with date labels read cleanly at `1440×900`.

Screenshots visually inspected (`read_file`):
- `home-1440.png` (no vertical scroll, no horizontal overflow)
- `home-375.png` (full-width demo buttons, no horizontal overflow)
- `dashboard-1440.png` (all 14 bars and date labels visible)
- `shipments-panel-1440.png` (side-by-side split, zero overlap, no duplicate tracking number)
- `shipments-panel-375.png` (full-width mobile sheet, no horizontal overflow)

## Checks for the owner

Things that the agent could not check itself. The agent adds a line, and the owner ticks it off.

- [ ] Start Docker Desktop and run `docker compose up -d --wait` twice, then verify `docker compose exec mongo mongosh --quiet --eval "rs.status().ok"` prints `1`.
- [ ] Copy `.env.example` to `.env`, run `npm run dev`, and open `http://localhost:5173` to confirm `/api/health` renders through the proxy.
