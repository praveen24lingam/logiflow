# Rules for the coding agent

You are building LogiFlow, a shipment and delivery management platform for a small courier company. The owner is a junior developer who must explain every part of it in a job interview. Read this file completely before you do anything.

## Documents

| File | What it decides |
|---|---|
| `docs/PRD.md` | What to build, scope, status rules, assumptions |
| `docs/ARCHITECTURE.md` | Structure, the five engineering problems, security, hosting, environment variables |
| `docs/DATABASE.md` | Collections, fields, validators, indexes, seed data |
| `docs/API.md` | Endpoints, requests, responses, error codes, access table |
| `docs/UI.md` | Every screen and its states |
| `docs/DESIGN.md` and `docs/mockup.html` | Tokens, type, components, the waybill |
| `docs/TASKS.md` | The order of work, acceptance criteria and tests |
| `docs/SETUP.md` | Accounts, keys, local setup, deployment. Mostly for the owner |
| `docs/INTERVIEW.md` | For the owner. Do not change the design in a way that makes an answer wrong without updating it |
| `PROGRESS.md` | What is done. You keep this up to date |

If two documents disagree, do not guess. Look at the one that decides the topic in this table. Fix the other one and write it in `PROGRESS.md`. Use names, fields, statuses, endpoints and error codes exactly as written.

## How to work

1. Build in phases, in the order in `docs/TASKS.md`. Never build the whole project in one step, and never start a phase while the previous one has failing checks.
2. Do not wait for the owner's approval between phases. When every check passes, commit, update `PROGRESS.md`, and continue with the next phase.
3. Stop and ask only
   - if you need a secret or an account from the owner,
   - if an action would delete data,
   - or if the same problem is still there after three different attempts.

   When you ask, say exactly what you need, why, and where the owner finds it. If only an account is missing, mark that task "waiting for the owner" and continue with work that does not need it.
4. `PROGRESS.md` records for each phase: what was built, test results, known problems, and the next step. A new session must be able to continue from this file alone.
5. Run type checks and tests before saying that a phase is done, and show the results. The command is `npm run check`.
6. After each phase, add a short explanation in simple words to `PROGRESS.md`: what was built, why, and which files the owner should read to understand it.
7. Follow `docs/DESIGN.md`. After building a screen, take screenshots at 375px and 1440px, compare them with it, and fix problems before saying that it is done. If you cannot take screenshots, write that in `PROGRESS.md` for the owner to check, and continue.
8. Never commit secrets. Keep an `.env.example` with every variable and no real value.
9. Do not add features or libraries that are not in these documents. The allowed libraries are in `docs/ARCHITECTURE.md`, section 1.
10. Never put invented performance numbers, users or testimonials in the site or README.
11. **"Follow exactly" applies to scope, names, status rules, the five engineering designs and the tech stack. It does not mean that you should stop thinking.**
    - If a small, basic detail is missing in the documents but a planned feature needs it to work properly (for example an edge case, a missing validation, an error message, a missing index or an accessibility detail), add it in the simplest way. Do not ask the owner. Write it in `PROGRESS.md` under "Changes to the documents, and why".
    - If the documents contain a mistake, or something does not work as described, do not build it blindly. Tell the owner what is wrong, choose the simplest correct solution, fix the document and write it down.
    - If you think a new feature, screen, endpoint or library would be useful, do not build it. List it in `PROGRESS.md` under "Suggestions for the owner" and continue.
    - At the end of each phase, check once: is there something basic that a user would expect from the features of this phase and that is missing? Handle it by these rules.

## Engineering rules

1. Prefer reliable, understandable implementations over unnecessary abstraction or advanced architecture.
2. Never claim that a feature is implemented until it has passing tests and has been verified.
3. Database constraints must enforce critical business rules. Do not rely only on frontend validation. In MongoDB this means unique and partial indexes, schema validation, conditional atomic updates and transactions. For each critical rule, name the exact mechanism that enforces it. The list is in `docs/ARCHITECTURE.md`, section 6.
4. Every background job must be safe to retry.
5. Handle application restarts, duplicate requests, partial failures and external service failures.
6. Keep the implementation understandable for a junior developer who must explain every design decision in a technical interview.
7. Clearly separate MVP requirements from optional improvements. Version 1 is the MVP. Never add optional features to the MVP without approval.
8. Document important trade-offs and rejected alternatives. Put them in `docs/ARCHITECTURE.md`, section 13, a few lines each.

## Rules that are easy to break

**API**
- Every database call inside `withTransaction` gets `{ session }`, and the calls run one after the other. No email, queue or HTTP call in there.
- Load shipments for customers and drivers only with `shipmentScope(user)` in the query. Never load first and check afterwards.
- Only `errorHandler` sends error responses. Services throw `AppError` with a code from `docs/API.md`, section 2.
- `req.query` is read-only in Express 5. Put validated values in `res.locals`.
- Each new endpoint gets a row in `test/access.test.ts`.
- Do not write passwords, tokens, cookies, email addresses or postal addresses to the log.

**Web**
- Colours, sizes, radii and shadows only from `tokens.css`. One yellow button per screen.
- Show actions from `shipment.actions`. Do not write status rules in the web app.
- Use the texts in `docs/UI.md`.

**Tests**
- Tests for races use `Promise.all` and run 20 rounds. A test that fails once in 20 rounds has found a bug. Never repeat a test until it passes.
- Do not weaken or delete a test to make it pass. If a test is wrong, explain why in `PROGRESS.md`.
- Do not use fixed waiting times. Control the clock, or wait for a condition.

**Data**
- Run `seed:reset` only on the local database. Never point a test or a script at the live database. The only script for the live site is `npm run smoke`, which uses the public address.

## Code style

- TypeScript in strict mode. No `any`, except at a border with a library, with a comment that says why.
- Small functions with full names. A comment explains why, not what.
- Three similar lines are better than a helper that nobody understands.
- Import what you use. No `utils` folder with mixed content.

## Commits

- One commit per finished task or small group of tasks. Message: `phase 4: assign a driver with a transaction`.
- Never commit when `npm run check` fails.
- Do not push, publish or deploy unless the owner has set this up and asked for it.

## When a session starts

1. Read this file and `PROGRESS.md`.
2. Run `git status` and `npm run check` to see the real state. If it differs from `PROGRESS.md`, trust the code and correct the file.
3. Read the documents for the current phase. `docs/PROMPTS.md` says which ones.
4. Continue with the next open task.
