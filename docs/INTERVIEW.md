# LogiFlow: Interview questions

15 likely questions with answers from the real design. Read the answer, open the named files, and then say it in your own words. An interviewer notices quickly when an answer is learned by heart.

**Be honest about the project.** It is a portfolio project with invented data and no real users. If someone asks how it was built, say that you planned it, used a coding agent, and checked, tested and understood each part. Say this only if it is true: work through the files listed in `PROGRESS.md` after each phase, and be ready to change code live.

After phase 11, check every answer against the finished code. If the agent had to change something, change the answer too.

---

### 1. Tell me about this project in one minute.

LogiFlow is a shipment system for a small courier company. Customers book parcels, an admin assigns drivers, and drivers move each parcel through its statuses. It is built with React, Express, MongoDB, and BullMQ with Redis, all in TypeScript.

I kept the features small and concentrated on five problems that real systems have: two admins assigning the same driver at once, the same booking arriving twice, updates that stop halfway, emails that fail, and users trying to open other people's data. For each one I can show the mechanism and the test that proves it. It runs on free hosting, so the server sleeps, and I had to design for that too.

*Files:* `docs/ARCHITECTURE.md`, section 5

### 2. Two admins assign the same driver at the same moment. What happens?

Exactly one succeeds. The driver's document has a field `activeShipmentId`, and `null` means free. Assigning is an update with a condition: set this field for this driver **if it is `null`**. It runs in a transaction together with the shipment change.

When both transactions write to the same driver document, MongoDB reports a write conflict for the second one. The driver library runs the second transaction again. This time the driver is not free, the update finds nothing, and the admin gets a `409 DRIVER_BUSY`.

There is a second protection: a partial unique index on `driverId` for active shipments. Even if my code had a bug, the database would refuse a second active shipment.

*Possible follow-up: why not check first and then update?* Because between the check and the update, the other request can do the same check, and both see a free driver.

*Files:* `modules/shipments/shipments.service.ts`, `models/Shipment.ts`

### 3. How do you prevent duplicate bookings?

The browser creates a UUID when the form opens and sends it as `Idempotency-Key`. On the server, the first write of the booking transaction is a record with the user ID and this key, and there is a unique index on both. The second request fails on this index, its transaction rolls back, and I return the saved answer of the first request.

Disabling the button is not enough. It does not help when the network loses the answer and the browser sends the request again.

*Follow-up: same key, different data?* I save a hash of the body. If it is different, the answer is `422`, because returning the old booking would hide a mistake.

*Follow-up: how long do keys live?* 24 hours, then a TTL index deletes them.

*Files:* `modules/shipments/shipments.service.ts`, `models/IdempotencyKey.ts`

### 4. Where do you use transactions, and why do they need a replica set?

Every change to a shipment touches several collections: the shipment, the driver, the tracking event, the audit log and the notification. If the server stopped after the second write, a driver could stay busy forever or the history could be missing. In a transaction, all writes are saved or none.

MongoDB builds transactions on the oplog, the log that replica sets use to copy data, so a single server without a replica set refuses them. Atlas always has one. Locally, Docker starts a replica set with one member.

*Follow-up: what must not be inside?* Emails, queue jobs and HTTP calls. The function can run more than once after a conflict, and those effects cannot be rolled back.

*Files:* `db/withTransaction.ts`, `docker-compose.yml`

### 5. How do you make sure that an email is not lost?

With the outbox pattern. In the same transaction as the status change, I save a notification with the status `PENDING`. After the commit I add a job to BullMQ. If the server crashes between the two, the record is still there. A sweep at every start and every 60 seconds queues all `PENDING` records again.

If sending fails, BullMQ tries again after 30 seconds, 1, 2 and 4 minutes. After 5 attempts the record is `FAILED`, and an admin sees it and can press Retry.

*Follow-up: why not simply add the job after the commit?* Because the commit and Redis are two systems. There is always a moment in which one is done and the other is not.

*Files:* `worker/processEmail.ts`, `worker/sweep.ts`, `queue/emailQueue.ts`

### 6. Can an email be sent twice?

Rarely, and I can say exactly when. Before sending, the worker claims the record with a conditional update that sets a lock for 60 seconds, so two workers do not send the same email. But if the email goes out and the server crashes before `SENT` is saved, it will be tried again.

For that case I send an idempotency key to Resend, and Resend ignores a repeat for 24 hours. The general name is "at least once" delivery. "Exactly once" between two separate systems is not possible without help from the receiving side.

*Files:* `worker/processEmail.ts`, `email/sendEmail.ts`

### 7. Your Redis can lose all data. Is that not a problem for a queue?

It would be if Redis were the only place that knows about the jobs. Here MongoDB is the source of truth, including the number of attempts. Redis only decides when something runs. If it is empty after a restart, the sweep fills it again. The job ID is made from the notification ID, so adding the same job twice does nothing.

The worst result is a delay. You can try it with `docker compose restart redis`.

*Follow-up: then why use BullMQ at all?* It gives me waiting times between attempts and concurrency control that I would have to write myself. For this small load, a loop over MongoDB would also work, and I would say so in a real team.

*Files:* `worker/sweep.ts`, `docs/ARCHITECTURE.md`, problem 4

### 8. How do you stop a customer from opening another customer's shipment?

This problem is known as IDOR or broken object level authorization, and it is at the top of the OWASP API list. I never load a shipment by its ID alone. A function `shipmentScope(user)` returns a filter: the customer ID for customers, the driver ID for drivers, nothing for admins. It is part of every query. So the wrong data never leaves the database.

The answer is `404` and not `403`, because `403` would confirm that the shipment exists. A test goes through every endpoint with every role, and it fails if somebody adds an endpoint without adding it to the test.

*Files:* `modules/shipments/shipmentScope.ts`, `test/access.test.ts`

### 9. Explain your authentication. Why two tokens?

The access token is a JWT that lives 15 minutes and is kept only in memory. The server can check it without a database query. The refresh token lives 7 days, is a random value in an httpOnly cookie, and is stored in the database only as a hash.

If someone steals the access token, it is useless after 15 minutes. JavaScript cannot read the refresh token, so an XSS attack cannot copy it. It changes with every use. If an old one comes back later, someone has a copy, and I end the whole session family.

*Follow-up: a weakness?* I allow the old token for 30 seconds, because two tabs can refresh at the same time, and an answer can get lost while the server wakes up. A thief could use this window. I chose this on purpose and wrote it down.

*Files:* `modules/auth/auth.service.ts`, `middleware/requireAuth.ts`

### 10. The frontend is on Vercel and the API on Render. How does the cookie work?

These are two different sites, so the refresh cookie would be a third-party cookie, and Safari blocks those. I send `/api` through a Vercel rewrite. The browser talks to one address only, and the cookie is first-party. That also means `SameSite=Strict` works, and I need no CORS.

One detail I found in the documentation: newer Vercel projects cache rewritten responses if the API sends caching headers. For private data that would be dangerous. The API sends `no-store` on every response, and the cache for rewrites is switched off as well.

*Files:* `apps/web/vercel.json`, `middleware/`

### 11. How do you enforce the status order?

One small table says which status follows which. The update has the old status as a condition: set `PICKED_UP` where the ID matches **and the status is `ASSIGNED`**. If the customer cancelled a moment before, nothing matches, and the driver gets a `409`.

If a driver sends the same status twice, for example after a lost connection, the answer is `200` and nothing is written. That is safe, because a status can never be reached twice.

The interface does not know the rules. The API sends `actions` with each shipment, for example `nextStatus`, and the screen shows the button.

*Files:* `modules/shipments/shipmentStatus.ts`, `modules/shipments/shipments.service.ts`

### 12. Which indexes do you have, and why?

I can explain three. The unique index on `userId` and `key` makes bookings idempotent. The partial unique index on `driverId` allows one active shipment per driver, and it is partial because old deliveries must not count. The index on `customerId`, `createdAt` and `_id` serves the customer's list: MongoDB jumps to this customer and reads the newest first without sorting.

`_id` is at the end because two shipments can have the same time, and without a fixed order a row could appear on two pages.

Each index makes writes a bit slower and takes space, so every one has a written reason. I checked the main queries with `explain()`.

*Files:* `docs/DATABASE.md`, section 3

### 13. The free server sleeps. How does your app deal with that?

After 15 minutes without traffic Render stops the service, and the next request takes about a minute. The API client notices when an answer takes longer than 4 seconds. It shows that the server is waking up, asks the health endpoint every 5 seconds and then repeats the request.

Reading can always be repeated. For writes I was careful: before a write after a long pause, the client first waits until the server is awake. Only booking is repeated automatically, because of its idempotency key.

*Follow-up: why not keep it awake with a ping service?* That hides the problem, works against the idea of the free plan, and the app must survive a restart in any case.

*Files:* `apps/web/src/api/client.ts`

### 14. What did you test, and how do you test a race condition?

The API tests run against a real MongoDB replica set in memory, not against mocks, because transactions and unique indexes are the point of this project.

For races I start both requests together with `Promise.all` and check three things: one success, one `409`, and the correct data in the database. I repeat this 20 times, because a race may not show every time. For partial failures I make the audit log write fail and check that nothing else has changed. One Playwright test goes through the complete journey with all three roles.

*Files:* `apps/api/test/`, `e2e/`

### 15. What would you change for a real company with a hundred times more shipments?

First I would measure. Then, in this order:

1. Pay for a server that does not sleep, and run the worker as its own service. The code can already do this with one environment variable.
2. Use Redis with persistence, and move the rate limit counters there, because in memory they work only with one server.
3. Replace page numbers with a cursor, because skipping many rows gets slow.
4. Give drivers live updates in place of a request every 15 seconds.
5. Add password reset, and a way to block an account at once, not after 15 minutes.

I would not start with microservices. One application with clear modules is easier to run, and transactions across several collections are easy only as long as the data is in one database.

*Files:* `docs/ARCHITECTURE.md`, section 13

---

## Show it live

Practise these. They convince more than an explanation.

1. **Same driver:** two browser windows as admin, the same free driver, two shipments. Press both. One gets the message.
2. **Double booking:** book with a fast double press. Then show the one shipment in the list.
3. **Someone else's shipment:** copy the ID of a shipment, sign in as a new customer and open it. "We could not find this shipment."
4. **Lost queue, on your computer:** `docker compose stop redis`, book a shipment, `docker compose start redis`, and watch the email arrive in "Sent emails" within about a minute.
5. **A test that proves it:** break the condition `activeShipmentId: null` in the code and run the concurrency test. It fails. Put it back.
