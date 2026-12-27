# LogiFlow

LogiFlow is a shipment and delivery management platform for a small courier company. Customers book parcels and track them on a waybill, dispatch admins assign free drivers from a dense table with a side panel, and drivers report delivery steps from a phone-first screen.

This is a portfolio project. It is not a real courier company.

## Demo accounts

When `VITE_DEMO_MODE=true` is enabled, the home page offers one-click sign-in buttons for:

- **Customer:** `customer@logiflow.example`
- **Dispatch admin:** `admin@logiflow.example`
- **Driver:** `driver@logiflow.example`

All demo passwords come from `DEMO_PASSWORD` / `VITE_DEMO_PASSWORD`.

## Local setup

Requirements: Node.js 24, Docker Desktop.

```bash
npm ci
cp .env.example .env          # fill in local values
docker compose up -d --wait   # MongoDB replica set (rs0) + Valkey
npm run seed                  # creates your admin and 120 demo shipments
npm run dev                   # API on :4000, web on :5173
```

To wipe and re-seed the local database:

```bash
npm run seed:reset -- --confirm logiflow
```

To run all checks (typecheck, lint, design tokens, and tests using `MongoMemoryReplSet`):

```bash
npm run check
npm run build
```

## API documentation & CI

- **Swagger UI:** `/api/docs` (generated directly from the live Zod validation schemas)
- **OpenAPI JSON:** `/api/openapi.json`
- **GitHub Actions CI:** `.github/workflows/ci.yml` runs typecheck, lint, design token check, tests, and build on every push and pull request.
- **Playwright E2E:** `npm run test:e2e` (after `npx playwright install`)

## The five engineering problems

All designs are documented in detail in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md):

1. **One active shipment per driver:** conditional update on `users.activeShipmentId` inside a transaction, plus a partial unique index (`one_active_shipment_per_driver`) on `shipments.driverId` and `expectedDriverId` optimistic concurrency check.
2. **Idempotent bookings:** `Idempotency-Key` UUID stored in `idempotencyKeys` as the first write inside the booking transaction. Concurrent identical requests return the same booking; mismatched payloads return `422 IDEMPOTENCY_KEY_REUSED`.
3. **No partial updates:** every shipment state change updates the shipment, driver lock, tracking event, and audit log inside one MongoDB transaction.
4. **Reliable notifications (Version 2):** transactional outbox pattern with `notifications` collection, BullMQ retries, and a periodic sweep.
5. **Strict scope enforcement:** every shipment query for customers and drivers injects `shipmentScope(user)` directly into the MongoDB filter, and `test/access.test.ts` fails if any registered route is missing from the access matrix.

## Known limits

- The free-tier API sleeps after inactivity; the web app detects this and shows a waking notice while polling `/api/health`.
- Rate-limit counters live in process memory (single instance).
- Offset pagination is used for clarity and total counts.
- Prefix search matches the start of a tracking number or receiver name (see trade-off T8 in `docs/ARCHITECTURE.md`).
