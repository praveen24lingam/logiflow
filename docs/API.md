# LogiFlow: API

Base path: `/api`. All bodies are JSON. Status codes, error codes and field names here are the contract between API and web app.

## 1. General rules

- **Sign-in:** `Authorization: Bearer <accessToken>` on every endpoint except those marked **Public**.
- **Roles:** `CUSTOMER`, `ADMIN`, `DRIVER`. The wrong role gets `403 FORBIDDEN`. A shipment outside the user's scope gets `404 SHIPMENT_NOT_FOUND`.
- **Unknown fields** in a body or query are refused with `400 VALIDATION_ERROR`.
- **Dates** are ISO 8601 in UTC, for example `2026-12-21T04:42:00.000Z`. Day filters are `YYYY-MM-DD` and mean days in Indian time.
- **Headers on every response:** `X-Request-Id` and `Cache-Control: no-store`.
- **Lists** take `page` (from 1, default 1) and `limit` (1 to 100, default 25) and answer:

```json
{
  "items": [],
  "page": 1,
  "limit": 25,
  "total": 120,
  "totalPages": 5
}
```

A page after the last one gives an empty `items` and is not an error.

## 2. Errors

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Some fields need your attention.",
    "details": [
      { "field": "receiver.pincode", "message": "Enter a 6-digit PIN code." }
    ],
    "requestId": "b7c1f0f2-7f0e-4f0f-9f43-0a5b9f6f3c11"
  }
}
```

| Code | HTTP | Meaning | `details` |
|---|---|---|---|
| `VALIDATION_ERROR` | 400 | Wrong or unknown fields, or an ID in the wrong form | List of `{ field, message }` |
| `IDEMPOTENCY_KEY_REQUIRED` | 400 | The header is missing or not a UUID | |
| `INVALID_CREDENTIALS` | 401 | Email or password is wrong | |
| `UNAUTHENTICATED` | 401 | No access token, or it is wrong or expired | |
| `REFRESH_TOKEN_INVALID` | 401 | The session has ended. Sign in again | |
| `FORBIDDEN` | 403 | This role may not use this endpoint | |
| `ORIGIN_NOT_ALLOWED` | 403 | Refresh or logout from another site | |
| `SHIPMENT_NOT_FOUND` | 404 | Does not exist, or belongs to someone else | |
| `DRIVER_NOT_FOUND` | 404 | No driver with this ID | |
| `NOTIFICATION_NOT_FOUND` | 404 | V2 | |
| `ROUTE_NOT_FOUND` | 404 | No such endpoint | |
| `EMAIL_TAKEN` | 409 | An account with this email exists | |
| `DRIVER_BUSY` | 409 | The driver has another active shipment | |
| `SHIPMENT_CHANGED` | 409 | Somebody changed the driver in the meantime | `{ status, driver }` as they are now |
| `INVALID_STATUS_TRANSITION` | 409 | This step is not allowed now | `{ status }` as it is now |
| `NOTIFICATION_NOT_FAILED` | 409 | V2. Only failed emails can be retried | `{ status }` |
| `IDEMPOTENCY_KEY_REUSED` | 422 | The same key was sent with different details | |
| `RATE_LIMITED` | 429 | Too many requests. The header `Retry-After` has the seconds | `{ retryAfterSeconds }` |
| `INTERNAL_ERROR` | 500 | Unexpected error. Give the request ID when you report it | |
| `SERVICE_UNAVAILABLE` | 503 | The database cannot be reached | |

These can happen on every endpoint and are not repeated below: `VALIDATION_ERROR`, `UNAUTHENTICATED` and `FORBIDDEN` (not on Public endpoints), `RATE_LIMITED`, `INTERNAL_ERROR`, `SERVICE_UNAVAILABLE`.

## 3. Shared shapes

### User

```json
{
  "id": "676400000000000000000001",
  "name": "Ananya Rao",
  "email": "customer@logiflow.example",
  "phone": "5555010421",
  "role": "CUSTOMER",
  "isDemo": true
}
```

### ShipmentDetail

Returned by every endpoint that reads or changes one shipment.

```json
{
  "shipment": {
    "id": "676400000000000000000101",
    "trackingNumber": "LF4827193605",
    "status": "IN_TRANSIT",
    "sender": {
      "name": "Ananya Rao",
      "phone": "5555010421",
      "addressLine": "14, 5th Cross, Koramangala 4th Block",
      "city": "Bengaluru",
      "state": "Karnataka",
      "pincode": "560034"
    },
    "receiver": {
      "name": "Vikram Deshmukh",
      "phone": "5555018836",
      "addressLine": "Flat 302, Sahyadri Apartments, Paud Road, Kothrud",
      "city": "Pune",
      "state": "Maharashtra",
      "pincode": "411038"
    },
    "parcel": { "description": "Cotton sarees", "weightGrams": 2400 },
    "customer": { "id": "676400000000000000000001", "name": "Ananya Rao" },
    "driver": { "id": "676400000000000000000021", "name": "Imran Shaikh", "vehicleNumber": "KA 05 ZZ 0412" },
    "expectedDeliveryAt": "2026-12-26T18:29:59.000Z",
    "isDelayed": false,
    "deliveredAt": null,
    "isDemo": true,
    "createdAt": "2026-12-21T04:42:00.000Z",
    "updatedAt": "2026-12-22T01:00:00.000Z",
    "actions": { "canAssign": false, "canCancel": false, "nextStatus": null }
  },
  "trackingEvents": [
    {
      "id": "676400000000000000000201",
      "fromStatus": null,
      "toStatus": "BOOKED",
      "driverName": null,
      "actor": { "name": "Ananya Rao", "role": "CUSTOMER" },
      "createdAt": "2026-12-21T04:42:00.000Z"
    }
  ]
}
```

- `driver` is `null` while no driver is assigned.
- `trackingEvents` is sorted from old to new.
- For customers and drivers, an event made by an admin has `actor.name` = `"Dispatch"`.
- `actions` is calculated for the signed-in user. The example is the view of the customer.

| Field in `actions` | Is set when |
|---|---|
| `canAssign` | The user is an admin and the status is `BOOKED` or `ASSIGNED` |
| `canCancel` | The user is the customer and the status is `BOOKED` or `ASSIGNED` |
| `nextStatus` | The user is the driver of this shipment and it is not final: `PICKED_UP`, `IN_TRANSIT` or `DELIVERED`. Otherwise `null` |

### ShipmentListItem

```json
{
  "id": "676400000000000000000101",
  "trackingNumber": "LF4827193605",
  "status": "IN_TRANSIT",
  "senderCity": "Bengaluru",
  "receiverName": "Vikram Deshmukh",
  "receiverCity": "Pune",
  "customer": { "id": "676400000000000000000001", "name": "Ananya Rao" },
  "driver": { "id": "676400000000000000000021", "name": "Imran Shaikh", "vehicleNumber": "KA 05 ZZ 0412" },
  "expectedDeliveryAt": "2026-12-26T18:29:59.000Z",
  "isDelayed": false,
  "deliveredAt": null,
  "isDemo": true,
  "createdAt": "2026-12-21T04:42:00.000Z"
}
```

## 4. Endpoint overview

| Method and path | Role | Version |
|---|---|---|
| `GET /api/health` | Public | V1 |
| `POST /api/auth/register` | Public | V1 |
| `POST /api/auth/login` | Public | V1 |
| `POST /api/auth/refresh` | Public, needs the cookie | V1 |
| `POST /api/auth/logout` | Public, needs the cookie | V1 |
| `GET /api/auth/me` | All roles | V1 |
| `POST /api/shipments` | `CUSTOMER` | V1 |
| `GET /api/shipments` | All roles, own scope | V1 |
| `GET /api/shipments/current` | `DRIVER` | V1 |
| `GET /api/shipments/:shipmentId` | All roles, own scope | V1 |
| `POST /api/shipments/:shipmentId/assign` | `ADMIN` | V1 |
| `POST /api/shipments/:shipmentId/status` | `DRIVER` | V1 |
| `POST /api/shipments/:shipmentId/cancel` | `CUSTOMER` | V1 |
| `GET /api/drivers` | `ADMIN` | V1 |
| `POST /api/drivers` | `ADMIN` | V1 |
| `GET /api/notifications` | `ADMIN` | V2 |
| `POST /api/notifications/:notificationId/retry` | `ADMIN` | V2 |
| `GET /api/audit-logs` | `ADMIN` | V2 |
| `GET /api/dashboard` | `ADMIN` | V2 |
| `GET /api/docs`, `GET /api/openapi.json` | Public | V2 |

## 5. Health

### `GET /api/health` (Public)

Used by Render as the health check and by the web app to see whether the server is awake. Not counted by the rate limit.

**200**

```json
{ "service": "logiflow-api", "status": "ok", "database": "up", "queue": "off", "worker": "off" }
```

- `database`: `up` or `down`. The status code is `200` in both cases, because the process itself is healthy, and Render would otherwise restart it without helping.
- `queue`: `up`, `down`, or `off` in Version 1. `worker`: `running` or `off`.

## 6. Auth

### `POST /api/auth/register` (Public)

Creates a customer and signs in.

| Field | Rule |
|---|---|
| `name` | 2 to 80 characters |
| `email` | Valid email. Saved in lower case |
| `phone` | 10 digits, starts with 5 to 9 |
| `password` | 10 to 72 characters, at most 72 bytes |

There is no `role` field. Sending one gives `400 VALIDATION_ERROR`.

**201** with `Set-Cookie: lf_refresh=...`

```json
{ "user": { "id": "...", "name": "...", "email": "...", "phone": "...", "role": "CUSTOMER", "isDemo": false }, "accessToken": "eyJ..." }
```

**Errors:** `409 EMAIL_TAKEN`

### `POST /api/auth/login` (Public)

Body: `{ "email": "...", "password": "..." }`

**200:** the same as for registration. **Errors:** `401 INVALID_CREDENTIALS`, with the same message for a wrong email and a wrong password.

### `POST /api/auth/refresh` (Public, needs the cookie `lf_refresh`)

No body. Exchanges the refresh token for a new one.

**200:** `{ "user": User, "accessToken": "eyJ..." }` with a new cookie.

**Errors:** `401 REFRESH_TOKEN_INVALID` (missing, unknown, expired, or used more than 30 seconds ago). The cookie is deleted. `403 ORIGIN_NOT_ALLOWED`.

### `POST /api/auth/logout` (Public, needs the cookie `lf_refresh`)

Deletes the session on the server and the cookie. **204**, also when there is no session. **Errors:** `403 ORIGIN_NOT_ALLOWED`

### `GET /api/auth/me` (All roles)

**200:** `{ "user": User }`

## 7. Shipments

### `POST /api/shipments` (`CUSTOMER`)

**Header:** `Idempotency-Key: <UUID>`, required.

```json
{
  "sender": {
    "name": "Ananya Rao", "phone": "5555010421", "addressLine": "14, 5th Cross, Koramangala 4th Block",
    "city": "Bengaluru", "state": "Karnataka", "pincode": "560034"
  },
  "receiver": {
    "name": "Vikram Deshmukh", "phone": "5555018836", "addressLine": "Flat 302, Sahyadri Apartments, Paud Road, Kothrud",
    "city": "Pune", "state": "Maharashtra", "pincode": "411038"
  },
  "parcel": { "description": "Cotton sarees", "weightGrams": 2400 }
}
```

| Field | Rule |
|---|---|
| `name` | 2 to 80 characters |
| `phone` | 10 digits, starts with 5 to 9 |
| `addressLine` | 5 to 200 characters |
| `city`, `state` | 2 to 60 characters |
| `pincode` | 6 digits, does not start with 0 |
| `parcel.description` | 2 to 120 characters |
| `parcel.weightGrams` | Whole number, 1 to 50000 |

**201:** `ShipmentDetail`. If the same request was already handled, the original answer comes back with the status `201` and the header `Idempotent-Replayed: true`.

**Errors:** `400 IDEMPOTENCY_KEY_REQUIRED`, `422 IDEMPOTENCY_KEY_REUSED`

### `GET /api/shipments` (All roles, own scope)

Newest booking first.

| Query | Who | Meaning |
|---|---|---|
| `q` | All | Start of the tracking number (with or without `LF` and spaces) or start of the receiver's name. At most 80 characters |
| `status` | All | One status |
| `driverId` | `ADMIN` | Shipments of one driver. Other roles get `400 VALIDATION_ERROR` |
| `from`, `to` | All | Booking day, both included. `from` must not be after `to` |
| `delayed` | All | `true` shows only delayed shipments |
| `page`, `limit` | All | See section 1 |

**200:** list of `ShipmentListItem`

### `GET /api/shipments/current` (`DRIVER`)

The active shipment of this driver. Define this route before `/:shipmentId`.

**200:** `ShipmentDetail`, or `{ "shipment": null, "trackingEvents": [] }` if the driver is free.

### `GET /api/shipments/:shipmentId` (All roles, own scope)

**200:** `ShipmentDetail`. **Errors:** `404 SHIPMENT_NOT_FOUND`

### `POST /api/shipments/:shipmentId/assign` (`ADMIN`)

Assigns a driver, or replaces the driver before pickup.

```json
{ "driverId": "676400000000000000000021", "expectedDriverId": null }
```

- `expectedDriverId` is the driver that the admin saw on the screen: `null` for a shipment without a driver. Required.
- `driverId` and `expectedDriverId` must be different, otherwise `400 VALIDATION_ERROR`.

**200:** `ShipmentDetail` with the status `ASSIGNED`

| Error | When |
|---|---|
| `404 SHIPMENT_NOT_FOUND`, `404 DRIVER_NOT_FOUND` | |
| `409 DRIVER_BUSY` | The driver has another active shipment |
| `409 SHIPMENT_CHANGED` | The current driver is not `expectedDriverId` |
| `409 INVALID_STATUS_TRANSITION` | The status is not `BOOKED` or `ASSIGNED` |

The checks run in this order: shipment found, status, expected driver, new driver. So when a shipment is already assigned, a second admin sees `SHIPMENT_CHANGED`.

### `POST /api/shipments/:shipmentId/status` (`DRIVER`)

Moves the driver's own shipment one step forward.

Body: `{ "status": "PICKED_UP" }`. Allowed values: `PICKED_UP`, `IN_TRANSIT`, `DELIVERED`.

**200:** `ShipmentDetail`. If the shipment already has this status, the answer is also `200`, and nothing is written.

**Errors:** `404 SHIPMENT_NOT_FOUND`, `409 INVALID_STATUS_TRANSITION`

### `POST /api/shipments/:shipmentId/cancel` (`CUSTOMER`)

No body. Cancels the customer's own shipment and frees the driver if there is one.

**200:** `ShipmentDetail` with the status `CANCELLED`. If it is already cancelled, also `200`, and nothing is written.

**Errors:** `404 SHIPMENT_NOT_FOUND`, `409 INVALID_STATUS_TRANSITION`

## 8. Drivers

### `GET /api/drivers` (`ADMIN`)

Free drivers first, then by name. Query: `available` (`true` for free drivers only), `page`, `limit`.

**200:** list of

```json
{
  "id": "676400000000000000000021",
  "name": "Imran Shaikh",
  "email": "driver@logiflow.example",
  "phone": "5555020007",
  "vehicleType": "BIKE",
  "vehicleNumber": "KA 05 ZZ 0412",
  "activeShipment": { "id": "676400000000000000000101", "trackingNumber": "LF4827193605", "status": "IN_TRANSIT" },
  "isDemo": true,
  "createdAt": "2026-11-26T05:00:00.000Z"
}
```

`activeShipment` is `null` when the driver is free.

### `POST /api/drivers` (`ADMIN`)

```json
{
  "name": "Imran Shaikh",
  "email": "imran@logiflow.example",
  "phone": "5555020007",
  "password": "a-first-password",
  "vehicleType": "BIKE",
  "vehicleNumber": "KA 05 ZZ 0412"
}
```

`vehicleType` is `BIKE` or `VAN`. `vehicleNumber` has 6 to 15 letters, digits and spaces, and is saved in capitals. The other rules are the same as for registration.

**201:** `{ "driver": {...} }` in the form shown above. **Errors:** `409 EMAIL_TAKEN`

## 9. Notifications (Version 2)

### `GET /api/notifications` (`ADMIN`)

Query: `status` (`PENDING`, `SENT` or `FAILED`), `page`, `limit`. Newest first. The screen "Failed jobs" uses `status=FAILED`, and "Sent emails" uses `status=SENT`.

**200:** list of

```json
{
  "id": "676400000000000000000301",
  "shipmentId": "676400000000000000000101",
  "trackingNumber": "LF4827193605",
  "type": "SHIPMENT_PICKED_UP",
  "toEmail": "customer@logiflow.example",
  "subject": "LF 4827 1936 05 was picked up",
  "body": "Hello Ananya Rao, ...",
  "status": "FAILED",
  "attempts": 5,
  "maxAttempts": 5,
  "lastError": "Demo: the email provider did not answer",
  "deliveryMode": null,
  "sentAt": null,
  "isDemo": true,
  "createdAt": "2026-12-21T10:35:00.000Z",
  "updatedAt": "2026-12-21T10:43:00.000Z"
}
```

### `POST /api/notifications/:notificationId/retry` (`ADMIN`)

No body. Sets a failed email back to `PENDING` with 0 attempts and queues it.

**202:** `{ "notification": {...} }`. **Errors:** `404 NOTIFICATION_NOT_FOUND`, `409 NOTIFICATION_NOT_FAILED`

## 10. Audit logs (Version 2)

### `GET /api/audit-logs` (`ADMIN`)

Query: `action` (one value from `DATABASE.md`, section 5), `entityId`, `page`, `limit`. Newest first. There is no endpoint to change or delete a record.

**200:** list of

```json
{
  "id": "676400000000000000000401",
  "action": "DRIVER_ASSIGNED",
  "actor": { "userId": "676400000000000000000011", "name": "Priya Nair", "role": "ADMIN" },
  "entityType": "SHIPMENT",
  "entityId": "676400000000000000000101",
  "entityLabel": "LF4827193605",
  "before": { "status": "BOOKED", "driverId": null },
  "after": { "status": "ASSIGNED", "driverId": "676400000000000000000021", "driverName": "Imran Shaikh" },
  "requestId": "b7c1f0f2-7f0e-4f0f-9f43-0a5b9f6f3c11",
  "createdAt": "2026-12-21T06:10:00.000Z"
}
```

## 11. Dashboard (Version 2)

### `GET /api/dashboard` (`ADMIN`)

**200**

```json
{
  "generatedAt": "2026-12-22T05:00:00.000Z",
  "shipmentsByStatus": {
    "BOOKED": 10, "ASSIGNED": 2, "PICKED_UP": 1, "IN_TRANSIT": 2, "DELIVERED": 95, "CANCELLED": 10
  },
  "delayed": { "total": 5, "items": [] },
  "deliveriesPerDay": [
    { "date": "2026-12-09", "count": 3 },
    { "date": "2026-12-10", "count": 0 }
  ]
}
```

- `shipmentsByStatus` always has all six statuses.
- `delayed.items` has at most 10 `ShipmentListItem`, the longest delayed first.
- `deliveriesPerDay` always has 14 entries (two are shown here), from old to new, in Indian time. Days without deliveries have the count 0.

## 12. API documentation (Version 2)

`GET /api/docs` shows Swagger UI, and `GET /api/openapi.json` returns the OpenAPI document. Both are built from the same Zod schemas that check the requests, so they cannot drift apart. A test fails if a registered route is missing in the document.

## 13. Who may call what

The access test uses this table. "Own" means only inside the user's scope. A shipment of another user gives `404`.

| Endpoint | No token | `CUSTOMER` | `DRIVER` | `ADMIN` |
|---|---|---|---|---|
| `GET /api/auth/me` | 401 | 200 | 200 | 200 |
| `POST /api/shipments` | 401 | 201 | 403 | 403 |
| `GET /api/shipments` | 401 | own | own | all |
| `GET /api/shipments/current` | 401 | 403 | own | 403 |
| `GET /api/shipments/:shipmentId` | 401 | own | own | all |
| `POST /api/shipments/:shipmentId/assign` | 401 | 403 | 403 | 200 |
| `POST /api/shipments/:shipmentId/status` | 401 | 403 | own | 403 |
| `POST /api/shipments/:shipmentId/cancel` | 401 | own | 403 | 403 |
| `GET /api/drivers` | 401 | 403 | 403 | 200 |
| `POST /api/drivers` | 401 | 403 | 403 | 201 |
| `GET /api/notifications` | 401 | 403 | 403 | 200 |
| `POST /api/notifications/:notificationId/retry` | 401 | 403 | 403 | 202 |
| `GET /api/audit-logs` | 401 | 403 | 403 | 200 |
| `GET /api/dashboard` | 401 | 403 | 403 | 200 |
