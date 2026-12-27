# LogiFlow: Database

MongoDB 8.0, database name `logiflow`, accessed with Mongoose. There are seven collections. Six exist in Version 1, and `notifications` is added in Version 2.

## 1. Conventions

- Field names are in camelCase. Fixed values are in capitals, for example `IN_TRANSIT`.
- Dates are stored as UTC `Date`. The interface shows Indian time (`Asia/Kolkata`).
- `createdAt` and `updatedAt` come from the Mongoose option `timestamps`.
- IDs are `ObjectId`. The API returns them as strings with the name `id`.
- Every Mongoose schema uses `strict: 'throw'`, so an unknown field is an error.
- Connection options: `maxPoolSize: 10`, `serverSelectionTimeoutMS: 5000`, `autoIndex: false`, `autoCreate: false`.

**Setup at start.** `db/ensureDatabase.ts` runs before the server accepts requests. For each collection it creates the collection with its validator, or updates the validator with `collMod`, and then creates the indexes. Doing this twice changes nothing. It must run before the first transaction, and it never deletes an index. The database user therefore needs the roles `readWrite` **and** `dbAdmin` on `logiflow`, because `readWrite` alone does not include `collMod`.

**Where rules are checked.** Zod gives the user a helpful message. Mongoose catches mistakes in our code. The database validator and the indexes are the last line, and hold even if the code is wrong.

## 2. `users`

One collection for all three roles.

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `name` | string | yes | 2 to 80 characters |
| `email` | string | yes | Trimmed and in lower case |
| `phone` | string | yes | 10 digits, starts with 5 to 9 |
| `passwordHash` | string | yes | bcrypt. `select: false`, so it is never loaded by accident |
| `role` | string | yes | `CUSTOMER`, `ADMIN` or `DRIVER` |
| `vehicleType` | string | drivers | `BIKE` or `VAN` |
| `vehicleNumber` | string | drivers | For example `KA 05 ZZ 0412`, in capitals |
| `activeShipmentId` | ObjectId or null | drivers | The shipment the driver holds. `null` means free. Not present for other roles |
| `isDemo` | boolean | yes | `true` for seeded accounts |
| `createdAt`, `updatedAt` | Date | yes | |

**Indexes**

| Index | Options | Reason |
|---|---|---|
| `{ email: 1 }` | unique | One account per email address. Also used by login |
| `{ activeShipmentId: 1 }` | unique, partial: `{ activeShipmentId: { $type: 'objectId' } }` | Two drivers can never hold the same shipment. Partial, because many drivers have `null` |
| `{ role: 1, activeShipmentId: 1, name: 1 }` | | The driver list, with free drivers first (`null` sorts before an ObjectId), then by name |

**Validator**

```json
{
  "$jsonSchema": {
    "bsonType": "object",
    "required": ["name", "email", "phone", "passwordHash", "role", "isDemo"],
    "properties": {
      "role": { "enum": ["CUSTOMER", "ADMIN", "DRIVER"] },
      "isDemo": { "bsonType": "bool" }
    },
    "oneOf": [
      {
        "properties": {
          "role": { "enum": ["DRIVER"] },
          "vehicleType": { "enum": ["BIKE", "VAN"] },
          "activeShipmentId": { "bsonType": ["objectId", "null"] }
        },
        "required": ["vehicleType", "vehicleNumber", "activeShipmentId"]
      },
      {
        "properties": { "role": { "enum": ["CUSTOMER", "ADMIN"] } },
        "not": { "required": ["activeShipmentId"] }
      }
    ]
  }
}
```

In the Mongoose schema, `activeShipmentId` must have **no default**. The service for creating drivers sets it to `null`. A default would also add it to customers, and the validator would refuse them.

## 3. `shipments`

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | Created in the code before the insert, so the response can be built first |
| `trackingNumber` | string | yes | `LF` and 10 random digits from `crypto.randomInt` |
| `customerId` | ObjectId | yes | The user who booked it |
| `sender` | object | yes | See below |
| `receiver` | object | yes | Same fields |
| `receiverNameLower` | string | yes | `receiver.name` in lower case, for the search |
| `parcel.description` | string | yes | 2 to 120 characters |
| `parcel.weightGrams` | integer | yes | 1 to 50000 |
| `status` | string | yes | `BOOKED`, `ASSIGNED`, `PICKED_UP`, `IN_TRANSIT`, `DELIVERED` or `CANCELLED` |
| `driverId` | ObjectId or null | yes | `null` until a driver is assigned. Stays after delivery and after cancellation, for the history |
| `expectedDeliveryAt` | Date | yes | 23:59:59 Indian time, 2 or 5 days after booking (`PRD.md`, AS4) |
| `deliveredAt` | Date or null | yes | Set with `DELIVERED`. Used by the dashboard |
| `isDemo` | boolean | yes | `true` for seeded shipments and for all bookings of a demo customer |
| `createdAt`, `updatedAt` | Date | yes | `createdAt` is the booking time |

`sender` and `receiver`:

| Field | Type | Notes |
|---|---|---|
| `name` | string | 2 to 80 characters |
| `phone` | string | 10 digits, starts with 5 to 9 |
| `addressLine` | string | 5 to 200 characters |
| `city` | string | 2 to 60 characters |
| `state` | string | 2 to 60 characters, from a list in the form |
| `pincode` | string | 6 digits, does not start with 0 |

The addresses are stored inside the shipment. They belong to this booking and must not change later.

Whether a shipment is delayed is calculated, not stored: the status is not final and `expectedDeliveryAt` is in the past. A stored value would be wrong as soon as time passes.

**Indexes**

| Index | Options | Reason |
|---|---|---|
| `{ trackingNumber: 1 }` | unique | No duplicates. Also used by the search for a tracking number |
| `{ driverId: 1 }`, name `one_active_shipment_per_driver` | unique, partial: `{ status: { $in: ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'] } }` | **A driver can hold only one active shipment**, even if the code has a bug. Final shipments are not in the index, so the history is not limited |
| `{ customerId: 1, createdAt: -1, _id: -1 }` | | A customer's list, newest first |
| `{ driverId: 1, createdAt: -1, _id: -1 }` | | A driver's history, and the admin filter by driver |
| `{ status: 1, createdAt: -1, _id: -1 }` | | The admin filter by status, and the count per status |
| `{ createdAt: -1, _id: -1 }` | | The admin list without filters, and the filter by booking date |
| `{ receiverNameLower: 1 }` | | Search by the start of the receiver's name |
| `{ status: 1, expectedDeliveryAt: 1 }` | | Delayed shipments (Version 2 dashboard and the filter) |
| `{ deliveredAt: 1 }` | partial: `{ deliveredAt: { $type: 'date' } }` | Deliveries per day. Small, because only delivered shipments are in it |

`_id` is at the end of the sorted indexes so that shipments with the same time always have the same order. Without it, a row could appear on two pages.

The partial index has its own name, so that an error message shows at once which rule was broken.

**Validator**

```json
{
  "$jsonSchema": {
    "bsonType": "object",
    "required": [
      "trackingNumber", "customerId", "sender", "receiver", "receiverNameLower", "parcel",
      "status", "driverId", "expectedDeliveryAt", "deliveredAt", "isDemo"
    ],
    "properties": {
      "trackingNumber": { "bsonType": "string", "pattern": "^LF[0-9]{10}$" },
      "customerId": { "bsonType": "objectId" }
    },
    "oneOf": [
      {
        "properties": {
          "status": { "enum": ["BOOKED"] },
          "driverId": { "bsonType": "null" },
          "deliveredAt": { "bsonType": "null" }
        }
      },
      {
        "properties": {
          "status": { "enum": ["ASSIGNED", "PICKED_UP", "IN_TRANSIT"] },
          "driverId": { "bsonType": "objectId" },
          "deliveredAt": { "bsonType": "null" }
        }
      },
      {
        "properties": {
          "status": { "enum": ["DELIVERED"] },
          "driverId": { "bsonType": "objectId" },
          "deliveredAt": { "bsonType": "date" }
        }
      },
      {
        "properties": {
          "status": { "enum": ["CANCELLED"] },
          "driverId": { "bsonType": ["objectId", "null"] },
          "deliveredAt": { "bsonType": "null" }
        }
      }
    ]
  }
}
```

So the database refuses a delivered shipment without a driver, or an assigned one without a driver. It cannot check the **order** of statuses, because a validator sees only the new document. The conditional update does that (`ARCHITECTURE.md`, problem 3).

## 4. `trackingEvents`

The history of one shipment. Only added to, never changed.

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `shipmentId` | ObjectId | yes | |
| `fromStatus` | string or null | yes | `null` for the booking |
| `toStatus` | string | yes | For a reassignment, both are `ASSIGNED` |
| `driverName` | string or null | yes | The assigned driver, on `ASSIGNED` events. Otherwise `null` |
| `actor.userId` | ObjectId | yes | Who made the change |
| `actor.role` | string | yes | Role at that time |
| `actor.name` | string | yes | Name at that time |
| `createdAt` | Date | yes | |

**Index:** `{ shipmentId: 1, createdAt: 1, _id: 1 }`, to read the history of a shipment in order.

A shipment has five events in a normal run and one more for each reassignment, so they can always be sent with the shipment. They are not stored inside the shipment document, because history should be easy to add to and hard to overwrite.

## 5. `auditLogs`

Who did what in the whole system. Only added to, never changed. No endpoint edits or deletes a record.

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `action` | string | yes | See below |
| `actor.userId`, `actor.role`, `actor.name` | | yes | As in `trackingEvents` |
| `entityType` | string | yes | `SHIPMENT`, `USER` or `NOTIFICATION` |
| `entityId` | ObjectId | yes | |
| `entityLabel` | string | yes | Readable name: the tracking number or the driver's name |
| `before` | object or null | yes | Only the changed fields |
| `after` | object or null | yes | Only the changed fields. Never a password hash |
| `requestId` | string | yes | Connects the record with the server log |
| `createdAt` | Date | yes | |

| `action` | `before` | `after` |
|---|---|---|
| `SHIPMENT_BOOKED` | `null` | `{ status }` |
| `DRIVER_ASSIGNED` | `{ status, driverId }` | `{ status, driverId, driverName }` |
| `DRIVER_REASSIGNED` | `{ driverId, driverName }` | `{ driverId, driverName }` |
| `STATUS_CHANGED` | `{ status }` | `{ status }` |
| `SHIPMENT_CANCELLED` | `{ status }` | `{ status }` |
| `DRIVER_CREATED` | `null` | `{ name, email, vehicleType, vehicleNumber }` |
| `NOTIFICATION_RETRIED` (V2) | `{ status, attempts }` | `{ status, attempts }` |

**Why both tracking events and audit logs?** They have different readers. Tracking events are for the customer and show the journey of one parcel. Audit logs are for the admin, cover every kind of change, and hold details that customers must not see.

| Index | Reason |
|---|---|
| `{ createdAt: -1, _id: -1 }` | The audit log screen, newest first |
| `{ action: 1, createdAt: -1, _id: -1 }` | Filter by action |
| `{ entityId: 1, createdAt: -1 }` | All records of one shipment |

## 6. `idempotencyKeys`

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `userId` | ObjectId | yes | Keys belong to one user |
| `key` | string | yes | UUID from the header |
| `requestHash` | string | yes | SHA-256 of the validated body |
| `responseStatus` | integer | yes | `201` |
| `responseBody` | object | yes | The complete original answer |
| `createdAt` | Date | yes | |

| Index | Options | Reason |
|---|---|---|
| `{ userId: 1, key: 1 }` | unique | **One booking per key.** The second insert fails, and so its whole transaction fails |
| `{ createdAt: 1 }` | TTL, `expireAfterSeconds: 86400` | MongoDB deletes old keys after 24 hours, so the collection stays small |

MongoDB deletes expired documents about once a minute. A key may therefore live slightly longer than 24 hours, which does no harm.

## 7. `refreshTokens`

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `userId` | ObjectId | yes | |
| `familyId` | string | yes | UUID. All tokens that follow from one login |
| `tokenHash` | string | yes | SHA-256 of the token. The token itself is never stored |
| `usedAt` | Date or null | yes | Set when it is exchanged for a new one |
| `expiresAt` | Date | yes | 7 days after creation |
| `createdAt` | Date | yes | |

| Index | Options | Reason |
|---|---|---|
| `{ tokenHash: 1 }` | unique | Finds the token on each refresh |
| `{ familyId: 1 }` | | Deletes a whole family on logout or when a stolen token is suspected |
| `{ expiresAt: 1 }` | TTL, `expireAfterSeconds: 0` | MongoDB deletes expired tokens |

The code also checks `expiresAt`, because the deletion can be a little late.

A plain SHA-256 is enough here, and bcrypt is not needed: the token is 32 random bytes and cannot be guessed like a password.

## 8. `notifications` (Version 2)

One record per email. This is the outbox.

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `shipmentId` | ObjectId | yes | |
| `trackingNumber` | string | yes | Copy for the list |
| `type` | string | yes | `SHIPMENT_` and the status, for example `SHIPMENT_PICKED_UP` |
| `toEmail` | string | yes | Address of the customer at that time |
| `subject` | string | yes | |
| `body` | string | yes | Plain text |
| `status` | string | yes | `PENDING`, `SENT` or `FAILED` |
| `attempts` | integer | yes | Starts at 0, goes up at each claim |
| `maxAttempts` | integer | yes | From `EMAIL_MAX_ATTEMPTS`, 5 |
| `lockedUntil` | Date or null | yes | While a worker is sending |
| `lastError` | string or null | yes | Short text, at most 300 characters |
| `deliveryMode` | string or null | yes | `REAL` or `DEMO`, set with `SENT` |
| `sentAt` | Date or null | yes | |
| `isDemo` | boolean | yes | Copy from the shipment |
| `createdAt`, `updatedAt` | Date | yes | |

| Index | Options | Reason |
|---|---|---|
| `{ shipmentId: 1, type: 1 }` | unique | **One email per shipment and status** |
| `{ status: 1, createdAt: 1 }` | | The sweep reads the oldest `PENDING` first. MongoDB can also read it backwards for the screens "Failed jobs" and "Sent emails", newest first |

The text is created when the change happens, not when the email is sent. So a late email still says what was true at that moment.

## 9. Relations

```
users (CUSTOMER) 1 --- n shipments            shipments.customerId
users (DRIVER)   1 --- n shipments            shipments.driverId        (at most 1 active)
users (DRIVER)   1 --- 0..1 shipments         users.activeShipmentId    (the same fact, as a lock)
shipments        1 --- n trackingEvents       trackingEvents.shipmentId
shipments        1 --- n notifications        notifications.shipmentId
users            1 --- n auditLogs            auditLogs.actor.userId
users (CUSTOMER) 1 --- n idempotencyKeys      idempotencyKeys.userId
users            1 --- n refreshTokens        refreshTokens.userId
```

The active driver is stored in two places on purpose: `shipments.driverId` and `users.activeShipmentId`. Both are always written in the same transaction. A test checks after every scenario that they match.

## 10. Important queries

**Admin list.** The filter comes from `shipmentScope(user)` and the validated query:

```ts
const filter = { ...shipmentScope(user) };
if (query.status) filter.status = query.status;
if (query.driverId) filter.driverId = query.driverId;
if (query.from || query.to) filter.createdAt = bookedBetween(query.from, query.to);   // days in Indian time
if (query.delayed) {
  filter.expectedDeliveryAt = { $lt: now };
  filter.status = query.status
    ? { $eq: query.status, $nin: ['DELIVERED', 'CANCELLED'] }
    : { $nin: ['DELIVERED', 'CANCELLED'] };
}
const text = query.q?.trim();
if (text) {
  const code = text.replace(/\s/g, '').toUpperCase();
  if (/^(LF)?\d+$/.test(code)) {
    filter.trackingNumber = new RegExp(`^${code.startsWith('LF') ? code : `LF${code}`}`);
  } else {
    filter.receiverNameLower = new RegExp(`^${escapeRegex(text.toLowerCase())}`);
  }
}
```

Read the page with `.sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit)` and the total with `countDocuments(filter)`.

**Dashboard (Version 2), days in Indian time:**

```ts
Shipment.aggregate([
  { $match: { deliveredAt: { $gte: startOfFirstDay } } },
  { $group: {
      _id: { $dateToString: { date: '$deliveredAt', format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } },
      count: { $sum: 1 } } },
  { $sort: { _id: 1 } },
]);
```

Days without a delivery are missing in the result. The service adds them with 0, so that the chart does not hide them.

## 11. Size

The free cluster has 512 MB including indexes. The seed data is a small part of this. A shipment with its events, audit records and notifications is a handful of small documents. No collection grows without a user action, and old idempotency keys and refresh tokens delete themselves. After phase 9, write the real size from the Atlas dashboard into `PROGRESS.md`. Do not guess it.

## 12. Seed data

`npm run seed` creates the following. All demo records have `isDemo: true`.

| What | Content |
|---|---|
| Your admin | From `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`, with `isDemo: false`. Phone `5555000000` |
| Demo logins | `customer@logiflow.example`, `admin@logiflow.example`, `driver@logiflow.example`, all with `DEMO_PASSWORD` |
| More people | 5 customers and 7 drivers with Indian names |
| 120 shipments | Booked in the last 30 days, counted from the day the script runs |

- Status mix: 10 `BOOKED`, 2 `ASSIGNED`, 1 `PICKED_UP`, 2 `IN_TRANSIT`, 95 `DELIVERED`, 10 `CANCELLED`. The number of active shipments is limited by the number of drivers: 5 of 8 drivers are busy, 3 are free.
- 4 of the `BOOKED` and 1 of the `IN_TRANSIT` shipments are delayed.
- The demo driver holds one `ASSIGNED` shipment. The demo customer owns 14 shipments, with at least one in each status.
- Real cities with matching states and PIN codes. Invented names and addresses. Phone numbers start with `5555`. Vehicle numbers use the series `ZZ`.
- Every shipment has correct tracking events and audit logs with times that make sense.
- The domain `.example` is reserved and can never receive email.
- Version 2 adds notifications for the shipments of the last 3 days: most `SENT` with `deliveryMode: 'DEMO'`, and 3 `FAILED` with the error "Demo: the email provider did not answer". A retry of these succeeds.

If a user with the same email exists, the script leaves it as it is. If demo shipments exist, it does not add more. `npm run seed:reset -- --confirm logiflow` deletes **everything** in the seven collections and then seeds. It stops if the name after `--confirm` is not the name of the connected database.
