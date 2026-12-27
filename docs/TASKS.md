# LogiFlow: Tasks

Build the phases in this order. One phase is one commit or more. The rules for working are in `AGENTS.md`.

- **Version 1 (the MVP):** phases 0 to 6, days 1 to 12. Days 13 and 14 are buffer.
- **Version 2:** phases 7 to 11, days 15 to 26. Days 27 and 28 are buffer.

A phase is done when every acceptance point is true, `npm run check` passes, and `PROGRESS.md` is updated.

| Phase | Name | Days | Stories |
|---|---|---|---|
| 0 | Repository and tooling | 1 | |
| 1 | Database foundation and auth API | 2-3 | C1, E2 |
| 2 | Design tokens, app shell and sign-in screens | 4 | C1, E2, E3 |
| 3 | Booking with idempotency | 5-6 | C2, C3, C5 |
| 4 | Driver assignment and status rules | 7-8 | A2, A3, A4, C6, D1, D2, X1 |
| 5 | Search, filters and pagination | 9-10 | A1, C4, D3 |
| 6 | Seed data, demo logins and Version 1 deployment | 11-12 | E1, X2 |
| 7 | Notification outbox and email worker | 15-17 | N1 |
| 8 | Failed jobs and sent emails | 18 | N2, N3 |
| 9 | Audit log screen and dashboard | 19-21 | L1, B1 |
| 10 | Full tests, Swagger and CI | 22-24 | Q1, Q2 |
| 11 | Final review and Version 2 deployment | 25-26 | all |

---

## Phase 0: Repository and tooling

**0.1 Workspaces and scripts.** npm workspaces with `apps/api` and `apps/web`, TypeScript in strict mode, ESLint, `.gitignore`, `.nvmrc`, `.env.example`, and the root scripts from `ARCHITECTURE.md`, section 12. Scripts for later phases are added in those phases.
- *Accept:* `npm ci`, `npm run typecheck`, `npm run lint` and `npm run build` pass on a fresh clone. TypeScript is 6.0.

**0.2 Local services.** `docker-compose.yml` from `ARCHITECTURE.md`, problem 3.
- *Accept:* `docker compose up -d --wait` ends without an error on the first and on the second run. `mongosh --eval "rs.status().ok"` prints 1.

**0.3 API skeleton.** `config/env.ts`, logger, `requestId`, `AppError` with the code table for Version 1, `errorHandler`, `GET /api/health`, clean shutdown on `SIGTERM`.
- *Accept:* a missing variable stops the start with a message that names it. An unknown path gives `ROUTE_NOT_FOUND` in the error format.
- *Tests:* health answer, unknown route, an unexpected error gives `INTERNAL_ERROR` without details.

**0.4 Web skeleton.** Vite, React, Tailwind 4, React Router, TanStack Query, and the `/api` proxy for development.
- *Accept:* a start page shows the answer of `/api/health` through the proxy. This page is replaced later.

**0.5 Test setup.** Vitest, Supertest and `MongoMemoryReplSet` with one member. Each test file uses its own database.
- *Accept:* `npm test` runs without Docker.
- *Tests:* one test that opens a transaction, to prove that the replica set works.

---

## Phase 1: Database foundation and auth API

**1.1 Models and setup.** The six Version 1 collections from `DATABASE.md`, with Mongoose schemas, validators and indexes, and `ensureDatabase`.
- *Accept:* running the setup twice changes nothing.
- *Tests:* every index in `DATABASE.md` exists with its options. The database refuses an `ASSIGNED` shipment without a driver, a `BOOKED` shipment with a driver, a customer with `activeShipmentId`, and two active shipments with the same driver. For these tests, write directly with the MongoDB driver so that Mongoose does not catch the mistake first.

**1.2 Transactions.** `withTransaction` from `ARCHITECTURE.md`, section 5.
- *Tests:* two writes and then an error leave nothing behind.

**1.3 Registration and login.** `POST /api/auth/register`, `POST /api/auth/login`, access token, refresh cookie.
- *Tests:* success for both; `role` in the body gives 400; email in capitals is the same account; `EMAIL_TAKEN`; wrong email and wrong password give the same answer; the answer never contains `passwordHash`; the cookie has `HttpOnly`, `SameSite=Strict` and `Path=/api/auth`.

**1.4 Sessions.** `refresh`, `logout`, `me`, `requireAuth`, `requireRole`, `Origin` check.
- *Tests:* a refresh gives a new token; the old token works again within 30 seconds; after 30 seconds it ends the whole family; an expired token is refused; logout ends the session on the server; another `Origin` gives `ORIGIN_NOT_ALLOWED`; an expired access token gives `UNAUTHENTICATED`. Control the time in the tests, do not wait.

**1.5 Protection.** `helmet`, body limit, rate limits, `Cache-Control: no-store` on every response.
- *Tests:* the 11th failed login gives `RATE_LIMITED` with `Retry-After`; successful logins are not counted; every response has `no-store`.

**1.6 Access test.** `test/access.test.ts` with the table from `API.md`, section 13. New endpoints are added in the phase that builds them.
- *Tests:* the test fails when a registered route is missing in the table. Prove it once by leaving a route out.

---

## Phase 2: Design tokens, app shell and sign-in screens

**2.1 Tokens and fonts.** `tokens.css` exactly as in `DESIGN.md`, section 2, the two font packages, and the script `check:tokens`.
- *Accept:* `bg-purple-500` and `rounded-2xl` have no effect. `check:tokens` fails on a test file with `#ff0000`, on `p-[13px]`, and passes on the project.

**2.2 Basic components.** `Button`, `Field`, `TextInput`, `Select`, `Notice`, `Skeleton`, `EmptyState`, `Dialog`, `AppHeader`, `DemoNote`.
- *Accept:* all states from `DESIGN.md`, section 7, can be used with the keyboard and have a visible focus.

**2.3 API client.** `apiFetch` with single refresh, repeat after `401`, and the waking logic from `ARCHITECTURE.md`, section 9.
- *Tests:* three requests with `401` at the same time cause one refresh; an HTML answer counts as waking; a `GET` is repeated after waking; a write is not repeated, except booking; after 2 minutes there is an error.

**2.4 Sign-in screens.** S2, S3 and S4 from `UI.md`, `AuthProvider`, `RequireRole`, start screens per role as empty pages with their title.
- *Accept:* register, reload (still signed in), sign out, sign in. A customer who opens `/admin/shipments` lands on `/shipments`.
- *Check:* screenshots at 375px and 1440px.

**2.5 Prepare deployment.** `apps/web/vercel.json` from `ARCHITECTURE.md`, section 11, and `npm run smoke`, which checks a deployed address: page loads, `/api/health` answers with JSON, `Cache-Control` is `no-store`, register an account named `smoke-<time>@logiflow.example`, refresh with the cookie, logout.
- *Accept:* the smoke script passes against the local site.
- *Optional for the owner:* deploy now with `SETUP.md`, parts C and D, to find hosting problems early. Do not wait for this.

---

## Phase 3: Booking with idempotency

**3.1 Shipment rules.** Tracking number, expected delivery, `NEXT_STATUS`, `shipmentScope`, `toShipmentDetail` and `toShipmentListItem`.
- *Tests:* same first PIN digit gives 2 days, otherwise 5; the time is 23:59:59 in India, also for a booking at 00:30 in India; `actions` for each role and status; "Dispatch" for customers and drivers; `isDelayed`.

**3.2 Booking.** `POST /api/shipments` as in `ARCHITECTURE.md`, problem 2.
- *Tests:*
  - One request creates 1 shipment, 1 tracking event, 1 audit log and 1 key.
  - Two equal requests at the same time create 1 shipment, and both answers have the same body. 20 rounds.
  - A later retry gives the original body, status 201 and `Idempotent-Replayed: true`.
  - The same key with other details gives `IDEMPOTENCY_KEY_REUSED`. The same key from another user works.
  - No key gives `IDEMPOTENCY_KEY_REQUIRED`.
  - If the audit log write fails, nothing is saved, and a retry with the same key works.
  - A tracking number that exists already leads to a new number, not to an error.

**3.3 Reading.** `GET /api/shipments` with `page` and `limit`, and `GET /api/shipments/:shipmentId`.
- *Tests:* a customer sees only their own; another customer's ID gives `SHIPMENT_NOT_FOUND`; the order is stable when two shipments have the same time; `limit=101` gives 400.

**3.4 Waybill.** Screen S7 with `Waybill`, `RouteLine`, `Barcode`, `StatusTag`, `StatusMark`, `TrackingNumber` and printing.
- *Accept:* it matches `mockup.html` in all six statuses at 375px and 1440px. The printed page has one sheet in the desktop layout. A barcode app on a phone reads the number.
- *Tests:* `code39` gives the expected bars for `LF4827193605` (compare with `mockup.html`); `TrackingNumber` shows groups and copies without spaces.

**3.5 Booking form.** Screen S6 with draft and key in `sessionStorage`.
- *Accept:* a fast double press creates one shipment. Stop the API, press the button, start the API, press again: one shipment, nothing typed is lost.

**3.6 My shipments.** Screen S5 without search and filters.
- *Accept:* loading, empty and error states were seen.

---

## Phase 4: Driver assignment and status rules

**4.1 First admin and drivers.** `npm run seed` creates the admin from `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Phase 6 adds the demo data to the same script. Then `GET /api/drivers`, `POST /api/drivers` with audit log in one transaction.
- *Tests:* the seed run twice creates one admin; free drivers first; `available=true`; a new driver can sign in; `EMAIL_TAKEN`; the password hash is in no answer and in no audit record.

**4.2 Assign and reassign.** `POST /api/shipments/:shipmentId/assign` as in `ARCHITECTURE.md`, problem 1.
- *Tests:*
  - **The same driver for two shipments at the same moment: exactly one 200 and one `DRIVER_BUSY`. 20 rounds.**
  - Two admins, one shipment, two drivers: one 200 and one `SHIPMENT_CHANGED`, and the second driver stays free. 20 rounds.
  - Reassignment frees the old driver and takes the new one. The old driver gets 404 for the shipment.
  - Reassignment after pickup gives `INVALID_STATUS_TRANSITION`.
  - If the audit log write fails, the shipment and both drivers are unchanged.

**4.3 Driver steps.** `POST /api/shipments/:shipmentId/status`, `GET /api/shipments/current`.
- *Tests:* every pair of old and new status, allowed and not allowed; the same status twice gives 200 and one event; another driver gets 404; after `DELIVERED` the driver is free, and `deliveredAt` is set; a new driver without work gets `shipment: null`.

**4.4 Cancel.** `POST /api/shipments/:shipmentId/cancel`.
- *Tests:* from `BOOKED` and `ASSIGNED`; the driver is free afterwards; from `PICKED_UP` it is refused; twice gives 200 and one event; cancel and pickup at the same moment: one wins, and the data fits together. 20 rounds.

**4.5 Consistency check.** A test helper `expectConsistent()` that runs after each test of this phase: every active shipment has a driver whose `activeShipmentId` points to it, and every driver's `activeShipmentId` points to an active shipment with this driver. The last tracking event fits the status.

**4.6 Admin screens.** S8 with the full table and panel, without search and filters, and S9.
- *Accept:* with two browser windows, assign the same driver in both: the second one shows the message from `UI.md` and a fresh driver list. The panel works with the keyboard only.

**4.7 Driver screen.** S14.
- *Accept:* at 375px the button is within reach of the thumb and covers no content. With the network off, pressing the button shows the message, and pressing it again after the network is back creates one event.

**4.8 Cancel on the waybill.** Dialog and messages from S7.

---

## Phase 5: Search, filters and pagination

**5.1 List queries.** `q`, `status`, `driverId`, `from`, `to`, `delayed` as in `DATABASE.md`, section 10.
- *Tests:* each filter alone and three together; `LF 4827`, `lf4827` and `4827` find the same; receiver name in any case; special characters such as `.*(` do no harm; days are Indian days (a booking at 00:30 in India is on that day); `driverId` from a customer gives 400; a filter never shows somebody else's shipment.
- *Accept:* `explain()` shows an index for the customer list, the admin list with a status, and the tracking number search.

**5.2 Customer list.** Search, status filter and pagination in S5, all kept in the address.

**5.3 Admin list.** All filters, pagination, the mobile list and the filter button in S8.
- *Accept:* at 1440px at least 14 rows are visible. Back and reload keep filters, page and panel.

**5.4 Driver history.** S15.

**5.5 Check of all Version 1 screens.** The seven points in `DESIGN.md`, section 11, for every screen.
- *Accept:* the result for each screen is in `PROGRESS.md`.

---

## Phase 6: Seed data, demo logins and Version 1 deployment

**6.1 Seed.** Extend `npm run seed` as in `DATABASE.md`, section 12, without notifications.
- *Tests:* the numbers per status are right; `expectConsistent()` passes; running it twice changes nothing.

**6.2 Reset.** `npm run seed:reset -- --confirm <database name>`.
- *Tests:* without the right name it deletes nothing. The coding agent may run it only on the local database.

**6.3 Home.** S1 with the three demo logins.
- *Accept:* each login opens the right start screen. Without `VITE_DEMO_MODE` there are no demo logins and no demo note.

**6.4 README.** What it is, screenshots, live link, demo logins, local start, the five problems in short with links to `ARCHITECTURE.md`, and known limits. No invented numbers.

**6.5 Deployment.** **Needs the owner:** accounts and secrets from `SETUP.md`.
- *Accept:* `npm run smoke -- <address>` passes. `TRUST_PROXY_HOPS` is checked and the result is in `PROGRESS.md`: with the right value, the log shows the visitor's own IP address.

**6.6 Checks on the live site.** **Partly by the owner.**
- *Accept:* sign in, close and open again in **Safari** on an iPhone or Mac: still signed in. After 20 minutes without use, the waking state appears and the page then loads by itself. The first journey works: book, assign, pick up, deliver.

**Version 1 is live here. Do not add Version 2 features before this point.** If only the accounts are missing, mark tasks 6.5 and 6.6 as "waiting for the owner" and continue with phase 7 on the local setup.

---

## Phase 7: Notification outbox and email worker

**7.1 Outbox.** The model `notifications`, email texts for the six statuses, and the write in every transaction from `ARCHITECTURE.md`, problem 3.
- *Tests:* booking and each step create one `PENDING` record; reassignment creates none; if the write fails, the whole change is rolled back; repeating a status creates no second record.

**7.2 Queue.** `emailQueue.ts` with the settings from `ARCHITECTURE.md`, problem 4. Jobs are added after the commit.
- *Tests:* with Redis off, booking still gives 201 within 2 seconds, and the process keeps running.

**7.3 Worker.** `sendEmail` (real and demo) and `processEmail`.
- *Tests (without Redis, by calling `processEmail`):* success; temporary error keeps `PENDING`; the 5th error gives `FAILED`; an error 403 from the provider gives `FAILED` at once; a record that is `SENT` is not sent again; two runs at the same time send once; a locked record is left alone; an old lock is taken over; demo recipients never cause a network request; the provider gets the `Idempotency-Key`.

**7.4 Sweep and start.** `sweep.ts`, `startWorker.ts`, `worker/main.ts`, `RUN_WORKER_IN_API`, shutdown, and the health fields `queue` and `worker`.
- *Tests (with a real Redis, skipped with a clear message if there is none):* a `PENDING` record without a job is sent after a sweep; the sweep run twice adds one job; after `FLUSHALL` during a backoff the email is still sent; attempts never go over the maximum.
- *Accept:* it works with the worker inside the API and as its own process, changed only by the variable.

**7.5 Crash test by hand.** Book, and stop the API process with `kill -9` before the email is sent. Start it again.
- *Accept:* the email is sent after the start. Write the steps and the result in `PROGRESS.md`.

---

## Phase 8: Failed jobs and sent emails

**8.1 API.** `GET /api/notifications` and `POST /api/notifications/:notificationId/retry` with audit log.
- *Tests:* only admins; retry sets 0 attempts and queues; two retries at the same time give one 202 and one `NOTIFICATION_NOT_FAILED`, and one audit record.

**8.2 Screen S12, failed jobs.**

**8.3 Screen S13, sent emails,** with the demo mode notice.

**8.4 Seed.** Notifications as in `DATABASE.md`, section 12.
- *Accept:* the failed demo emails are sent after "Retry email".

---

## Phase 9: Audit log screen and dashboard

**9.1 Audit log.** `GET /api/audit-logs` and screen S11.
- *Tests:* filter and pagination; there is no route that changes or deletes records; every action in `DATABASE.md`, section 5, appears after a full journey.

**9.2 Dashboard API.** `GET /api/dashboard`.
- *Tests:* all six statuses, also with 0; always 14 days; a delivery at 00:30 in India counts for that day; `delayed` leaves out final shipments.

**9.3 Dashboard screen S10.**
- *Accept:* each number is the same as the total of the list it links to.

---

## Phase 10: Full tests, Swagger and CI

**10.1 OpenAPI.** Built from the Zod schemas, with Swagger UI at `/api/docs`.
- *Tests:* the document is valid, and every registered route is in it.

**10.2 One full journey in Playwright.** With the local API, web app, database and Redis: a customer registers and books with a double press; an admin assigns a driver; the driver confirms three steps at 375px; the customer sees "Delivered"; the admin sees the emails and the audit records.
- *Accept:* it passes three times in a row without fixed waiting times.

**10.3 CI.** GitHub Actions on every push and pull request: install, `npm run check`, build, Docker services, API tests with Redis, Playwright. The report is saved when it fails.
- *Accept:* the run is green on GitHub. This may need the owner to create the repository.

**10.4 Gaps.** Go through the acceptance points of all stories in `PRD.md` and add a test for each one that has none and can be tested. List the ones that are checked by hand.

---

## Phase 11: Final review and Version 2 deployment

**11.1 Design review.** All screens with the design review prompt from `PROMPTS.md`. Fix what it finds.

**11.2 Code review.** The whole project with the code review prompt. Fix what it finds.

**11.3 README.** Update for Version 2, with new screenshots from the real site.

**11.4 Deployment.** **Needs the owner:** the Redis and email variables from `SETUP.md`, part E.
- *Accept:* the smoke script passes. A shipment of an account with the address `REAL_EMAIL_TO` causes a real email. A demo account causes only a record in "Sent emails". After a restart of Key Value on Render, a new email is still sent.

**11.5 Last check.** `PROGRESS.md` has for each story: done, how it was tested, and known limits.
