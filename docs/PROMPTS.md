# LogiFlow: Prompts for the coding agent

Copy a prompt from a grey block and paste it into your coding agent. The prompts work in any tool that can read and write files and run commands in your project folder.

**Before the first prompt:** do parts A and B of `SETUP.md`. The agent must be opened in the root of the repository, where `AGENTS.md` is.

| Situation | Prompt |
|---|---|
| First time, build everything | 1. Master prompt |
| The session ended, or the agent stopped | 2. Continue |
| Build one phase only | 3. Phase prompts |
| Something is broken | 4. Bug fix |
| Check the code | 5. Code review |
| Check how it looks | 6. Design review |

**What to do while the agent works.** After each phase, read "In simple words" in `PROGRESS.md`, open the files it names, and do the steps under "Check by hand" below. Do this before the next phase gets too far ahead. This is your interview preparation.

---

## 1. Master prompt

```text
You are the coding agent for LogiFlow, a shipment and delivery management platform.
All planning is done. Your job is to build it exactly as planned.

First read these files completely, in this order:
1. AGENTS.md
2. PROGRESS.md
3. docs/PRD.md
4. docs/ARCHITECTURE.md
5. docs/DATABASE.md
6. docs/API.md
7. docs/UI.md
8. docs/DESIGN.md and docs/mockup.html
9. docs/TASKS.md
10. docs/SETUP.md

Then build every phase in docs/TASKS.md, in order, starting with the first phase that is
not done in PROGRESS.md. AGENTS.md has the rules, and they apply to everything you do.

For each phase:
1. Read the section for this phase in docs/PROMPTS.md, part 3. It names the documents to
   read again, what to build, what not to touch and what to test. Its last line says "stop".
   That is only for running one phase alone. You continue.
2. Set the phase to "in progress" in PROGRESS.md.
3. Work through the tasks in order. Write the tests for a task together with its code.
4. Run "npm run check" and the other tests that the phase names. Fix every failure.
5. For screens: take screenshots at 375px and 1440px and compare them with docs/DESIGN.md
   and docs/mockup.html. Fix the differences.
6. Update PROGRESS.md with everything its template asks for, including the explanation in
   simple words and the files I should read.
7. Commit.
8. Show me a short summary with the test results, and continue with the next phase without
   waiting for my approval.

Stop and ask me only if you need a secret or an account from me, if an action would delete
data, or if the same problem is still there after three different attempts.

Never build several phases at once. Never start a phase while the previous one has failing
checks. Never say that something works if you have not run it. Do not add features or
libraries that are not in the documents.

Version 1 (phases 0 to 6) is the MVP. Finish it completely before you start Version 2.

Start now with reading the files. Then tell me in five lines or less what you will build in
the first open phase, and begin.
```

---

## 2. Continue from where you stopped

```text
Continue building LogiFlow from where the work stopped. You may be in a new session and know
nothing about earlier work.

1. Read AGENTS.md and PROGRESS.md completely.
2. Run "git status", "git log --oneline -15" and "npm run check".
3. Compare the real state with PROGRESS.md. If they differ, the code is right. Correct
   PROGRESS.md and tell me what was different.
4. If there are changes that are not committed, look at them. Finish them if they belong to
   the current task. Do not throw them away without asking me.
5. If a check fails, fix this first.
6. Read the section for the current phase in docs/PROMPTS.md, part 3, and the documents it
   names.
7. Continue with the next open task in docs/TASKS.md, and then with the following phases by
   the rules in AGENTS.md. Do not wait for my approval between phases.

Before you write code, tell me in five lines or less: the current phase, what is finished,
what is open, and what you will do next.
```

---

## 3. Phase prompts

Use these to run one phase alone. The master prompt uses the same sections.

### Phase 0: Repository and tooling (Version 1)

```text
Build phase 0 of LogiFlow: Repository and tooling. Only this phase.

Read first: AGENTS.md, PROGRESS.md, docs/TASKS.md (phase 0), docs/ARCHITECTURE.md (sections
1, 2, 10, 11, 12, and the Docker file in problem 3).

The repository contains only the planning documents.

Build:
- npm workspaces with apps/api and apps/web, TypeScript 6.0 in strict mode, ESLint, .nvmrc,
  .gitignore, .env.example and the root scripts.
- docker-compose.yml with a MongoDB replica set and Valkey.
- API skeleton: checked environment variables, logger, request ID, AppError, errorHandler,
  GET /api/health, clean shutdown.
- Web skeleton: Vite, React, Tailwind 4, React Router, TanStack Query, proxy for /api.
- Test setup with Vitest, Supertest and MongoMemoryReplSet.

The details and acceptance criteria are in docs/TASKS.md, phase 0. All of them must be true.

What not to touch: Do not add models, sign-in, real screens or colours. Do not add Redis or
BullMQ code, only the container.

Tests: npm run typecheck, npm run lint, npm test, npm run build, and docker compose up -d
--wait twice.

Then update PROGRESS.md with everything its template asks for, commit, show me the test
results, and stop. Do not start the next phase.
```

**Check by hand**

1. Run `docker compose up -d --wait` and `npm run dev`.
2. Open `http://localhost:5173`. The page shows the answer of the health endpoint.
3. Remove `JWT_ACCESS_SECRET` from `.env` and start the API. It stops and names the missing variable. Put it back.

### Phase 1: Database foundation and auth API (Version 1)

```text
Build phase 1 of LogiFlow: Database foundation and auth API. Only this phase.

Read first: AGENTS.md, PROGRESS.md, docs/TASKS.md (phase 1), docs/DATABASE.md (sections 1 to
7), docs/ARCHITECTURE.md (start of section 5, sections 6, 7, 8 and 10), docs/API.md
(sections 1, 2, 3, 6 and 13).

First run "npm run check". If it fails, or if phase 0 is not done in PROGRESS.md, stop and
tell me.

Build:
- The six Version 1 collections with schemas, validators and indexes, and ensureDatabase.
- withTransaction.
- The five auth endpoints, access token, rotating refresh token, requireAuth, requireRole,
  Origin check.
- helmet, body limit, rate limits and Cache-Control: no-store.
- The access test with the table from docs/API.md, section 13.

The details and acceptance criteria are in docs/TASKS.md, phase 1. All of them must be true.

What not to touch: Do not build shipment or driver endpoints. Do not create the collection
notifications. Do not change the web app.

Tests: npm run check. Name the tests that prove: the database itself refuses two active
shipments for one driver, an old refresh token ends the session family, and the access test
fails when a route is missing.

Then update PROGRESS.md with everything its template asks for, commit, show me the test
results, and stop. Do not start the next phase.
```

**Check by hand**

1. Register with `curl -i -X POST http://localhost:4000/api/auth/register -H "Content-Type: application/json" -d '{"name":"Test Person","email":"test@logiflow.example","phone":"5555012345","password":"a-long-password"}'`.
2. The answer has the role `CUSTOMER`, and a cookie with `HttpOnly` and `SameSite=Strict`.
3. Send it again: `EMAIL_TAKEN`. Add `"role":"ADMIN"` with another email: `VALIDATION_ERROR`.

### Phase 2: Design tokens, app shell and sign-in screens (Version 1)

```text
Build phase 2 of LogiFlow: Design tokens, app shell and sign-in screens. Only this phase.

Read first: AGENTS.md, PROGRESS.md, docs/TASKS.md (phase 2), docs/DESIGN.md (all),
docs/mockup.html, docs/UI.md (sections 1 and 2), docs/ARCHITECTURE.md (sections 7, 9, 11 and
12), docs/API.md (section 6).

First run "npm run check". If it fails, or if phase 1 is not done in PROGRESS.md, stop and
tell me.

Build:
- tokens.css, the font packages and check:tokens.
- The basic components listed in task 2.2.
- apiFetch with single refresh and the waking state.
- Screens S2, S3 and S4, sign-in state, protected routes, empty start pages for each role.
- vercel.json and npm run smoke.

The details and acceptance criteria are in docs/TASKS.md, phase 2. All of them must be true.

What not to touch: Do not build the waybill, the home page or any shipment screen. Do not change
the API, except to fix a bug that a test shows. Do not add a component or form library.

Tests: npm run check, and npm run smoke -- http://localhost:5173.

Take screenshots of every new or changed screen at 375px and 1440px, compare them with
docs/DESIGN.md, and fix the differences.

Then update PROGRESS.md with everything its template asks for, commit, show me the test
results, and stop. Do not start the next phase.
```

**Check by hand**

1. Register, reload the page (you stay signed in), sign out, sign in.
2. Stop the API and reload. After 4 seconds the waking message appears. Start the API. The page continues by itself.
3. Use the sign-in page with the Tab key only. You always see where you are.
4. Look at both sizes, 375px and 1440px.

### Phase 3: Booking with idempotency (Version 1)

```text
Build phase 3 of LogiFlow: Booking with idempotency. Only this phase.

Read first: AGENTS.md, PROGRESS.md, docs/TASKS.md (phase 3), docs/ARCHITECTURE.md (sections
4 and 5, problems 2, 3 and 5), docs/DATABASE.md (sections 3 to 6), docs/API.md (sections 3
and 7), docs/UI.md (S5, S6, S7), docs/DESIGN.md (sections 6, 7, 8 and 9), docs/mockup.html.

First run "npm run check". If it fails, or if phase 2 is not done in PROGRESS.md, stop and
tell me.

Build:
- Shipment rules: tracking number, expected delivery, status table, shipmentScope, response
  functions.
- POST /api/shipments with the idempotency key as the first write in the transaction.
- GET /api/shipments with pagination, and GET /api/shipments/:shipmentId.
- The waybill with route line, barcode and printing (S7), the booking form (S6), the
  customer list without search (S5).

The details and acceptance criteria are in docs/TASKS.md, phase 3. All of them must be true.

What not to touch: Do not build assignment, status changes, cancelling, search or filters. On the
waybill leave out buttons whose endpoint does not exist yet. Do not write notifications or
email code.

Tests: npm run check. Show the result of the test that sends the same booking twice at the
same time in 20 rounds, and of the rollback test.

Take screenshots of every new or changed screen at 375px and 1440px, compare them with
docs/DESIGN.md, and fix the differences.

Then update PROGRESS.md with everything its template asks for, commit, show me the test
results, and stop. Do not start the next phase.
```

**Check by hand**

1. Book a shipment with a fast double press. The list shows one.
2. Stop the API, press "Book shipment", start the API, press again. One shipment, and nothing you typed is gone.
3. Compare the waybill with `docs/mockup.html` side by side at both sizes.
4. Print the waybill to a PDF: one page.
5. Copy the address of a shipment, register as another customer and open it: "We could not find this shipment."

### Phase 4: Driver assignment and status rules (Version 1)

```text
Build phase 4 of LogiFlow: Driver assignment and status rules. Only this phase.

Read first: AGENTS.md, PROGRESS.md, docs/TASKS.md (phase 4), docs/ARCHITECTURE.md (section
5, problems 1, 3 and 5, and section 6), docs/DATABASE.md (sections 2 to 5 and 9),
docs/API.md (sections 7, 8 and 13), docs/UI.md (S7, S8, S9, S14), docs/DESIGN.md (sections 7
and 8).

First run "npm run check". If it fails, or if phase 3 is not done in PROGRESS.md, stop and
tell me.

Build:
- npm run seed, which only creates the admin from the environment variables for now.
- GET and POST /api/drivers.
- assign, status, cancel and current.
- The test helper expectConsistent().
- The admin table with the side panel (S8, without search and filters), the drivers screen
  (S9), the driver screen (S14), cancelling on the waybill (S7).

The details and acceptance criteria are in docs/TASKS.md, phase 4. All of them must be true.

What not to touch: Do not build search, filters, the driver history, seed data or notifications.
Do not change the booking logic.

Tests: npm run check. Show the results of the four tests with 20 rounds: same driver for two
shipments, two admins on one shipment, cancel against pickup, and the booking test from
phase 3.

Take screenshots of every new or changed screen at 375px and 1440px, compare them with
docs/DESIGN.md, and fix the differences.

Then update PROGRESS.md with everything its template asks for, commit, show me the test
results, and stop. Do not start the next phase.
```

**Check by hand**

1. Fill in `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`, run `npm run seed` and sign in as admin. Create two drivers.
2. Two browser windows as admin: choose the same free driver for two shipments and press both buttons. One gets the message, and the driver list is fresh.
3. As driver on a phone or at 375px: three steps until delivered. The driver is free again.
4. Cancel an assigned shipment as customer. The driver is free again.
5. Read the function that assigns a driver and explain each line aloud.

### Phase 5: Search, filters and pagination (Version 1)

```text
Build phase 5 of LogiFlow: Search, filters and pagination. Only this phase.

Read first: AGENTS.md, PROGRESS.md, docs/TASKS.md (phase 5), docs/DATABASE.md (sections 3
and 10), docs/API.md (section 7), docs/UI.md (section 1, S5, S8, S15), docs/DESIGN.md
(sections 7, 8, 9 and 11).

First run "npm run check". If it fails, or if phase 4 is not done in PROGRESS.md, stop and
tell me.

Build:
- The query parameters q, status, driverId, from, to and delayed.
- Search, filter and pagination in S5 and S8, kept in the page address.
- The mobile layout of S8.
- The driver history (S15).
- The check of all screens from docs/DESIGN.md, section 11.

The details and acceptance criteria are in docs/TASKS.md, phase 5. All of them must be true.

What not to touch: Do not change transactions, assignment or booking. Do not add export, saved
filters or sorting by column.

Tests: npm run check. Show the explain() result for the three queries in task 5.1.

Take screenshots of every new or changed screen at 375px and 1440px, compare them with
docs/DESIGN.md, and fix the differences.

Then update PROGRESS.md with everything its template asks for, commit, show me the test
results, and stop. Do not start the next phase.
```

**Check by hand**

1. Search for a tracking number with and without spaces and with small letters.
2. Set two filters, reload, press Back. Everything is still there.
3. At 375px, open the filters. No sideways scrolling.
4. Search for `.*(`. You get an empty result, not an error.

### Phase 6: Seed data, demo logins and Version 1 deployment (Version 1)

```text
Build phase 6 of LogiFlow: Seed data, demo logins and Version 1 deployment. Only this phase.

Read first: AGENTS.md, PROGRESS.md, docs/TASKS.md (phase 6), docs/DATABASE.md (section 12),
docs/UI.md (S1), docs/DESIGN.md (section 8, Home), docs/SETUP.md (parts B, C, D and F),
docs/ARCHITECTURE.md (sections 3, 8, 9 and 11).

First run "npm run check". If it fails, or if phase 5 is not done in PROGRESS.md, stop and
tell me.

Build:
- npm run seed and npm run seed:reset -- --confirm <database name>.
- The home page with three demo logins (S1).
- README.md with real screenshots and without invented numbers.
- The deployment, together with me. Tell me exactly which values you need from
  docs/SETUP.md.

The details and acceptance criteria are in docs/TASKS.md, phase 6. All of them must be true.

What not to touch: Do not run seed:reset on any database except the local one. Do not start
Version 2 features. Do not ask me to paste secrets into the chat. I enter them in the
dashboards myself.

Tests: npm run check, the seed twice in a row, and npm run smoke with the live address after
the deployment.

Take screenshots of every new or changed screen at 375px and 1440px, compare them with
docs/DESIGN.md, and fix the differences.

Then update PROGRESS.md with everything its template asks for, commit, show me the test
results, and stop. Do not start the next phase.
```

**Check by hand**

1. Try the three demo logins on the live site.
2. Do the checks in `docs/SETUP.md`, part D, steps 5 to 9: proxy setting, Safari, sleep, full journey.
3. Open the live site on your phone and show it to someone. Do they understand what it does without help?

### Phase 7: Notification outbox and email worker (Version 2)

```text
Build phase 7 of LogiFlow: Notification outbox and email worker. Only this phase.

Read first: AGENTS.md, PROGRESS.md, docs/TASKS.md (phase 7), docs/ARCHITECTURE.md (section
5, problems 3 and 4, and sections 6, 9 and 11), docs/DATABASE.md (section 8), docs/PRD.md
(N1, AS12, AS13), docs/API.md (section 5).

First run "npm run check". If it fails, or if phases 0 to 6 are not done in PROGRESS.md,
stop and tell me. Tasks 6.5 and 6.6 may be "waiting for the owner".

Build:
- The collection notifications and the write in every transaction in the table of problem 3.
- The BullMQ queue, processEmail, sendEmail with real and demo delivery.
- The sweep, startWorker, worker/main.ts, RUN_WORKER_IN_API and shutdown.
- The health fields queue and worker.

The details and acceptance criteria are in docs/TASKS.md, phase 7. All of them must be true.

What not to touch: Do not build the screens for failed jobs or sent emails. Do not change the
order of the existing writes in the transactions, only add the notification. Do not send a
real email in a test.

Tests: npm run check with Redis running, and once with Redis stopped. Show the tests for:
two runs at the same time, the 5th error, an empty Redis during a backoff.

Then update PROGRESS.md with everything its template asks for, commit, show me the test
results, and stop. Do not start the next phase.
```

**Check by hand**

1. `docker compose stop redis`, book a shipment: it works. `docker compose start redis`: the email record becomes `SENT` within about a minute.
2. Do the crash test in task 7.5 yourself.
3. Set `RUN_WORKER_IN_API=false`, start `npm run dev` and the worker as its own process. Emails still work.

### Phase 8: Failed jobs and sent emails (Version 2)

```text
Build phase 8 of LogiFlow: Failed jobs and sent emails. Only this phase.

Read first: AGENTS.md, PROGRESS.md, docs/TASKS.md (phase 8), docs/API.md (section 9),
docs/UI.md (S12, S13), docs/DATABASE.md (sections 8 and 12), docs/DESIGN.md (sections 7 and
9).

First run "npm run check". If it fails, or if phase 7 is not done in PROGRESS.md, stop and
tell me.

Build:
- GET /api/notifications and the retry endpoint with audit log.
- The screens S12 and S13, and their links in the admin navigation.
- Demo notifications in the seed.

The details and acceptance criteria are in docs/TASKS.md, phase 8. All of them must be true.

What not to touch: Do not change the worker, except to fix a bug that a test shows. Do not add
editing or deleting of emails, or a "retry all" button.

Tests: npm run check. Show the test with two retries at the same time.

Take screenshots of every new or changed screen at 375px and 1440px, compare them with
docs/DESIGN.md, and fix the differences.

Then update PROGRESS.md with everything its template asks for, commit, show me the test
results, and stop. Do not start the next phase.
```

**Check by hand**

1. Reset the local data, open "Failed jobs", press "Retry email". The row disappears, and the email is in "Sent emails".
2. Read one email. Does it say clearly what happened to the parcel?

### Phase 9: Audit log screen and dashboard (Version 2)

```text
Build phase 9 of LogiFlow: Audit log screen and dashboard. Only this phase.

Read first: AGENTS.md, PROGRESS.md, docs/TASKS.md (phase 9), docs/API.md (sections 10 and
11), docs/DATABASE.md (sections 5 and 10), docs/UI.md (S10, S11), docs/DESIGN.md (sections
1, 3, 7 and 9).

First run "npm run check". If it fails, or if phase 8 is not done in PROGRESS.md, stop and
tell me.

Build:
- GET /api/audit-logs and screen S11.
- GET /api/dashboard and screen S10 with a bar chart as inline SVG.

The details and acceptance criteria are in docs/TASKS.md, phase 9. All of them must be true.

What not to touch: Do not add a chart library. Do not show the numbers as a grid of cards. Do not
add numbers that docs/API.md does not have. Do not add endpoints that change audit records.

Tests: npm run check. Show the test for a delivery at 00:30 in India.

Take screenshots of every new or changed screen at 375px and 1440px, compare them with
docs/DESIGN.md, and fix the differences.

Then update PROGRESS.md with everything its template asks for, commit, show me the test
results, and stop. Do not start the next phase.
```

**Check by hand**

1. Make one full journey and find each step in the audit log, with the right person.
2. Press each number on the dashboard. The list has the same total.
3. Write the size of the database from the Atlas dashboard into `PROGRESS.md`.

### Phase 10: Full tests, Swagger and CI (Version 2)

```text
Build phase 10 of LogiFlow: Full tests, Swagger and CI. Only this phase.

Read first: AGENTS.md, PROGRESS.md, docs/TASKS.md (phase 10), docs/PRD.md (all stories),
docs/API.md (all), docs/ARCHITECTURE.md (section 12), docs/TASKS.md (phase 10).

First run "npm run check". If it fails, or if phase 9 is not done in PROGRESS.md, stop and
tell me.

Build:
- The OpenAPI document from the Zod schemas, and Swagger UI at /api/docs.
- One full journey in Playwright.
- GitHub Actions.
- Missing tests for the acceptance points of the stories.

The details and acceptance criteria are in docs/TASKS.md, phase 10. All of them must be true.

What not to touch: Do not change the behaviour of the app. If a new test finds a bug, fix it with
the smallest possible change and write it down. Do not write a second set of schemas for the
documentation.

Tests: npm run check, npm run test:e2e three times in a row, and the CI run on GitHub after
I have pushed.

Then update PROGRESS.md with everything its template asks for, commit, show me the test
results, and stop. Do not start the next phase.
```

**Check by hand**

1. Open `http://localhost:4000/api/docs` and compare two endpoints with `docs/API.md`.
2. Watch the journey once: `npx playwright test --headed`.
3. Break something on purpose on a branch and push it. CI must turn red.

### Phase 11: Final review and Version 2 deployment (Version 2)

```text
Build phase 11 of LogiFlow: Final review and Version 2 deployment. Only this phase.

Read first: AGENTS.md, PROGRESS.md, and all files in docs/.

First run "npm run check". If it fails, or if phase 10 is not done in PROGRESS.md, stop and
tell me.

Build:
- The design review and the code review with the prompts at the end of docs/PROMPTS.md, and
  the fixes.
- README.md for Version 2 with new screenshots.
- docs/INTERVIEW.md checked against the finished code.
- The deployment, together with me, with docs/SETUP.md, part E.
- The final table of all stories in PROGRESS.md.

The details and acceptance criteria are in docs/TASKS.md, phase 11. All of them must be true.

What not to touch: Do not add features. Do not start large refactorings. If you find something
big, write it in PROGRESS.md under known problems and tell me.

Tests: npm run check, npm run test:e2e, and npm run smoke with the live address.

Take screenshots of every new or changed screen at 375px and 1440px, compare them with
docs/DESIGN.md, and fix the differences.

Then update PROGRESS.md with everything its template asks for, commit, show me the test
results, and stop. Do not start the next phase.
```

**Check by hand**

1. Do the checks in `docs/SETUP.md`, part E4.
2. Practise the list "Show it live" in `docs/INTERVIEW.md`.
3. Answer all 15 questions aloud without reading.

---

## 4. Bug fix

Fill in the four lines at the top.

```text
There is a bug in LogiFlow.

What I did:
What I expected:
What happened:
Error message, request ID or screenshot:

Read AGENTS.md first. Then work in this order:

1. Reproduce it. Write a test that fails because of this bug and show me the failing result.
   If a test is not possible, describe the exact steps that show the bug.
2. Find the cause. Explain it in two or three simple sentences and name the file and line.
   Do not guess. If you are not sure, collect more facts with a log line or a smaller test.
3. Look for the same mistake in other places.
4. Fix the cause with the smallest change that is clear. Do not only hide the symptom. Do not
   refactor other code. Do not weaken or delete a test.
5. Run "npm run check". For a race condition, run the test in 20 rounds.
6. If the documents describe the old behaviour, correct them.
7. Write the bug, the cause and the fix in PROGRESS.md under the phase it belongs to. Commit
   with the message "fix: ...".

If the bug is still there after three different attempts, stop. Tell me what you tried, what
you learned from each attempt, and what you think now.
If a fix would delete data or change the database of the live site, ask me first.
```

---

## 5. Code review

```text
Review the code of LogiFlow. Do not change anything yet.

Scope: the whole project. (Or: only the changes since commit ____.)

Read AGENTS.md, docs/ARCHITECTURE.md, docs/DATABASE.md and docs/API.md first. Then read the
code itself. Do not rely on PROGRESS.md.

Look for these things, in this order:

1. The five engineering problems. For each one, name the file and line of the mechanism and
   the test that proves it. Say so if one is missing.
   - One active shipment per driver, also when two requests arrive together
   - One shipment per Idempotency-Key
   - All writes of a change in one transaction, every call with the session, no email, queue
     or HTTP call inside
   - Emails are not lost, are retried, and end as FAILED after the last attempt
   - Every shipment query for customers and drivers uses shipmentScope
2. Security: missing role checks, data in answers that the role must not see, secrets or
   personal data in logs, input that is not validated, missing no-store header.
3. Failures: what happens if MongoDB, Redis or the email provider does not answer, or if the
   process stops at this line?
4. Differences between code and documents: names, fields, statuses, endpoints, error codes,
   indexes, environment variables.
5. Tests that would pass even if the feature were broken.
6. Code that a junior developer could not explain in an interview. Suggest something simpler.
7. Features or libraries that are not in the documents.

Give me a list, the most serious first. For each point: file and line, what is wrong, a
concrete example of how it fails, and the smallest fix. Mark each point as "proven" (you ran
or traced it) or "suspected". Do not fill the list with matters of taste. If an area is fine,
say in one line what you checked.

When the list is complete, fix all proven points from groups 1 to 5, one commit for each
group, and run "npm run check" after each. For groups 6 and 7, wait for my answer.
```

---

## 6. Design review

```text
Review the design of LogiFlow in the running app, not only in the code.

Read docs/DESIGN.md, docs/mockup.html and docs/UI.md first. Start the app with the seed data.

For every screen in docs/UI.md, section 1, that exists:
1. Take screenshots at 375px and 1440px. Look at each one before you judge it. If you cannot
   take screenshots, say so, check what you can in the code, and give me a list of screens to
   look at.
2. Check the seven points in docs/DESIGN.md, section 11.
3. Bring the screen into its loading, waking, empty, error and success states and look at
   them.
4. Compare the texts with docs/UI.md.

Then answer these questions for the whole site:
- Is the waybill the element that you remember, and is everything else quiet?
- Is yellow used only for the one main action of each screen?
- Would it still look like a courier company if the name LogiFlow were removed?
- Is there anything from the "Do not use" list in docs/DESIGN.md, section 10?
- Does every visible button and link work?
- Is there any invented number, user, logo or testimonial?

Give me a table: screen, size, problem, rule in DESIGN.md or UI.md, fix. The most serious
first. Then fix everything that breaks a rule, take new screenshots, and show me before and
after. If you would like to change something that breaks no rule, only suggest it.

Run "npm run check" at the end, update PROGRESS.md and commit.
```
