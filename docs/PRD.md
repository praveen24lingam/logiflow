# LogiFlow: Product Requirements

This document says what LogiFlow must do and for whom. How it is built is in `ARCHITECTURE.md`. How it looks is in `DESIGN.md`.

## 1. Problem

A small courier company runs its day on phone calls, a shared spreadsheet and a messaging group. This causes four problems:

1. **Customers cannot see where a parcel is.** They call the office, and someone calls the driver.
2. **Drivers are double-booked.** Two people in the office give the same driver a job within the same minute.
3. **Bookings are duplicated.** A customer on a slow connection presses the button twice and two parcels are recorded.
4. **Nobody can prove what happened.** When a parcel is late or a booking is disputed, there is no reliable record of who changed what, and when.

LogiFlow gives the company one system where customers book, dispatch assigns, drivers report progress, and every change is recorded.

## 2. Goals

| Goal | How we know it is met |
|---|---|
| A customer can book a parcel and follow it without calling anyone | Stories C2, C4 and C5 pass |
| A driver can never hold two active shipments | The concurrency test in Phase 4 passes on every run |
| One booking request never creates two shipments | The duplicate request test in Phase 3 passes on every run |
| Every status change is recorded together with its history | The rollback tests in Phases 3 and 4 pass |
| The owner of the project can explain every part of it | Each phase in `PROGRESS.md` has a plain explanation and a list of files to read |

This is a portfolio project. It has no real users, so this document sets no usage or revenue targets, and the site must never show invented ones.

## 3. Users

| Role | Who they are | Device | What they need most |
|---|---|---|---|
| Customer (`CUSTOMER`) | A person or small shop sending parcels | Phone or laptop | Book quickly, then know where the parcel is |
| Admin (`ADMIN`) | The dispatch desk at the courier company | Desktop, all day | See everything, assign drivers fast, spot delays |
| Driver (`DRIVER`) | A rider with a two-wheeler or a van | Phone, one hand, outdoors | Know the next stop and report progress with one press |

LogiFlow serves one company. Multi-tenancy is out of scope.

## 4. Status rules

```
BOOKED -> ASSIGNED -> PICKED_UP -> IN_TRANSIT -> DELIVERED
   |          |
   +----------+--> CANCELLED
```

| From | Allowed next status | Who makes the change |
|---|---|---|
| `BOOKED` | `ASSIGNED` | Admin, by assigning a driver |
| `BOOKED` | `CANCELLED` | The customer who booked it |
| `ASSIGNED` | `PICKED_UP` | The assigned driver |
| `ASSIGNED` | `CANCELLED` | The customer who booked it |
| `PICKED_UP` | `IN_TRANSIT` | The assigned driver |
| `IN_TRANSIT` | `DELIVERED` | The assigned driver |
| `DELIVERED` | none, final | |
| `CANCELLED` | none, final | |

- No step can be skipped and no step can go backwards.
- Reassigning a driver keeps the status at `ASSIGNED`. It is allowed only while the status is `ASSIGNED`.
- The server enforces every rule. The interface only shows what the server allows.
- Every change creates a tracking event with the time and the user who made it. A reassignment also creates one.

## 5. User stories: Version 1 (the MVP)

Each story has an ID. `TASKS.md` refers to these IDs.

### Everyone

**E1. Understand the product.** As a visitor, I want to see what LogiFlow does and try it with a demo login, so that I can judge it in a minute.
- The home page says what the product does in one or two sentences.
- With demo mode on, it shows three demo logins: customer, admin and driver. Each one signs in with one press.
- The page has no slogans, statistics, testimonials or company logos.

**E2. Sign in and stay signed in.** As a user, I want to sign in once and stay signed in when I reload.
- A correct email and password signs me in and opens the start screen for my role.
- A wrong email and a wrong password give the same message, so nobody can test which emails exist.
- After a reload I am still signed in, for up to 7 days without a visit.
- Signing out ends the session on the server, not only in the browser.
- Repeated failed logins are limited, and the message says when to try again.

**E3. Understand a sleeping server.** As a visitor, I want to know why the first load is slow.
- If the API has not answered within 4 seconds, the screen says that the server is waking up and that this can take about a minute.
- The app retries by itself and continues when the server answers. I do not have to reload.
- If the server is still not ready after 2 minutes, I see a clear error and a "Try again" button.
- Text that I typed in the booking form is not lost.

### Customer

**C1. Register.** As a visitor, I want to create a customer account.
- Name, email, phone and password are required. The password has 10 to 72 characters.
- Registration always creates a `CUSTOMER`. A request that tries to send a role is rejected.
- An email that is already registered gives a clear message.
- In demo mode the form warns that anyone who uses the demo admin login can see what is entered, and asks for made-up details.

**C2. Book a shipment.** As a customer, I want to book a parcel with a short form.
- I enter sender, receiver and parcel details. Everything is on one page.
- After booking I see the waybill with its tracking number and the status `BOOKED`.
- Errors appear next to the field, say what is wrong, and keep what I typed.
- The expected delivery date is shown (rule in section 8, assumption AS4).

**C3. Never book twice by accident.** As a customer, I want a double press or a bad connection to create one shipment only.
- Two identical requests with the same `Idempotency-Key` create one shipment.
- Both requests return the same booking.
- The same key with different details is rejected with a clear error.

**C4. See my shipments.** As a customer, I want a list of my own shipments.
- The list shows tracking number, receiver, destination, status and expected date, newest first.
- I can search by tracking number or receiver name, and filter by status.
- The list is paginated.
- I can never see another customer's shipment, also not by changing the ID in the address. The answer is the same as for a shipment that does not exist.

**C5. Track a shipment.** As a customer, I want a page that shows where my parcel is.
- The page looks like a waybill: large tracking number, sender and receiver fields, and the status as a route line.
- Each completed step shows its time and who made the change.
- The page updates by itself while it is open.

**C6. Cancel before pickup.** As a customer, I want to cancel while the driver has not collected the parcel.
- "Cancel shipment" is offered only while the status is `BOOKED` or `ASSIGNED`.
- I have to confirm, because a cancellation cannot be undone.
- After cancelling, the driver is free for other work at once.
- If the driver collected the parcel a moment earlier, I get a message that says so, and the page shows the current status.

### Admin

**A1. See all shipments.** As an admin, I want a dense table of every shipment.
- Columns: tracking number, status, customer, route, driver, booked, expected.
- Search by tracking number or receiver name. Filter by status, driver, booking date and delayed. Filters stay visible on desktop and are kept in the page address.
- The table is paginated and shows the total.

**A2. Assign a driver.** As an admin, I want to assign a free driver without leaving the list.
- Assignment happens in a side panel next to the table.
- Busy drivers are visible but cannot be chosen, and the panel says which shipment they hold.
- If another admin takes the same driver at the same moment, exactly one of us succeeds. The other sees that the driver is no longer free, and the driver list refreshes.
- If another admin has already changed this shipment, I see who the driver is now and nothing is overwritten.

**A3. Reassign before pickup.** As an admin, I want to change the driver while the status is `ASSIGNED`.
- The old driver becomes free and the new driver becomes busy in one step.
- After pickup, reassignment is not offered and the server refuses it.

**A4. Manage drivers.** As an admin, I want to create driver accounts and see who is free.
- I enter name, email, phone, vehicle type, vehicle number and a first password.
- The driver list shows whether each driver is free or which shipment they hold.

### Driver

**D1. See my current delivery.** As a driver, I want my current delivery to fill the screen.
- I see the next place to go to, the person there, the phone number and the parcel.
- I see only shipments that are assigned to me.
- With no active delivery, the screen says so and updates by itself when one is assigned.

**D2. Report progress.** As a driver, I want one large button for the next step.
- The button names the next step, for example "Mark as picked up".
- A second press confirms it, because a step cannot be undone.
- If the connection drops after I confirm, pressing again does not cause an error or a second event.
- After delivery I am free for new work at once.

**D3. See past deliveries.** As a driver, I want a list of the shipments I delivered.

### Rules for all Version 1 work

**X1. Audit records are written from day one.** Booking, assignment, reassignment, status change, cancellation and driver creation each write an audit log record in the same transaction. The screen that shows them comes in Version 2.

**X2. Demo data.** Seed data uses realistic Indian names, cities, PIN codes and vehicle numbers, and is labelled as demo data wherever it appears.

## 6. User stories: Version 2

**N1. Email on every status.** As a customer, I want an email when my shipment is booked and each time its status changes.
- One email per shipment and status. A reassignment sends no email.
- A failed email never blocks or undoes a booking or a status change.
- An email is not lost if the server restarts between saving the change and sending.
- In demo mode, emails to anyone except the project owner are not delivered. They are recorded and shown in the "Sent emails" screen, labelled as demo mode.

**N2. See and retry failed jobs.** As an admin, I want to see emails that failed after all attempts.
- The "Failed jobs" screen shows recipient, shipment, number of attempts, last error and time.
- "Retry" queues the email again. Pressing it twice queues it once.

**N3. See sent emails.** As an admin, I want to read what was sent and see whether it was a demo or a real delivery.

**L1. Audit log.** As an admin, I want to see who did what and when.
- Newest first, with filter by action and pagination.
- Each row shows time, person, role, action, and the values before and after.
- Nothing in the interface or the API can edit or delete an audit record.

**B1. Dashboard.** As an admin, I want today's picture on one screen.
- Shipments by status, delayed shipments, and deliveries per day for the last 14 days in Indian time.
- Every number links to the matching list or is explained on the page.
- All numbers are calculated from the database. None are invented.

**Q1. API documentation.** As a developer, I want Swagger pages that match the real validation rules.

**Q2. Automatic checks.** As a developer, I want type checks, lint, API tests and one full browser journey to run on every push.

## 7. Scope

| | In scope |
|---|---|
| **Version 1, the MVP, weeks 1-2, live** | Auth, three roles, booking with idempotency, driver assignment and reassignment, status rules, tracking timeline, search, filters, pagination, seed data, demo logins, audit records written |
| **Version 2, weeks 3-4** | Email worker with retries, failed jobs screen, sent emails screen, audit log screen, dashboard, full tests, Swagger, CI |

**Out of scope:** payments, live GPS maps, mobile app, multi-tenancy, microservices, Kubernetes, AI features.

**Optional improvements, not to be built without approval:** password reset, email address verification, public tracking without login, proof of delivery photos, cancellation by an admin, deactivating a driver, CSV export, several parcels per booking, push updates in place of polling. They are listed so that nobody adds them by accident.

## 8. Assumptions

Where the brief left something open, the simplest sensible option was chosen.

| ID | Assumption |
|---|---|
| AS1 | Only the customer who booked a shipment can cancel it. The brief gives cancelling to customers and not to admins. |
| AS2 | An assigned shipment cannot go back to `BOOKED`. An admin can only replace the driver. |
| AS3 | A shipment that a user may not see answers `404`, the same as one that does not exist. A user with the wrong role for an endpoint gets `403`. |
| AS4 | Expected delivery is the end of the day in Indian time, 2 days after booking when the first digit of both PIN codes is the same (same postal region) and 5 days when it is different. |
| AS5 | A shipment is delayed when it is not final and its expected delivery time has passed. |
| AS6 | A shipment is one parcel. The weight limit is 50 kg. |
| AS7 | There is no price on a shipment, because payments are out of scope. |
| AS8 | Tracking numbers are `LF` and 10 random digits, for example `LF4827193605`. They are shown in groups: `LF 4827 1936 05`. |
| AS9 | Drivers get their first password from the admin in person. There is no password change in Version 1. |
| AS10 | Customers see the driver's name and vehicle number but not the phone number. In the tracking history, customers and drivers see "Dispatch" in place of the admin's name. |
| AS11 | An `Idempotency-Key` is remembered for 24 hours. |
| AS12 | Audit records are written in Version 1. Notification records start in Version 2, so that Version 2 does not begin by sending old emails. |
| AS13 | Emails are plain text with a short subject. |
| AS14 | The interface is in English. Dates and times are shown in Indian time (IST). |
| AS15 | Phone numbers have 10 digits and start with 5 to 9. Indian mobile numbers start with 6 to 9. Demo data uses numbers that start with `5555`, and the app never turns a demo number into a call link, so nobody phones a stranger. |
| AS16 | The demo accounts are shared by all visitors. The project owner resets the data with a script before an interview. |
| AS17 | Docker Compose runs MongoDB and Redis for development. The API and the web app run directly on the computer, because this is faster to work with. |
| AS18 | Login does not work on Vercel preview deployments, because the API accepts refresh requests only from the production address. |
| AS19 | The frontend and API are in one repository and both are TypeScript, but they share no package. See trade-off T9 in `ARCHITECTURE.md`. |

## 9. Quality requirements

- **Access:** every endpoint has an automated test for each role that must be refused.
- **Accessibility:** text contrast meets WCAG AA, everything works with a keyboard, focus is visible, and colour is never the only signal.
- **Screens:** everything works at 375px and 1440px with no sideways page scroll. Tables that are wider than the screen become lists on a phone.
- **States:** loading, empty, error and success states are designed for every screen. They are listed in `UI.md`.
- **Honesty:** no invented performance numbers, users, logos or testimonials in the site or in the README.
- **Cost:** everything runs on free plans. No service that needs a credit card is chosen. One caveat about Render is in `ARCHITECTURE.md`, section 3.

## 10. Risks

| Risk | What we do about it |
|---|---|
| The free API sleeps, and an interviewer sees a blank page | Story E3. Also open the site a few minutes before an interview |
| Free Redis loses its data | MongoDB is the source of truth for every job. A sweep queues unfinished work again |
| MongoDB Atlas pauses a free cluster after 30 days without a connection | Open the live site at least every two weeks. `SETUP.md` says how to resume it |
| Visitors change the shared demo data | A reset script, rate limits, and warnings not to enter real details |
| Seed dates get old and the dashboard looks empty | Dates in the seed are relative to the day it runs. Run it again before an interview |
| Safari treats cookies differently | The API is reached through the site's own address, so the cookie is first-party. A manual Safari check is part of Phase 6 |
| Two weeks is not enough | Version 1 has two buffer days. If more time is needed, cut D3 and the date filter in A1 first. Never cut the five engineering problems |
