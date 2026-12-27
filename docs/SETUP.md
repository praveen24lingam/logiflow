# LogiFlow: Setup

Everything you have to do yourself: accounts, keys, the local start, and deployment. Menu names in the dashboards can change. If a name differs, look for the closest one.

**Order:** part A and B before the coding agent starts. Parts C and D for Version 1. Part E for Version 2.

**Two rules for secrets**
- Secrets go only into `.env` on your computer and into the settings of Render. Never into the repository, never into a chat, never into a screenshot.
- If a secret was ever visible to others, create a new one. Deleting the commit is not enough.

## Accounts

| Service | For | When | Credit card |
|---|---|---|---|
| [GitHub](https://github.com) | Code and CI | Start | No |
| [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register) | Database | Part C | No |
| [Render](https://dashboard.render.com/register) | API and Redis | Part C | Not needed according to Render. **To verify:** some new accounts have been asked for a card as a check. If this happens to you, read "Render asks for a card" in part G |
| [Vercel](https://vercel.com/signup) | Web app | Part D | No |
| [Resend](https://resend.com/signup) | Email | Part E | None expected (**to verify**) |

Sign up to Render and Vercel with your GitHub account. That connects them with your repositories.

## Keys and values

| Name | Where you get it | Goes to |
|---|---|---|
| `MONGODB_URI` | Atlas: Database, Connect, Drivers | Render. On your computer only while you seed the live database |
| `JWT_ACCESS_SECRET` | You create it, see below | `.env` and Render, with **different** values |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | You choose them | `.env` |
| `DEMO_PASSWORD` | You choose it. It will be public, so use it nowhere else | `.env` |
| `VITE_DEMO_PASSWORD` | Same value as `DEMO_PASSWORD` | `.env` and Vercel |
| `FRONTEND_ORIGIN` | Your Vercel address, without a `/` at the end | Render |
| `REDIS_URL` (V2) | Render: your Key Value, Connect, Internal | Render |
| `RESEND_API_KEY` (V2) | Resend: API Keys, Create, permission "Sending access" | Render |
| `REAL_EMAIL_TO` (V2) | The address of your Resend account | Render |

Create a random secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Part A: Install on your computer

1. **Git.** Check with `git --version`.
2. **Node.js 24.** Check with `node --version`. Installers are on [nodejs.org](https://nodejs.org).
3. **Docker Desktop.** Start it and check with `docker compose version`. On Windows it uses WSL 2.
4. Ports 27017, 6379, 4000 and 5173 must be free. If you have MongoDB or Redis installed directly, stop them.

## Part B: Start locally

**Before the agent starts**

1. Create a **public** repository named `logiflow` on GitHub. Public, because recruiters should see it and GitHub Actions is free for it.
2. Clone it. Unpack the zip into it, so that `AGENTS.md` and `PROGRESS.md` are in the root and the other files in `docs/`.
3. Commit: `git add . && git commit -m "Planning documents"`.
4. Open the folder in your coding agent and paste the master prompt from `docs/PROMPTS.md`.

**After phase 0, and on any new computer**

```bash
npm ci
cp .env.example .env          # then fill in the values
docker compose up -d --wait   # MongoDB and Redis
npm run seed                  # from phase 6
npm run dev
```

The site is on `http://localhost:5173`, and the API answers on `http://localhost:4000/api/health`. With `.env` from the example, `MONGODB_URI` is `mongodb://localhost:27017/logiflow?replicaSet=rs0`.

**To stop:** `docker compose down`. The data stays. `docker compose down -v` deletes the local data.

## Part C: Database and API

### C1. MongoDB Atlas

1. Create a project named `logiflow` and in it a cluster: type **Free**, provider AWS, region **Singapore** (`ap-southeast-1`). If it is not offered for the free type, choose another region that Render also has, and use that in C2.
2. **Database user:** Security, Database Access, Add user. Name `logiflow-api`, password created by Atlas. Under "Specific privileges" add two roles for the database `logiflow`: `readWrite` and `dbAdmin`. The second one is needed to update the validation rules.
3. **Network access:** Security, Network Access. Add your own IP address now, for the seed script. The addresses of Render follow in C2, step 6.
4. **Connection string:** Connect, Drivers. Put in the password and the database name:

   ```
   mongodb+srv://logiflow-api:PASSWORD@CLUSTER.mongodb.net/logiflow?retryWrites=true&w=majority
   ```

   Without `/logiflow`, the data goes into a database named `test`. Special characters in the password must be URL-encoded, so a password of only letters and digits is easier.

### C2. API on Render

1. Push the code to GitHub.
2. New, Web Service, choose the repository.

   | Setting | Value |
   |---|---|
   | Name | `logiflow-api`, or with your name if it is taken |
   | Language | Node |
   | Branch | `main` |
   | Region | Singapore, the same as the database |
   | Root Directory | leave empty |
   | Build Command | `npm ci --include=dev && npm run build -w apps/api` |
   | Start Command | `node apps/api/dist/server.js` |
   | Instance Type | **Free** |
   | Health Check Path | `/api/health` |

   `--include=dev` is needed because `NODE_ENV=production` would otherwise leave out TypeScript, and the build would fail.
3. Environment variables:

   | Name | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `MONGODB_URI` | from C1 |
   | `JWT_ACCESS_SECRET` | a new random secret |
   | `ACCESS_TOKEN_TTL_MINUTES` | `15` |
   | `REFRESH_TOKEN_TTL_DAYS` | `7` |
   | `FRONTEND_ORIGIN` | `https://YOUR-PROJECT.vercel.app`, corrected in part D |
   | `TRUST_PROXY_HOPS` | `2`, checked in part D |
   | `LOG_LEVEL` | `info` |
   | `MONGOMS_DISABLE_POSTINSTALL` | `1`, so that the build does not download a test database |

   Do not set `PORT`. Render does this.
4. Under Settings, Build Filters, add the included paths `apps/api/**`, `package.json` and `package-lock.json`. Then a change to the web app does not use build minutes. You have 500 a month.
5. Deploy. The service cannot reach the database yet, so the health check shows `"database": "down"` or the start fails. That is expected at this point.
6. On the page of the service: Connect, Outbound. Copy the IP ranges and add each one in Atlas under Network Access. If your free service shows none, allow `0.0.0.0/0`. Then only the password protects the database, so make it long and random.
7. Manual Deploy, Deploy latest commit. Open `https://YOUR-API.onrender.com/api/health`. It must show `"database": "up"`.

Do not add a payment method to Render. Without one, a service is paused at the limit and nothing can be charged.

### C3. Seed the live database

Render's free plan has no shell, so this runs on your computer.

1. Fill in `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `DEMO_PASSWORD` in `.env`.
2. Run the seed once with the live address. On macOS and Linux:

   ```bash
   MONGODB_URI="mongodb+srv://..." npm run seed
   ```

   In Windows PowerShell:

   ```powershell
   $env:MONGODB_URI="mongodb+srv://..."; npm run seed; Remove-Item Env:MONGODB_URI
   ```

Do not write the live address into `.env`. Otherwise your next local reset deletes the live data.

## Part D: Web app on Vercel

1. In `apps/web/vercel.json`, replace `YOUR-API` with the name of your Render service. Commit and push.
2. Vercel: Add New, Project, choose the repository.

   | Setting | Value |
   |---|---|
   | Framework Preset | Vite |
   | Root Directory | `apps/web` |
   | Build and Output | leave the defaults |
   | `VITE_DEMO_MODE` | `true` |
   | `VITE_DEMO_PASSWORD` | your `DEMO_PASSWORD` |
   | `MONGOMS_DISABLE_POSTINSTALL` | `1` |

   Vercel installs the packages from the root of the repository, because it finds the workspaces there. Node.js version: 24, under Settings, General.
3. Deploy. Copy the production address.
4. On Render, set `FRONTEND_ORIGIN` to exactly this address: with `https://`, without `/` at the end. Save, and the service restarts.
5. Check from your computer:

   ```bash
   npm run smoke -- https://YOUR-PROJECT.vercel.app
   ```

6. **Check the proxy setting.** Open the site on your phone with mobile data and sign in with a wrong password. In the Render logs, the IP address of this request must be the one that a "what is my IP" page shows on the phone. If it is another one, change `TRUST_PROXY_HOPS` to `1` or `3` and check again. Write the right value in `PROGRESS.md`.
7. **Check Safari.** On an iPhone or Mac: sign in, close the tab, open the site again. You must still be signed in. On an iPhone, "Prevent Cross-Site Tracking" is normally on, and it should stay on for this check.
8. **Check the sleep.** Leave the site alone for 20 minutes and open it again. The waking message appears, and the page then loads without a reload.
9. Make one full journey: book as customer, assign as admin, three steps as driver.

Login works only on the production address, not on Vercel's preview addresses. This is intended.

## Part E: Redis and email (Version 2)

### E1. Key Value on Render

1. New, Key Value. Name `logiflow-redis`, region the same as the API, **Maxmemory Policy: `noeviction`**, instance type **Free**.
2. Only one free instance is allowed per workspace. If you already have one from another project, use it. The prefix `logiflow` keeps the keys apart. Check that its policy is also `noeviction`.
3. Copy the **internal** URL. Nothing outside Render needs access, so leave external connections closed.

### E2. Resend

1. Sign up with the email address that should receive the real emails. Without your own domain, Resend delivers only to this address.
2. Create an API key with "Sending access". It is shown once.

### E3. Variables

Add these to the web service on Render:

| Name | Value |
|---|---|
| `REDIS_URL` | the internal URL |
| `BULLMQ_PREFIX` | `logiflow` |
| `RUN_WORKER_IN_API` | `true` |
| `OUTBOX_SWEEP_SECONDS` | `60` |
| `EMAIL_MAX_ATTEMPTS` | `5` |
| `RESEND_API_KEY` | from E2 |
| `EMAIL_FROM` | `LogiFlow <onboarding@resend.dev>` |
| `REAL_EMAIL_TO` | the address of your Resend account |

### E4. Check

1. `/api/health` shows `"queue": "up"` and `"worker": "running"`.
2. Register on the live site with the address from `REAL_EMAIL_TO` and book a shipment. The email arrives. Look in the spam folder too.
3. Book with the demo customer. The email appears only in "Sent emails", marked "Demo, not delivered".
4. Restart the Key Value instance on Render, book again, and check that the email still appears within about 2 minutes.
5. Run the seed again to add the demo notifications. For that, use the reset from part F.

### E5. CI

Nothing to set up. The file `.github/workflows/ci.yml` runs on each push. It needs no secrets, because it uses its own database and no real email.

## Part F: Looking after the live site

| When | What |
|---|---|
| Every 2 weeks | Open the site and sign in once. Atlas pauses a free cluster after 30 days without a connection |
| Before an interview, the day before | Reset the demo data, see below. Then the dates are fresh |
| Before an interview, 5 minutes before | Open the site, so that it is awake |
| Once a month | Look at the usage pages of Render (750 hours, 5 GB, 500 build minutes) and Vercel |

**Reset the live demo data.** This deletes **everything** in the live database, also accounts that visitors created, and then creates the demo data again:

```bash
MONGODB_URI="mongodb+srv://..." npm run seed:reset -- --confirm logiflow
```

**Real addresses:** if visitors entered real personal details in spite of the warning, a reset removes them.

## Part G: When something does not work

| Problem | Likely cause and solution |
|---|---|
| "Transaction numbers are only allowed on a replica set member or mongos" | The local database is not a replica set. Use the Docker setup, and `?replicaSet=rs0` in the address. If another MongoDB runs on port 27017, stop it |
| `docker compose up --wait` does not finish | `docker compose logs mongo`. If the data is damaged, `docker compose down -v` starts again without local data |
| `querySrv ECONNREFUSED` with Atlas on your computer | Your internet provider's DNS does not answer this kind of request. Set the DNS server of your computer to `8.8.8.8` or `1.1.1.1` |
| Atlas: connection timeout | The IP address is not in Network Access, or the cluster is paused. A paused cluster has a "Resume" button in Atlas |
| "not authorized on logiflow to execute command collMod" | The database user does not have the role `dbAdmin` |
| Render: `tsc: not found` | `--include=dev` is missing in the build command |
| Render build is slow or fails while downloading MongoDB | A package for the tests downloads a database when it is installed. Set `MONGOMS_DISABLE_POSTINSTALL` to `1` on Render and Vercel |
| Signed out after each reload | Look at `POST /api/auth/refresh` in the browser. `ORIGIN_NOT_ALLOWED`: `FRONTEND_ORIGIN` is not exactly your address. No cookie sent: the site is calling `onrender.com` directly and not `/api` |
| The site shows HTML in place of data | In `vercel.json`, the rule for `/api` must be before the rule for `/index.html` |
| Emails stay `PENDING` | Look at `/api/health`. `queue: down`: `REDIS_URL` is wrong or in another region. `worker: off`: `RUN_WORKER_IN_API` is not `true` |
| Resend answers 403 | `REAL_EMAIL_TO` is not the address of your Resend account |
| Render asks for a card | First ask Render support to verify the account in another way. If that does not work, do not choose a paid plan. The API is a normal Node.js process, so another free host can run it with the same variables. Check its current limits first, and that it does not need a card either |
