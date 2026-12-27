# LogiFlow: Architecture

How LogiFlow is built and why. Fields and indexes are in `DATABASE.md`, endpoints are in `API.md`.

## 1. Overview

```
Browser
  |  https://<project>.vercel.app
  v
Vercel (static React app)
  |  /api/*  is rewritten to the API. The browser sees one address
  v
Render free web service: one Node.js process
  +-- Express API
  +-- Email worker (Version 2, a separate module started in the same process)
        |                                 |
        v                                 v
MongoDB Atlas free cluster          Render Key Value (Valkey, speaks Redis)
the source of truth for             a queue that may lose everything
all data and all jobs               at any time
                                          |
                                          v
                                    Resend HTTP API (only to the owner's address)
```

The main idea: **MongoDB holds the truth, and everything else can be lost.** The API process keeps nothing important in memory. If Redis is empty, the worker fills it again from MongoDB.

### Versions

These were the current versions on 26 December 2026. Use the newest release of the same major version.

| Package | Version | Note |
|---|---|---|
| Node.js | 24 | React Router 8 needs 22.22 or newer. Set `"engines": { "node": "24.x" }` |
| TypeScript | **6.0** | Not 7. `typescript-eslint` 8.77 accepts only versions below 6.1. Pin `~6.0.3` |
| Express | 5 | Errors in `async` handlers reach the error handler without a wrapper. `req.query` is read-only, so put validated values in `res.locals` |
| Mongoose | 9 | |
| Zod | 4 | `@asteasolutions/zod-to-openapi` 9 needs Zod 4 |
| BullMQ | 6 | `ioredis` is now a peer dependency, so install it directly |
| React, Vite, React Router | 19, 8, 8 | Import from `react-router`, not from `react-router-dom` |
| Tailwind CSS, TanStack Query | 4, 5 | Tailwind 4 is configured in CSS with `@theme` |
| Vitest, Playwright | 5, 1 | |

### Libraries allowed

Anything not in this list needs approval.

- **API:** `express`, `mongoose`, `zod`, `jsonwebtoken`, `bcryptjs`, `cookie-parser`, `helmet`, `express-rate-limit`, `pino`. Version 2: `bullmq`, `ioredis`, `@asteasolutions/zod-to-openapi`, `swagger-ui-express`.
- **Web:** `react`, `react-dom`, `react-router`, `@tanstack/react-query`, `@fontsource/barlow`, `@fontsource/barlow-condensed`.
- **Development:** `typescript`, `tsx`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `vitest`, `supertest`, `mongodb-memory-server`, `@playwright/test`, and the `@types/*` packages these need.

Emails are sent with the built-in `fetch`, so the `resend` package is not needed. Forms use React state and native inputs, so no form library is needed.

## 2. Folder structure

One repository with npm workspaces.

```
logiflow/
  AGENTS.md
  PROGRESS.md
  README.md
  docs/                         the planning documents and mockup.html
  package.json                  workspaces and root scripts
  .env.example
  .nvmrc                        24
  docker-compose.yml            MongoDB (replica set) and Valkey
  .github/workflows/ci.yml      Version 2
  apps/
    api/
      src/
        server.ts               starts everything, handles shutdown
        app.ts                  builds the Express app, used by the tests
        config/env.ts           reads and checks environment variables with Zod
        db/connect.ts
        db/ensureDatabase.ts    creates collections, validators and indexes
        db/withTransaction.ts
        models/                 one file per collection
        middleware/             requestId, requireAuth, requireRole, validate, rateLimits, errorHandler
        lib/                    errors, logger, dates, trackingNumber
        modules/
          health/  auth/  shipments/  drivers/
          notifications/  auditLogs/  dashboard/        Version 2
        queue/emailQueue.ts                             Version 2
        worker/startWorker.ts   starts the BullMQ worker and the sweep
        worker/processEmail.ts  handles one job
        worker/sweep.ts         queues unfinished records again
        worker/main.ts          entry point to run the worker alone
        email/sendEmail.ts      real or demo delivery
        email/templates.ts
        docs/openapi.ts                                 Version 2
        scripts/seed.ts
        scripts/smoke.ts
      test/
    web/
      vercel.json
      src/
        main.tsx  router.tsx
        styles/tokens.css  styles/base.css
        api/client.ts           apiFetch: tokens, refresh, waking state
        api/types.ts            response types, written by hand
        auth/                   AuthProvider, RequireRole
        components/             DESIGN.md, section 7
        pages/                  one folder per role
        lib/                    code39, format
  e2e/                          Playwright, Version 2
```

Inside each API module there are three files:

| File | Job | Must not |
|---|---|---|
| `*.routes.ts` | Path, role, validation, then call the service and send the response | Touch the database |
| `*.schemas.ts` | Zod schemas for params, query and body | |
| `*.service.ts` | Business rules, queries and transactions | Know about `req` and `res` |

There is no repository layer and no dependency injection. Services use Mongoose models directly.

## 3. Hosting limits and what they mean for the design

Checked on 26 December 2026 in the documentation of each service. "To verify" means that it could not be confirmed there.

| Service | Limit | What we do |
|---|---|---|
| **Vercel Hobby** | Personal, non-commercial use only. 100 GB data transfer, 10 GB origin transfer and 1 million requests a month. A project over the limit is paused ([Hobby plan](https://vercel.com/docs/plans/hobby)) | A portfolio project fits. No ads and no payments |
| | A rewritten request may take up to 120 seconds ([limits](https://vercel.com/docs/limits)) | Enough for a wake-up of about a minute |
| | Projects created since 6 April 2026 **cache rewritten responses** if the API sends caching headers ([rewrites](https://vercel.com/docs/routing/rewrites)) | Two protections: the API sends `Cache-Control: no-store` on every response, and `vercel.json` sets `x-vercel-enable-rewrite-caching: 0`. Without them, one user could get another user's data from the cache |
| **Render web service** | 512 MB RAM and 0.1 CPU. Sleeps after 15 minutes without inbound traffic, takes about a minute to wake, may restart at any time ([free](https://render.com/docs/free)) | Section 9. Nothing important in memory. bcrypt cost 10 |
| | 750 hours a month per workspace. **5 GB outbound traffic** and 500 build minutes a month ([pricing](https://render.com/pricing)) | One service always awake needs at most 744 hours, so do not run a second free service in this workspace. Pages are small, lists are paginated |
| | Without a payment method, services are suspended at the limit and nothing is charged | Do not add a card |
| | SMTP ports 25, 465 and 587 are blocked. No shell and no one-off jobs | Email over HTTP. Seed scripts run from your computer against Atlas |
| | Card: Render's own pages say that none is needed for free services, but its staff have written that a card is sometimes requested to check a new account | **To verify** when you sign up. See `SETUP.md` |
| **Render Key Value** | 25 MB, 50 connections, in memory only, data is lost on every restart, one free instance per workspace ([hosting page](https://render.com/hosting/redis)) | MongoDB is the source of truth. BullMQ prefix `logiflow`. Finished jobs are removed from Redis at once. We use about 3 connections |
| | The eviction policy can be chosen | `noeviction`, which BullMQ needs ([BullMQ](https://docs.bullmq.io/guide/going-to-production)) |
| **MongoDB Atlas Free** | 512 MB including indexes, 500 connections, 100 operations per second, 10 GB in and out per 7 days ([limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/)) | Pool size 10. Polling every 30 seconds, never faster than 15 |
| | Always a replica set with 3 nodes | Transactions work |
| | Paused after 30 days without a connection | Open the site regularly. `SETUP.md` explains how to resume |
| **Resend Free** | 100 emails a day, 3,000 a month ([limits](https://resend.com/docs/knowledge-base/account-quotas-and-limits)) | Enough |
| | Without your own domain it delivers **only to your own address** ([403 error](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)) | Real email only to `REAL_EMAIL_TO`. All others are demo emails, shown in the app |
| | Card for sign-up | **To verify.** None is expected |
| **GitHub Actions** | Free for public repositories on standard runners ([billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)) | Make the repository public |

**Region:** put the API and the database in the same region. A transaction makes 5 to 8 round trips, so distance costs more here than the distance to the user. Use Singapore for both. Check in both dashboards that the free plan offers it. If not, choose any region that both offer.

## 4. Request flow

Example: a driver presses "Confirm: picked up".

1. The browser sends `POST /api/shipments/:shipmentId/status` to its own address with `Authorization: Bearer <access token>`.
2. Vercel forwards the request to Render.
3. `requestId` gives the request an ID. It is in the logs, in the `X-Request-Id` header and in every error.
4. `requireAuth` checks the token and sets `res.locals.user = { id, role, name }`.
5. `requireRole('DRIVER')` refuses everyone else with `403`.
6. `validate` checks params, query and body with Zod. Unknown fields are rejected.
7. The service finds the shipment **within the user's scope** (problem 5) and changes it in one transaction (problem 3).
8. Version 2: after the commit, the service tries to queue the email job. If this fails, the request still succeeds.
9. The response is the full shipment, built by one function, `toShipmentDetail(shipment, trackingEvents, user)`. This function also decides what each role may see.

Every write endpoint for shipments returns the same shape, `ShipmentDetail`, so the screen can replace its data without a second request.

**Showing rules without copying them.** Each shipment in a response has `actions: { canAssign, canCancel, nextStatus }`, calculated by the server for this user. The interface shows buttons from these values and contains no status rules of its own.

## 5. The five engineering problems

### The two tools that all of them use

**A transaction** makes several writes succeed or fail together. All five problems use this one function:

```ts
export async function withTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => work(session), {
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
    });
  } finally {
    await session.endSession();
  }
}
```

Rules for the `work` function:

- Pass `{ session }` to **every** database call in it. A call without it runs outside the transaction and is not rolled back.
- Await each call before the next. `Promise.all` in one transaction is not supported by MongoDB.
- No email, no queue and no HTTP call in it. The driver may run the function **more than once**, and those effects cannot be rolled back.
- To stop, throw an `AppError`. The driver rolls back and does not run the function again.

**A conditional update** checks and changes in one step: "set the driver to busy, *if* the driver is free". Reading first and writing afterwards leaves a gap in which another request can act.

### Problem 1: Two admins assign the same driver at the same moment

**Rule:** a driver holds at most one active shipment. Active means `ASSIGNED`, `PICKED_UP` or `IN_TRANSIT`.

**Mechanism:** the driver's user document has the field `activeShipmentId`. `null` means free. It works like a lock.

```ts
await withTransaction(async (session) => {
  const shipment = await Shipment.findById(shipmentId).session(session);
  if (!shipment) throw new AppError('SHIPMENT_NOT_FOUND');
  if (!['BOOKED', 'ASSIGNED'].includes(shipment.status)) throw new AppError('INVALID_STATUS_TRANSITION');

  const currentDriverId = shipment.driverId?.toString() ?? null;
  if (currentDriverId !== expectedDriverId) throw new AppError('SHIPMENT_CHANGED');

  // 1. Free the old driver first. The unique index on activeShipmentId needs this order.
  if (currentDriverId) {
    await User.updateOne(
      { _id: currentDriverId, activeShipmentId: shipment._id },
      { $set: { activeShipmentId: null } },
      { session },
    );
  }

  // 2. Take the new driver, but only if the driver is free.
  const driver = await User.findOneAndUpdate(
    { _id: driverId, role: 'DRIVER', activeShipmentId: null },
    { $set: { activeShipmentId: shipment._id } },
    { session, returnDocument: 'after' },
  );
  if (!driver) throw await driverBusyOrNotFound(driverId, session);

  // 3. Change the shipment, but only if it is still as we read it.
  const updated = await Shipment.findOneAndUpdate(
    { _id: shipment._id, status: shipment.status, driverId: shipment.driverId },
    { $set: { driverId: driver._id, status: 'ASSIGNED' } },
    { session, returnDocument: 'after' },
  );
  if (!updated) throw new AppError('SHIPMENT_CHANGED');

  // 4. Tracking event and audit log, and in Version 2 the notification.
});
```

`findById` is allowed here because only admins reach this code and they may see everything (problem 5).

**What happens when admins A and B choose driver D for two different shipments:**

| Step | Admin A | Admin B |
|---|---|---|
| 1 | Starts a transaction, sees D is free | Starts a transaction, sees D is free |
| 2 | Writes `activeShipmentId` on D | Tries to write to D as well |
| 3 | | MongoDB refuses: write conflict with A |
| 4 | Commits. Answer `200` | The driver library runs B's function again from the start |
| 5 | | D is now busy, so the conditional update finds nothing |
| 6 | | Rolls back. Answer `409 DRIVER_BUSY` |

**Two admins and the same shipment.** The client sends `expectedDriverId`, the driver it saw on the screen (`null` for none). If somebody changed the shipment in between, the values differ and the answer is `409 SHIPMENT_CHANGED`. So the second admin never overwrites the first one without knowing.

**Second line of defence in the database.** Even with a bug in the code, these indexes make a double assignment impossible:

- `shipments`: unique index on `driverId`, only for the three active statuses.
- `users`: unique index on `activeShipmentId`, only where it is set.

A duplicate key error (`E11000`) from the first index also becomes `409 DRIVER_BUSY`. From the second one it becomes `409 SHIPMENT_CHANGED`.

**When a driver becomes free:** on `DELIVERED`, on `CANCELLED` and on reassignment, always in the same transaction as the shipment change, with the condition `activeShipmentId: shipment._id`. This condition makes sure that we never free a driver who already holds another shipment.

**If it fails:**

| Failure | Result |
|---|---|
| The server crashes before the commit | MongoDB drops the unfinished transaction. Nothing has changed |
| The server crashes after the commit, before the answer | The assignment is saved. The admin sees a connection error, the list loads again and shows it. If the same request is sent again it gets `409 SHIPMENT_CHANGED` with the current driver, not a second event |
| MongoDB cannot be reached | `503 SERVICE_UNAVAILABLE`, nothing has changed |

**Proof:** a test sends both requests with `Promise.all`, 20 rounds. In every round exactly one gets `200`, one gets `409`, and the database has one active shipment for the driver.

### Problem 2: The same booking request arrives twice

**Mechanism:** the browser creates a random UUID when the form opens and sends it in the header `Idempotency-Key`. The collection `idempotencyKeys` has a unique index on `userId` and `key`. The key record is **the first write in the booking transaction**.

```ts
for (let attempt = 1; attempt <= 3; attempt++) {
  const booking = buildBooking(input, user);   // new IDs, a new tracking number, and the response
  try {
    await withTransaction(async (session) => {
      await IdempotencyKey.create([{ userId: user.id, key, requestHash,
        responseStatus: 201, responseBody: booking.response }], { session });
      await Shipment.create([booking.shipment], { session });
      await TrackingEvent.create([booking.trackingEvent], { session });
      await AuditLog.create([booking.auditLog], { session });
      // Version 2: await Notification.create([booking.notification], { session });
    });
    return { status: 201, body: booking.response, replayed: false };
  } catch (error) {
    if (isDuplicateKey(error, 'trackingNumber')) continue;          // very rare: try another number
    if (!isDuplicateKey(error, 'key')) throw error;
    const saved = await IdempotencyKey.findOne({ userId: user.id, key });
    if (!saved) continue;                                           // it expired just now
    if (saved.requestHash !== requestHash) throw new AppError('IDEMPOTENCY_KEY_REUSED');
    return { status: saved.responseStatus, body: saved.responseBody, replayed: true };
  }
}
throw new AppError('INTERNAL_ERROR');
```

`buildBooking` sets `createdAt` and `updatedAt` itself, and `Shipment.create` runs with `timestamps: false`. Otherwise Mongoose writes a slightly later `updatedAt` than the one in the saved answer.

- **Second request after the first one is finished:** the key insert fails with `E11000`, the transaction rolls back, and the saved response is returned with the header `Idempotent-Replayed: true`.
- **Both at the same moment:** the second insert conflicts with the first, which is not committed yet. MongoDB reports a write conflict, the function runs again, and it then finds the committed key. The result is the same as above.
- **Same key, different details:** `requestHash` is a SHA-256 of the validated body. A different hash gives `422 IDEMPOTENCY_KEY_REUSED`. It would be wrong to return an old booking for new details.
- **Another user with the same key:** no effect, because the index includes `userId`.

**In the browser:** the key is saved in `sessionStorage` with the draft of the form. It stays the same for every retry, also after a reload. When the user changes a field after a failed attempt, a new key is made. After success both are deleted.

**If it fails:**

| Failure | Result |
|---|---|
| Crash before the commit | No key and no shipment. A retry books normally |
| Crash after the commit, before the answer | Both are saved. The retry gets the original answer |
| Validation fails | No key is saved. The user corrects the form and sends it again |
| The retry comes after more than 24 hours | The key has been deleted, so a second shipment is created. Accepted, because the browser retries within minutes |

**Proof:** a test sends the same request twice at the same time and once more afterwards. There is one shipment, and three answers with the same body.

### Problem 3: Partial updates

**Rule:** shipment status, driver availability, tracking event and audit log change together or not at all. In Version 2 the notification belongs to this group.

| Action | Written in one transaction |
|---|---|
| Book | `idempotencyKeys`, `shipments`, `trackingEvents`, `auditLogs`, `notifications` (V2) |
| Assign | `shipments`, `users` (new driver), `trackingEvents`, `auditLogs`, `notifications` (V2) |
| Reassign | `shipments`, `users` (old and new driver), `trackingEvents`, `auditLogs` |
| Pick up, in transit | `shipments`, `trackingEvents`, `auditLogs`, `notifications` (V2) |
| Deliver, cancel | `shipments`, `users` (driver becomes free), `trackingEvents`, `auditLogs`, `notifications` (V2) |
| Create a driver | `users`, `auditLogs` |
| Retry an email (V2) | `notifications`, `auditLogs` |

**Status rules** are one small table in `modules/shipments/shipmentStatus.ts`:

```ts
export const NEXT_STATUS = {
  BOOKED: 'ASSIGNED', ASSIGNED: 'PICKED_UP', PICKED_UP: 'IN_TRANSIT',
  IN_TRANSIT: 'DELIVERED', DELIVERED: null, CANCELLED: null,
} as const;
export const CANCELLABLE = ['BOOKED', 'ASSIGNED'] as const;
```

The change itself is a conditional update on the old status:

```ts
const updated = await Shipment.findOneAndUpdate(
  { _id: shipmentId, driverId: user.id, status: from },   // from is the status before `to`
  { $set: { status: to, ...(to === 'DELIVERED' && { deliveredAt: now }) } },
  { session, returnDocument: 'after' },
);
```

If the customer cancels while the driver confirms the pickup, one of the two wins. The other finds that the status is no longer `ASSIGNED` and gets `409 INVALID_STATUS_TRANSITION` with the current status.

**Repeated requests.** If a driver sends a status that the shipment already has, the answer is `200` with the current shipment, and nothing is written. The same is true for cancelling a cancelled shipment. A phone that lost the first answer can simply try again. This is safe because no status can be reached twice.

**Transactions need a replica set.** A single MongoDB server without one refuses them with "Transaction numbers are only allowed on a replica set member or mongos". Atlas is always a replica set. Locally, Docker runs a replica set with one member:

```yaml
services:
  mongo:
    image: mongo:8.0
    command: ["mongod", "--replSet", "rs0", "--bind_ip_all"]
    ports: ["27017:27017"]
    volumes: ["mongo-data:/data/db"]
    healthcheck:
      # The first run creates the replica set. Healthy means: this member accepts writes.
      test:
        - CMD
        - mongosh
        - --quiet
        - --eval
        - "try { rs.status() } catch (e) { rs.initiate({ _id: 'rs0', members: [{ _id: 0, host: 'localhost:27017' }] }) }; if (!db.hello().isWritablePrimary) quit(1)"
      interval: 5s
      timeout: 5s
      retries: 12
  redis:
    image: valkey/valkey:8
    command: ["valkey-server", "--maxmemory-policy", "noeviction", "--save", "", "--appendonly", "no"]
    ports: ["6379:6379"]
volumes:
  mongo-data:
```

`docker compose up -d --wait` waits until the database is ready. The member is called `localhost:27017` because the API runs on the computer and not in a container. Valkey keeps nothing on disk, the same as on Render, so losing the queue is easy to try: `docker compose restart redis`.

The tests use `MongoMemoryReplSet` from `mongodb-memory-server` with one member, so they need no Docker.

**If it fails:** a transaction that is not committed leaves nothing behind. If only the commit answer is lost, the driver library asks again for the same transaction, and MongoDB does not apply it twice.

**Proof:** tests make the audit log write fail on purpose and then check that the shipment, the driver and the tracking events have not changed.

### Problem 4: Email delivery fails (Version 2)

This is the **outbox pattern**: the wish to send an email is saved in the same transaction as the change that caused it.

```
Transaction:  shipment + ... + notification { status: PENDING }
                                   |
After the commit:                  |--- add a job to BullMQ (may fail, no problem)
                                   |
Sweep (at start and every 60 s):   +--- add a job for every PENDING notification
                                   |
Worker:       claim the record -> send -> SENT
                                       -> error, attempts left  -> PENDING, BullMQ tries again later
                                       -> error, last attempt   -> FAILED, shown to the admin
```

**States of a notification:** `PENDING`, `SENT`, `FAILED`. The BullMQ job contains only the notification ID.

**Queue settings:**

```ts
const remaining = notification.maxAttempts - notification.attempts;
await emailQueue.add('send-email', { notificationId }, {
  jobId: `email-${notificationId}`,                 // the same ID twice is ignored by BullMQ
  attempts: remaining,
  backoff: { type: 'exponential', delay: 30_000 },  // waits 30 s, 1 min, 2 min, 4 min
  removeOnComplete: true,
  removeOnFail: true,                               // MongoDB keeps the history
});
```

Five attempts take 7.5 minutes, which is less than the 15 minutes before the service sleeps. `removeOnFail` is needed: a finished job with the same ID would block a later retry.

**What the worker does for one job:**

1. **Claim.** One conditional update: the record is `PENDING`, `attempts` is below `maxAttempts`, and `lockedUntil` is empty or in the past. It sets `lockedUntil` to 60 seconds from now and adds 1 to `attempts`. If nothing matches, the email is already sent or another run is busy with it, so the job ends without doing anything.
2. **Send.** If the recipient is `REAL_EMAIL_TO` and `RESEND_API_KEY` is set, call the Resend HTTP API with a 10 second limit and the header `Idempotency-Key: notification-<id>`. Otherwise it is a demo delivery: nothing leaves the server.
3. **Success.** Set `SENT`, `sentAt`, `deliveryMode` (`REAL` or `DEMO`), and clear the lock.
4. **Failure.** Save `lastError` and clear the lock. If this was the last attempt, or the error can never succeed (Resend answers 400, 401, 403 or 422), set `FAILED` and throw `UnrecoverableError`. Otherwise throw a normal error, and BullMQ waits and tries again.

**Safe to run twice.** The claim lets only one run send at a time. One gap is left: the email is sent, and the server crashes before `SENT` is saved. The record is then sent again after the lock ends. For real emails, Resend recognises the same `Idempotency-Key` for 24 hours and does not send a second one. So the guarantee is: at least once, and in practice once within 24 hours.

**The sweep** (`worker/sweep.ts`) runs when the worker starts and every `OUTBOX_SWEEP_SECONDS`:

1. Records that are `PENDING` with no attempts left and no active lock become `FAILED` with the text "The worker stopped during the last attempt". Without this step they would hang forever.
2. The 100 oldest `PENDING` records that have attempts left are added to the queue. Jobs that are already there are ignored because of the job ID.

**If it fails:**

| Failure | Result |
|---|---|
| Crash after the commit, before the job is queued | The record is `PENDING`. The sweep queues it at the next start |
| Redis is down | Queueing fails quickly and is logged. The request still answers `200`. The sweep tries again every minute |
| Redis lost all data during a backoff | The sweep queues the record again. The number of attempts is in MongoDB, so the maximum still holds |
| Resend is down | Retries with growing waits, then `FAILED` |
| The service goes to sleep with work left | Work continues after the next wake-up |

**Retry by an admin:** `POST /api/notifications/:notificationId/retry` changes `FAILED` to `PENDING` and `attempts` to 0, only if the status is `FAILED`. The audit log is written in the same transaction. A second press finds no `FAILED` record and gets `409 NOTIFICATION_NOT_FAILED`.

**Redis connections:** the queue used by the API has `enableOfflineQueue: false`, so adding a job fails at once when Redis is gone. The worker has `maxRetriesPerRequest: null` and waits for Redis to come back. Both have an `error` handler that logs, because an unhandled `error` event would stop the whole process.

**Where the worker runs:** `startWorker()` is a normal function. `server.ts` calls it when `RUN_WORKER_IN_API` is `true`. `worker/main.ts` connects to the database and calls the same function. To run it as a separate service later, set `RUN_WORKER_IN_API=false` and start `node apps/api/dist/worker/main.js`. No code changes.

### Problem 5: Opening someone else's shipment

**Mechanism:** the server never loads a shipment by its ID alone. One function gives the filter for the signed-in user:

```ts
export function shipmentScope(user: SignedInUser) {
  switch (user.role) {
    case 'ADMIN':    return {};
    case 'CUSTOMER': return { customerId: user.id };
    case 'DRIVER':   return { driverId: user.id };
  }
}

const shipment = await Shipment.findOne({ _id: shipmentId, ...shipmentScope(user) });
if (!shipment) throw new AppError('SHIPMENT_NOT_FOUND');
```

- The filter is part of the **query**, so data that belongs to somebody else never reaches our code. A check after loading can be forgotten.
- Lists, details and all changes use it. A list filter such as `driverId` from the address is added to the scope and can never widen it. For a customer or a driver the parameter is rejected.
- The answer is `404` and not `403`, so nobody can find out which IDs exist.
- After a reassignment the old driver has no access any more, because `driverId` has changed.
- Roles are checked first by `requireRole`. The default is closed: every route except those marked "Public" in `API.md` goes through `requireAuth`.

**If it fails:** if someone adds a new endpoint and forgets the check, a test fails. `test/access.test.ts` has a table with every endpoint and every role and the expected answer. It also reads the list of registered routes and fails if a route is missing from the table.

## 6. Which mechanism enforces which rule

| Critical rule | Enforced in the database by | Error |
|---|---|---|
| One active shipment per driver | Conditional update on `users.activeShipmentId` in a transaction, and the partial unique index `shipments.driverId` | `DRIVER_BUSY` |
| One driver per shipment | One `driverId` field, partial unique index `users.activeShipmentId`, `expectedDriverId` check | `SHIPMENT_CHANGED` |
| One shipment per booking request | Unique index `idempotencyKeys (userId, key)` in the booking transaction | the original answer |
| Status order | Conditional update on `_id` and the old `status` | `INVALID_STATUS_TRANSITION` |
| Only known statuses. No driver while `BOOKED`, always a driver from `ASSIGNED` on | `$jsonSchema` validator on `shipments` | `INTERNAL_ERROR` (this would be a bug) |
| History is never missing | One transaction for all writes | everything is rolled back |
| One email per shipment and status | Unique index `notifications (shipmentId, type)` | everything is rolled back |
| One sender per email | Conditional update with `lockedUntil` | the job does nothing |
| One account per email address | Unique index `users.email` | `EMAIL_TAKEN` |
| Unique tracking numbers | Unique index `shipments.trackingNumber` | tried again with a new number |
| A refresh token is used once | Conditional update on `refreshTokens.usedAt`, unique index `tokenHash` | `REFRESH_TOKEN_INVALID` |
| Users see only their own data | `shipmentScope` in every query | `SHIPMENT_NOT_FOUND` |

## 7. Sign-in and sessions

| | Access token | Refresh token |
|---|---|---|
| What | JWT, HS256, with user ID, role and name | 32 random bytes |
| Lives for | 15 minutes | 7 days from its last use |
| In the browser | JavaScript memory only, never in `localStorage` | Cookie `lf_refresh` |
| On the server | Not stored | SHA-256 hash in `refreshTokens` |

**Cookie:** `HttpOnly; Secure; SameSite=Strict; Path=/api/auth`, with no `Domain`. Because Vercel forwards `/api`, the browser sees the cookie as coming from the site itself. Safari blocks third-party cookies, and this is not one. In local development `Secure` is off.

**Rotation:** each refresh marks the old token as used with a conditional update and creates a new one in the same family. A family is one login on one device.

- **A used token comes back after more than 30 seconds:** someone has a copy. The whole family is deleted and the user has to sign in again.
- **A used token comes back within 30 seconds:** the user gets a new token. This happens when two tabs refresh together or when an answer was lost while the server was waking up. The price is that a stolen token also works in these 30 seconds. For this project that is acceptable.

**In the browser:** when the app starts it calls `POST /api/auth/refresh`. When a request gets `401`, the client refreshes once and repeats the request. If several requests get `401` together, they wait for the same refresh.

**CSRF:** only `/api/auth/refresh` and `/api/auth/logout` use the cookie. They have `SameSite=Strict`, and the server also checks that the `Origin` header is `FRONTEND_ORIGIN`. All other endpoints need the `Authorization` header, which another site cannot send.

**A limit to know:** the role is read from the access token. If an account were deleted, its access token would work for up to 15 more minutes. No screen changes roles or deletes users, so this is acceptable.

## 8. Security

- **Passwords:** bcrypt with cost 10. The free server has a tenth of a CPU, and a higher cost would make login slow. bcrypt reads only 72 bytes, so the limit is 72 bytes. Login also runs bcrypt when the email does not exist, so both cases take the same time.
- **Validation:** Zod on params, query and body with strict objects. A body with `role` on registration gets `400`. Because all values are checked to be strings, numbers or dates, MongoDB operators such as `{"$ne": null}` cannot get into a query.
- **Search text** is escaped before it is used in a regular expression.
- **Rate limits,** counted in memory:

| Name | Limit |
|---|---|
| All requests | 600 in 15 minutes per IP |
| Failed logins | 10 in 15 minutes per IP and email, and 50 in 15 minutes per IP |
| Registration | 10 in 1 hour per IP |
| Booking | 30 in 1 hour per user |

  A restart clears the counters. With one server this is acceptable, and it saves a Redis dependency in Version 1.
- **IP address behind two proxies:** Vercel and Render both add to `X-Forwarded-For`. `TRUST_PROXY_HOPS` tells Express how many entries to trust. The right number has to be **verified after the first deployment** (task 6.5). If it is wrong, all visitors share one limit. Someone who calls the Render address directly can fake this header, so the limit also uses the email address.
- **Headers:** `helmet` on the API. `vercel.json` adds `X-Content-Type-Options`, `Referrer-Policy` and `X-Frame-Options: DENY` for the site.
- **No CORS headers.** The browser uses one address, so no other site needs access.
- **Request size:** at most 20 KB.
- **Logs:** request ID, IP address, method, path, status, duration and user ID. No bodies, tokens, cookies, email or postal addresses.
- **Secrets** exist only in environment variables. `config/env.ts` stops the start if one is missing or too short.
- **Public demo admin:** anyone can use it and see what visitors typed. The registration and booking forms say so. The owner's own admin account has another password, which is not published.

## 9. The server sleeps

`apiFetch` in `apps/web/src/api/client.ts` handles this in one place.

1. **Waking** is assumed when a request takes longer than 4 seconds, when the answer is 502, 503 or 504 without our JSON error format, or when it is an HTML page. Render shows its own loading page while a service starts, so the content type must be checked.
2. The app shows the waking state from `DESIGN.md`, section 9, and calls `GET /api/health` every 5 seconds, for at most 2 minutes. The server is awake when the answer is JSON with `"service": "logiflow-api"`.
3. **Reading requests** (`GET`) are then repeated automatically.
4. **Before a write**, if the last good answer is more than 10 minutes old, the client first waits for `/api/health`. So a write is normally sent only to a server that is awake.
5. **A write that still fails** is repeated automatically only for booking, because the idempotency key makes it safe. For all others the screen loads the current state and shows a message. Status and cancel can be pressed again without harm.

On `SIGTERM`, which Render sends before a stop, the server stops accepting requests, stops the sweep, closes the worker, then Redis, then MongoDB, within 20 seconds. If the process is killed instead, nothing is lost: open transactions are rolled back and `PENDING` emails stay in MongoDB.

Do not use an uptime service to keep the API awake. The waking state is part of the design, and it is a good topic for an interview.

## 10. Error format

Every error from the API has this form:

```json
{
  "error": {
    "code": "DRIVER_BUSY",
    "message": "This driver was just assigned to another shipment. Choose a different driver.",
    "details": null,
    "requestId": "b7c1f0f2-7f0e-4f0f-9f43-0a5b9f6f3c11"
  }
}
```

- `code` never changes, and the interface uses it. `message` is for people. `details` depends on the code, for example the list of wrong fields.
- An unknown error is logged in full, and the client gets only `INTERNAL_ERROR` and the request ID.
- The full list of codes is in `API.md`, section 2.

`AppError` has one table that maps each code to a status and a default message. Services throw `new AppError('DRIVER_BUSY')`. Only `errorHandler` writes error responses.

## 11. Environment variables

### API

| Name | From | Example | Purpose |
|---|---|---|---|
| `NODE_ENV` | V1 | `production` | Cookie security, log format |
| `PORT` | V1 | `4000` | Render sets this itself |
| `MONGODB_URI` | V1 | `mongodb://localhost:27017/logiflow?replicaSet=rs0` | Must name the database `logiflow` |
| `JWT_ACCESS_SECRET` | V1 | 64 hex characters | Signs access tokens. At least 32 characters |
| `ACCESS_TOKEN_TTL_MINUTES` | V1 | `15` | |
| `REFRESH_TOKEN_TTL_DAYS` | V1 | `7` | |
| `FRONTEND_ORIGIN` | V1 | `http://localhost:5173` | Allowed `Origin` for refresh and logout |
| `TRUST_PROXY_HOPS` | V1 | `0` locally, `2` on Render (to verify) | Real IP address for rate limits |
| `LOG_LEVEL` | V1 | `info` | |
| `REDIS_URL` | V2 | `redis://localhost:6379` | |
| `BULLMQ_PREFIX` | V2 | `logiflow` | Keeps our keys apart from other projects |
| `RUN_WORKER_IN_API` | V2 | `true` | `false` to run the worker alone |
| `OUTBOX_SWEEP_SECONDS` | V2 | `60` | |
| `EMAIL_MAX_ATTEMPTS` | V2 | `5` | |
| `RESEND_API_KEY` | V2 | empty | Empty means that every email is a demo delivery |
| `EMAIL_FROM` | V2 | `LogiFlow <onboarding@resend.dev>` | |
| `REAL_EMAIL_TO` | V2 | empty | The only address that gets real email. Must be your Resend account address |

### Seed script only, never on Render

| Name | Purpose |
|---|---|
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Your own admin account |
| `DEMO_PASSWORD` | Password of the three demo accounts |

### Web (public, part of the built page)

| Name | Purpose |
|---|---|
| `VITE_DEMO_MODE` | `true` shows the demo logins, the demo note and the warnings |
| `VITE_DEMO_PASSWORD` | Same value as `DEMO_PASSWORD`. It is meant to be public |

Locally, all values are in one `.env` file in the root. A variable that is already set in the shell must win over the file, because the live database is seeded that way (`SETUP.md`, C3). Node's `--env-file` option behaves like this, and Vite reads the file with `envDir`.

The address of the API is not a variable. It is written in `apps/web/vercel.json`, because rewrites there are static. In development, Vite forwards `/api` to `http://localhost:4000`.

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://YOUR-API.onrender.com/api/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ],
  "headers": [
    {
      "source": "/api/:path*",
      "headers": [{ "key": "x-vercel-enable-rewrite-caching", "value": "0" }]
    },
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
        { "key": "X-Frame-Options", "value": "DENY" }
      ]
    }
  ]
}
```

The order of the rewrites matters: Vercel uses the first one that matches.

## 12. Commands

All are run from the root of the repository.

| Command | What it does |
|---|---|
| `docker compose up -d --wait` | Starts MongoDB and Valkey |
| `npm run dev` | API on port 4000, web on port 5173 |
| `npm run typecheck` | TypeScript in both apps |
| `npm run lint` | ESLint in both apps |
| `npm run check:tokens` | Fails on colours or sizes outside `tokens.css` |
| `npm test` | All Vitest tests |
| `npm run test:e2e` | Playwright (V2) |
| `npm run build` | Builds both apps |
| `npm run seed` | Creates your admin and the demo data. Changes nothing that exists |
| `npm run seed:reset -- --confirm logiflow` | **Deletes all data** in the database with this name, then seeds |
| `npm run smoke -- https://your-site.vercel.app` | Checks a deployed site |
| `npm run check` | Type check, lint, tokens and tests together |

## 13. Trade-offs and rejected alternatives

**T1. Offset pagination, not cursor.** `page` and `limit` give page numbers and a total, which a dispatch desk wants, and are easy to explain. They get slow on very deep pages, and rows can move when new shipments arrive. With a few thousand shipments neither matters. For millions, use a cursor on `createdAt` and `_id`.

**T2. Polling, not WebSockets.** An open page asks again every 15 or 30 seconds. WebSockets would need reconnect logic, their own access checks and a server that is always awake. Updates are up to 30 seconds late, which is fine for parcels.

**T3. Driver lock on the user document.** Rejected: counting the active shipments before assigning, because two requests can both count zero. Rejected: a Redis lock, because this Redis can lose its data, and then two admins could both hold the lock. The lock is also stored where the data is, so both change in one transaction.

**T4. Outbox with a sweep, not only a queue.** Rejected: adding the BullMQ job directly after the commit and nothing else. A crash between the two loses the email. Rejected: MongoDB change streams, because they need resume tokens and more code for the same result.

**T5. A separate collection for idempotency keys.** Alternative: a field on the shipment with a unique index. That is one collection less, but the retry would return the shipment as it is now, not the original answer, and old keys could not expire on their own.

**T6. The worker runs inside the API process.** A slow email job shares a tenth of a CPU with requests. Sending email is mostly waiting, so this works. The alternative, a paid worker, costs money.

**T7. Rotating refresh tokens in MongoDB, not only a JWT.** Two long-lived JWTs would need no storage, but logout and theft detection would be impossible. A session cookie for everything would be simpler still. The brief asks for JWT, and it is a common interview topic.

**T8. Prefix search, not text search.** The search finds tracking numbers and receiver names that start with the text, and it can use an index. MongoDB text indexes find only whole words. Atlas Search is not available in the local Docker setup. The limit: searching "Deshmukh" does not find "Vikram Deshmukh". The search field says "receiver name starts with".

**T9. No shared package between web and API.** The web app has its own response types in `api/types.ts`. A shared package needs its own build step on Render and Vercel. The risk is that types drift apart. The Playwright journey would notice, and business rules are never copied, because the server sends `actions`.

**T10. `404` for other people's shipments, not `403`.** `403` is more exact but confirms that the shipment exists.

**T11. A 30 second grace period for refresh tokens.** Strict rotation is safer but signs users out when an answer gets lost, which happens on a server that sleeps.

**T12. TypeScript 6, not 7.** Version 7 is out, but the lint tools do not support it yet. Change this when they do.

**T13. Resend, not Brevo.** Brevo's free plan can send to other people without your own domain, but it replaces a free sender address such as Gmail with one of its own, which recipients do not recognise. Resend has a simple HTTP API and idempotency keys. Delivery only to the owner is acceptable, because demo addresses do not exist anyway.

**T14. Name copies in events.** Tracking events and audit logs store the name and role of the person at that time, not only the ID. The data is duplicated, but history must not change when a person's record does.
