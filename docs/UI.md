# LogiFlow: Screens

What each screen is for, what it contains and how it behaves. Colours, type and components are in `DESIGN.md`. Endpoints are in `API.md`.

## 1. Rules for all screens

- **Mobile** means below 1024px and is checked at 375px. **Desktop** is checked at 1440px. No screen scrolls sideways.
- Each screen has one `h1` and its own page title, for example "LF 4827 1936 05 | LogiFlow". After a page change the focus moves to the `h1`.
- The first link on every page is "Skip to content", visible on focus.
- **Loading:** skeleton in the final layout after 200ms. **Waking:** the notice from `DESIGN.md`, section 9, takes the place of the content on every screen after 4 seconds.
- **Error:** if the first load fails, a `Notice` in the content area with "Try again". If a later refresh fails, the old data stays and a line above it says "Could not refresh. Showing data from 14:20."
- **Dates** look like "Mon 21 Dec, 10:12" and "Sat 26 Dec 2026". Phone numbers look like "55550 10421". Weights are shown in kilograms.
- **Search and filters** are kept in the page address, so reload and Back work and a list can be shared. The search waits 300ms after the last key.
- **Refresh by itself** while the tab is visible: driver's current delivery every 15 seconds, waybill and lists every 30 seconds.
- **Forms:** checked when the user presses the button, and after that again on each change of a wrong field. The focus moves to the first wrong field. Errors from the server (`details`) appear at the same fields. Buttons cannot be pressed twice while a request runs.
- **Session ended:** the app goes to `/login` with "Your session ended. Sign in again." and returns to the same page afterwards.
- **Wrong role:** an address of another role opens the start screen of the user's own role.

### Navigation

| Role | Start screen | Links |
|---|---|---|
| Not signed in | `/` | Sign in, Register |
| Customer | `/shipments` | Shipments, Book a shipment (`main`) |
| Admin | `/admin/shipments` | V1: Shipments, Drivers. V2 adds Dashboard, Audit log, Failed jobs, Sent emails |
| Driver | `/driver` | Current delivery, History |

On S6 "Book a shipment" is a normal link, because the form has its own yellow button. Signed-in users also see their name and "Sign out". On mobile the admin links are behind a "Menu" button that opens a simple list. With `VITE_DEMO_MODE=true`, the `DemoNote` is under the header on every screen.

### All screens

| ID | Address | Screen | Role | Version |
|---|---|---|---|---|
| S1 | `/` | Home | Public | V1 |
| S2 | `/login` | Sign in | Public | V1 |
| S3 | `/register` | Register | Public | V1 |
| S4 | any other | Page not found | Public | V1 |
| S5 | `/shipments` | My shipments | Customer | V1 |
| S6 | `/shipments/new` | Book a shipment | Customer | V1 |
| S7 | `/shipments/:shipmentId` | Waybill | All roles | V1 |
| S8 | `/admin/shipments` | Shipments, with the assignment panel | Admin | V1 |
| S9 | `/admin/drivers` | Drivers | Admin | V1 |
| S10 | `/admin/dashboard` | Dashboard | Admin | V2 |
| S11 | `/admin/audit-log` | Audit log | Admin | V2 |
| S12 | `/admin/failed-jobs` | Failed jobs | Admin | V2 |
| S13 | `/admin/sent-emails` | Sent emails | Admin | V2 |
| S14 | `/driver` | Current delivery | Driver | V1 |
| S15 | `/driver/history` | History | Driver | V1 |

## 2. Public screens

### S1. Home

**Purpose:** show in a few seconds what LogiFlow does, and let a visitor in without registration.

**Content**
- `h1`: "Book a parcel, assign a driver, follow it to the door."
- Text: "LogiFlow is a shipment system for a small courier company. Customers book, dispatch assigns a driver, and the driver reports each step."
- Demo logins as a ruled list: "Customer: book and track parcels", "Dispatch admin: assign drivers and see every shipment", "Driver: report progress on a phone". Buttons: "Open as customer" (`main`), "Open as admin", "Open as driver".
- Section "How a shipment moves": the route line with one sentence for each step.
- Last line: "LogiFlow is a portfolio project. It is not a real courier company." with the link "Source code".

**Mobile:** one column. The demo logins come directly after the text. **Desktop:** text on the left, demo logins on the right, route line below.

**States**
- The page itself is static and shows at once. On load it calls `GET /api/health` quietly, so that the server starts to wake up.
- Demo login working: the pressed button says "Signing in…", the others cannot be pressed.
- Waking: the notice appears above the demo logins. The sign-in continues by itself when the server is ready.
- Error: "Could not sign in to the demo account. Try again in a minute."
- Without demo mode: the demo logins are replaced by "Sign in" and "Register".
- Already signed in: goes to the user's start screen.

### S2. Sign in

**Content:** one `paper` sheet with a strong `ink` border, centred on the page (at most 960px with demo mode, 480px without).
- Top band: `signal` yellow with the `h1` "Sign in" in `ink`.
- Left column: email, password with "Show password", button "Sign in" (`main`), link "New here? Register as a customer".
- Right column (only with `VITE_DEMO_MODE`): "Try a demo login" as a ruled list. Each row has the role and one short line on the left and its button on the right (`plain`).

**States**
- Wrong details: "Email or password is wrong. Check both and try again."
- Too many attempts: "Too many failed attempts. Try again in 12 minutes." with the real time from the server.

**Mobile and desktop:** two equal columns with a thin `ink` rule between them from 1024px (all visible at 1440×900 without scrolling). One column below 1024px, form first, then demo logins. Only "Sign in" is a `main` button.

### S3. Register

**Content:** the same `paper` sheet with a `signal` yellow top band and `h1` "Register" in `ink`.
- Left column: name, email, phone, password with the hint "10 characters or more", button "Create account" (`main`), link "Already have an account? Sign in".
- Right column: in demo mode, the demo warning ("This is a public demo. Anyone who uses the demo admin login can see what you enter. Use made-up details."), and one sentence about what a customer account can do.

**States**
- Email exists: at the field, "An account with this email exists. Sign in instead." with a link.
- Success: opens `/shipments`.

### S4. Page not found

"This page does not exist." with a button to the start screen.

## 3. Customer screens

### S5. My shipments

**Purpose:** find one of my shipments.

**Data:** `GET /api/shipments`

**Content:** `h1` "Your shipments", button "Book a shipment" in the header, search with the label "Tracking number, or receiver name starts with", status filter, list, pagination.

- **Desktop:** table with tracking number, receiver, destination, status, booked, expected. The tracking number is the link.
- **Mobile:** one entry has three lines: tracking number with status, receiver and city, expected date. The whole entry is the link.
- "Delayed" is shown next to the expected date when it applies.

**States**
- Empty, no shipments at all: "No shipments yet. Book your first parcel and follow it here." with "Book a shipment".
- Empty, with filters: "No shipments match. Check the tracking number or clear the filters." with "Clear filters".

### S6. Book a shipment

**Purpose:** book with as little typing as possible, exactly once.

**Data:** `POST /api/shipments`

**Content**
- **From:** name and phone are filled in from the account and can be changed. Address, city, state, PIN code.
- **To:** name, phone, address, city, state, PIN code.
- **Parcel:** contents, weight in kilograms (0.001 to 50, sent as grams).
- State is a native select with the states and union territories of India.
- Below the PIN codes, when both are complete: "Expected delivery: Sat 26 Dec 2026". This is only a preview. The value from the server counts.
- Button "Book shipment". Below it: "You can cancel until the driver collects the parcel."
- In demo mode the same warning as in S3.

**Mobile:** one column with the right keyboard for each field: `inputmode="numeric"` for PIN code and phone, `inputmode="decimal"` for weight. `autocomplete` is set for the customer's own details. **Desktop:** From and To side by side, Parcel below.

**Idempotency:** the key and the draft are kept in `sessionStorage`. See `ARCHITECTURE.md`, problem 2.

**States**
- Working: "Booking shipment…", fields cannot be changed.
- Waking: the notice above the button: "The server is waking up. Your booking will be sent when it is ready. Keep this page open." The form stays visible.
- Connection lost: "We could not confirm the booking. Press the button again. You will not get a second shipment."
- Wrong fields: at the fields, and above the button "3 fields need your attention."
- Success: opens the waybill with the notice "Shipment booked."

### S7. Waybill

**Purpose:** show where the parcel is and what can be done now. This is the signature screen: `DESIGN.md`, section 6, and `mockup.html`.

**Data:** `GET /api/shipments/:shipmentId`

**Content:** the complete waybill with route line. The stub depends on the role:

| Role | Copy name | Actions in the stub |
|---|---|---|
| Customer | Customer copy | Copy tracking number, Print waybill, Cancel shipment (if `canCancel`) |
| Admin | Dispatch copy | Copy tracking number, Print waybill, "Assign a driver" or "Change driver" (if `canAssign`), which opens S8 with the panel |
| Driver | Driver copy | Copy tracking number, "Go to current delivery" if this is the active shipment |

**Cancel:** a dialog with "Cancel this shipment?", the text "LF 4827 1936 05 to Vikram Deshmukh will not be collected. This cannot be undone.", and the buttons "Cancel shipment" and "Keep shipment". The focus starts on "Keep shipment".

**States**
- Loading: the printed lines and labels stay, the values are bars.
- Not found: "We could not find this shipment. Check the tracking number, or go back to your shipments."
- Cancelled: the route line ends with the cross, and the notice says "Shipment cancelled."
- Too late to cancel (`INVALID_STATUS_TRANSITION`): "The driver has already collected this parcel, so it can no longer be cancelled." The page shows the new status.
- New status while the page is open: the route line draws the new part, and screen readers hear "Status: In transit".
- Copied: "Tracking number copied."

## 4. Admin screens

### S8. Shipments, with the assignment panel

**Purpose:** see everything, find a shipment, assign a driver without leaving the list.

**Data:** `GET /api/shipments`, `GET /api/drivers`, `POST /api/shipments/:shipmentId/assign`

**Table:** tracking number, status, customer, route ("Bengaluru to Pune"), driver, booked, expected. Demo shipments are not marked one by one, because the `DemoNote` covers the page.

**Filters:** search, status, driver, booked from, booked to, "Delayed only", "Clear filters". Always visible on desktop. On mobile they are behind the button "Filters (2)".

**Panel:** opens for the chosen row, and the address gets `?shipment=<id>`, so reload and Back work.
- Tracking number, status, sender and receiver with city and PIN code, contents and weight, link "Open full waybill".
- If `canAssign`: the driver list with radio buttons, free drivers first. Each line has name, vehicle type and vehicle number. A busy driver cannot be chosen and shows "Busy with LF 7710 3528 64".
- Button: "Assign Imran Shaikh", or "Change driver to Imran Shaikh". Before a choice it says "Choose a driver" and cannot be pressed.
- If not `canAssign`: the driver, and one sentence: "The parcel was collected, so the driver can no longer be changed."

**Keyboard:** the tracking number in each row is a button that opens the panel. Escape closes it, and the focus returns to the row.

**States**
- Assigned: the row changes at once, and the panel shows "Imran Shaikh is assigned." The panel stays open.
- `DRIVER_BUSY`: "Imran Shaikh was just assigned to another shipment. Choose a different driver." The driver list loads again, and the choice is cleared.
- `SHIPMENT_CHANGED`: "Another admin already assigned Sunita Pawar to this shipment." with the real name. The panel shows the current state.
- `INVALID_STATUS_TRANSITION`: "This shipment is now picked up, so the driver can no longer be changed." with the real status.
- No free driver: "All drivers are busy. A driver is free again after a delivery or a cancellation." with a link to Drivers.
- Empty table: as in S5, but with "Shipments appear here when customers book them."
- Shipment from the address not found: the notice in the panel, the table stays usable.

### S9. Drivers

**Purpose:** see who is free, and add drivers.

**Data:** `GET /api/drivers`, `POST /api/drivers`

**Content:** `h1` "Drivers", the button "Add driver" (`main`), a table with name, phone, vehicle type, vehicle number, and "Free" or the tracking number with status as a link to S8 with the panel open.

**Add driver** opens in the side panel. While it is open, the button on the page is `plain`, and "Save driver" in the panel is `main`. Fields: name, email, phone, vehicle type, vehicle number, first password. Help below the password: "Give this password to the driver yourself. It is not sent by email."

**Mobile:** list with two lines per driver, panel on the full screen.

**States**
- Empty: "No drivers yet. Add a driver to start assigning shipments."
- Email exists: at the field, "Another account uses this email."
- Success: "Driver added.", the new driver is in the list.

### S10. Dashboard (Version 2)

**Purpose:** today's picture on one screen.

**Data:** `GET /api/dashboard`

**Content**
1. **Shipments by status:** one ruled row with six columns. Each has the status mark, the name and the number, and links to S8 with this filter. These are not cards.
2. **Delayed shipments:** a table with tracking number, route, driver, expected date and days late. "See all 5" links to S8 with "Delayed only". This is the largest part, because it needs action.
3. **Deliveries per day, last 14 days:** a bar chart as inline SVG in `ink`, with the number above each bar and the date below. The same numbers are in a table for screen readers.
4. "Updated at 10:30".

**Mobile:** status in two columns, then the delayed list, then the chart with 14 narrow bars and a date below every second one.

**States**
- No delayed shipments: "No shipment is delayed."
- No deliveries in 14 days: "No deliveries in the last 14 days." in place of the chart.

### S11. Audit log (Version 2)

**Purpose:** find out who did what.

**Data:** `GET /api/audit-logs`

**Content:** filter by action, a table with time, person and role, action in words ("Changed the driver"), subject (tracking number as a link, or name), and changes ("Status: Booked to Driver assigned. Driver: Imran Shaikh"). "Show details" opens the values before and after and the request ID.

**Mobile:** list with time and person, action, subject. **Empty:** "No records for this action yet."

### S12. Failed jobs (Version 2)

**Purpose:** see emails that were not sent, and try again.

**Data:** `GET /api/notifications?status=FAILED`, `POST /api/notifications/:notificationId/retry`

**Content:** `h1` "Failed jobs", the text "These emails failed after all attempts. A failed email never changes the shipment.", a table with tracking number, email type in words, recipient, attempts ("5 of 5"), last error, last attempt, and the button "Retry email".

**States**
- Working: "Queueing…" in this row only.
- Success: the row disappears, notice "Email queued again."
- `NOTIFICATION_NOT_FAILED`: "This email is already queued or sent." The list loads again.
- Empty: "No failed emails."

### S13. Sent emails (Version 2)

**Purpose:** read what customers were sent. In demo mode this screen takes the place of a mailbox.

**Data:** `GET /api/notifications?status=SENT`

**Content:** `h1` "Sent emails". In demo mode the notice: "Demo mode. Emails to demo addresses are shown here and are not delivered." A table with time, recipient, subject, delivery ("Demo, not delivered" or "Delivered to the provider"). Choosing a row opens the side panel with the text of the email.

"Delivered to the provider" is the exact truth: we know that Resend accepted the email, not that someone received it.

**Empty:** "No emails yet. Book or update a shipment to create one."

## 5. Driver screens

### S14. Current delivery

**Purpose:** show the next place to go to, and report progress with one thumb.

**Data:** `GET /api/shipments/current`, `POST /api/shipments/:shipmentId/status`

**Content** (layout in `DESIGN.md`, section 8)

| Status | Heading | Address | Button | Confirm |
|---|---|---|---|---|
| `ASSIGNED` | Collect from | Sender | Mark as picked up | Confirm: picked up |
| `PICKED_UP` | Deliver to | Receiver | Start delivery | Confirm: in transit |
| `IN_TRANSIT` | Deliver to | Receiver | Mark as delivered | Confirm: delivered |

- Also: tracking number, status, name, full address, PIN code, parcel, "Call Ananya Rao" as a `tel:` link. For demo shipments the number is plain text with "Demo number".
- "Not yet" goes back from the confirm step.

**States**
- Working: the button says "Saving…".
- Saved: the screen shows the next step. After delivery: "Delivered. You are free for the next shipment." and then the empty state.
- Connection lost: "Not saved yet. Check your connection and press the button again." Pressing again is safe.
- `INVALID_STATUS_TRANSITION`: "This shipment was cancelled by the customer." or "The status changed in the meantime.", and the current state.
- `SHIPMENT_NOT_FOUND` after a reassignment: "This shipment was given to another driver."
- No delivery: "No delivery right now. This screen updates by itself when dispatch assigns one."

**Desktop:** the same column, 480px wide, centred.

### S15. History

**Purpose:** look up earlier shipments.

**Data:** `GET /api/shipments`, all shipments of this driver, newest booking first.

**Content:** list with tracking number, destination, status, and the delivery date or the expected date. A line opens the waybill. Pagination.

**Empty:** "No shipments yet. Your deliveries appear here."
