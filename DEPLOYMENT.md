# Deployment Guide — YATICORP LMS

Three deployable units, all from this one repo (plus the Yaticorp X3 website in `ai-passport/`; see section 3 for serving everything from one address):

| Service | Directory | Typical host | Build | Start |
|---|---|---|---|---|
| API | `yaticorp-lms-server` | Railway / Render | none | `npm start` |
| Student web | `yaticorp-lms-student` | Vercel | `npm run build` → `dist` | static |
| Admin web | `yaticorp-lms-admin` | Vercel | `npm run build` → `dist` | static |

Node **≥ 20.19** is required (Mongoose 9 and Vite 7). Each `package.json`
declares `engines`, so most hosts will pick a correct version automatically.

Deploy the **API first** — you need its public URL before building the web apps.

---

## 1. API server

Root directory: `yaticorp-lms-server`. No build step; start command `npm start`.
It listens on `process.env.PORT` and binds `0.0.0.0`, so platform port
injection works as-is. `trust proxy` is already enabled for correct rate
limiting behind a proxy.

The Node version is pinned to the 22 LTS line in
[`railpack.json`](yaticorp-lms-server/railpack.json), so every build installs
the same runtime rather than whatever release is newest that day. Change it
there, not in `engines`, when the time comes to move up.

> **Build failed with no error after the build plan?** That is the builder,
> not the code: nothing in this folder has to change for it to happen. Redeploy
> the same commit once. If it fails again, open the build logs and read the
> last lines before the stop; they name the step (`npm ci`, image export) that
> died.

Set every variable from [`.env.example`](yaticorp-lms-server/.env.example) in
the host's environment settings. `.env` is intentionally not committed.

The must-get-right ones:

- **`MONGO_URI`** — include the database name at the end (`.../yati_lms`).
  A name that doesn't exist is created silently and empty, and then *every*
  login fails with "invalid credentials" and no error appears in the logs.
- **`JWT_SECRET`** — changing it logs every user out.
- **`FRONTEND_URL` / `ADMIN_URL` / `ALLOWED_ORIGINS`** — the deployed web app
  URLs, no trailing slash. Wrong values mean the browser is refused on every
  API call while curl still works, which is a confusing way to lose an hour.
- **`SYNC_API_KEY`** — see the security section below.

Health check: `GET /` returns `200` with a plain-text banner. On boot the log
prints the CORS allowlist and `LMS MongoDB Connected: <host>` — check both
after any deploy.

## 2. Web apps (Vercel)

For each app, set the project's **Root Directory** to `yaticorp-lms-admin` or
`yaticorp-lms-student`. Framework preset: Vite. Build `npm run build`, output
`dist`. `vercel.json` already rewrites all routes to `index.html`, which
client-side routing needs.

Set **`VITE_API_URL`** to `https://<your-api-host>/api` — including the `/api`
suffix.

> Vite inlines this at **build** time, not run time. Changing the variable
> requires a **redeploy**; restarting does nothing. If it is unset, the app
> quietly falls back to `http://localhost:5000/api` and the deployed site is
> dead while looking perfectly fine in the build logs.

After deploying, add the resulting URLs to the server's `ALLOWED_ORIGINS` and
restart the API.

## 3. The combined website (one address for everything)

The Yaticorp X3 website (`ai-passport/`), the student app and the admin can be
served as **one site**. Sections 1 and 2 still work; this is a second way to
build the same apps.

| Address | What answers |
|---|---|
| `/`, `/checkout`, `/track`, `/gallery`, … | the X3 website (`ai-passport/frontend`) |
| `/login`, `/dashboard`, `/signup`, every other student page | the student app |
| `/admin` | the LMS admin (platform and organization panels) |
| `/yatiadmin` | the X3 orders console |
| `/api/*` | the X3 site's own server (`ai-passport/backend`) |

The LMS API stays where it is: both LMS apps call it at `VITE_API_URL`.

**What is different in this build** (`--mode site` in both Vite apps):

- The student Dashboard is `/dashboard`, because `/` is the website
  (`yaticorp-lms-student/src/utils/home.js`). Every other student address is
  unchanged, so printed QR codes and emailed links keep working.
- The admin lives under `/admin/`, and the student sign-in page links to it.
- No service worker: one at the root would answer the website's pages with the
  student app. The build ships a worker that removes any older one.
- `/privacy` and `/terms` exist in both the website and the student app. The
  website's are served.

**One admin, one sign-in.** A `superadmin` who signs in at `/admin` gets two
cards: **Order Details** (the orders console) and **Platform Admin**. Order
Details opens without a second password: the console sends the admin's LMS
sign-in to `POST /api/admin/sso`, and the X3 server asks the LMS API
(`GET /api/auth/admin/me`) whose it is. Only `superadmin` is let in. Every
other account goes straight to its own panel, and the Nepal office managers
still sign in on `/yatiadmin` itself.

**Local development**: `npm run dev` at the repo root, then open
`http://localhost:3000`. It needs both databases reachable (the LMS's
`MONGO_URI`, the X3 site's `MONGODB_URI`).

**Build**: `npm run build` at the repo root writes `site-dist/`.

**Hosting it**, either way:

- **Vercel**: one project with the repo root as Root Directory. The root
  `vercel.json` sets the install and build commands and the routing. Set
  `VITE_API_URL` and the X3 site's `VITE_*` variables on that project. Not
  yet tried on Vercel itself.
- **One Node server** (Railway, Render, a VPS): give the host the **repo
  root**, not a subfolder, so all three apps are there to build. It then runs:
  - install: `npm install` (its `postinstall` installs the website, both LMS
    web apps and the website's server)
  - build: `npm run build`
  - start: `npm start` (the X3 server; it serves the website and the two LMS
    apps from their `dist/` folders)

  Node 22.12 or newer. Set these on that service, or the site builds and then
  does not work in the browser:

  | Variable | Why |
  |---|---|
  | `VITE_API_URL` | The LMS API with `/api` at the end. Read at **build** time; without it both LMS apps call `http://localhost:5000/api` and every sign-in fails. |
  | `MONGODB_URI` | The X3 site's database. The server exits at start without it. |
  | `LMS_API_URL` | The LMS API again, for the shared admin sign-in. |
  | `NODE_ENV=production` and `TRUST_PROXY=1` | Together. `production` alone, behind the host's proxy, redirects every page to itself forever. |
  | everything else in `ai-passport/backend/.env.example` | Razorpay, WhatsApp, the site address, as on the X3 site's own host. |

**Settings to change when going live on one address**:

- X3 server: `LMS_API_URL=https://<lms-api-host>/api`. Without it the two
  admin sign-ins stay separate.
- LMS API: `FRONTEND_URL=https://<site>`, `ADMIN_URL=https://<site>/admin`,
  and `https://<site>` in `ALLOWED_ORIGINS`.
- Deploy the LMS API first: the shared sign-in needs its new
  `GET /api/auth/admin/me`.

---

## Security checklist before going live

- [ ] **Set `SYNC_API_KEY`.** `POST /api/sync/activate` creates active users
      with a caller-supplied password and enrolls them. While the key is unset
      the endpoint is **completely open** — the server logs a warning on every
      such request. Set it on the API host **and** make the main website send
      the same value as an `x-sync-key` header. Setting it in only one place
      breaks activations with a 401.
- [ ] **Change the admin password** from any temporary value, via
      Admin → Settings.
- [ ] **Rotate the MongoDB password** if it has ever been shared or committed.
- [ ] **Confirm activation-card status is what you intend.** Every `activated`
      card can be redeemed by whoever holds it. Cards printed but not yet
      distributed should not be `activated`.
- [ ] **Confirm the student app's gate.** `ACTIVATION_PENDING` in
      `yaticorp-lms-student/src/App.jsx` — while `true`, every signed-in route
      shows the activation notice and the dashboard, courses, community and
      profile are unreachable. Set it to `false` to open the app.

## Operational notes

- **Every server start deletes resolved tickets older than 3 days**
  (`server.js`, `cleanupResolvedTickets`), then repeats hourly. This runs on
  each deploy and restart.
- **Env changes need a process restart.** Editing `.env` has no effect on a
  running server, and `nodemon` does not watch `.env` — it only watches `.js`.
- **The database name is part of `MONGO_URI`.** Switching it points the app at
  a different dataset with different users, admins and cards.

## Rollback

Web apps: redeploy the previous deployment in Vercel. API: redeploy the
previous commit. Neither rolls back database changes — data migrations must be
reversed by hand.
