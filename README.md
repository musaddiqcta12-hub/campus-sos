# CampusSOS — 90-second campus emergency response

CampusSOS turns every floor QR poster into an emergency button. A reporter scans, taps one button, and the 3 nearest available trained volunteers get a live 20-second alert. The accepting volunteer gets the nearest first-aid kit and a route to the victim. If nobody responds, it escalates to the next 3 volunteers, then campus security and the ambulance contact.

Built as a hackathon-ready full-stack app: React + Vite + TypeScript + Tailwind PWA, Node + Express + Socket.IO, Prisma + SQLite (Postgres-ready), Leaflet + Esri Dark Gray canvas, Web Push and a mocked Twilio SMS outbox.

---

## 1. What works right now

- Anonymous reporter flow, no login: `/r/:zoneCode`
- Medical / fire / accident / harassment alerts with optional note
- 3 nearest volunteers via Haversine + floor penalty + load + training bonus
- Live Socket.IO alert screen with 20 s countdown, Accept / Decline
- Auto-escalation: wave 2 after 20 s, then security + ambulance SMS (mock by default)
- Accepting volunteer gets nearest kit, distance, ETA, Leaflet route and step-by-step instructions
- Reporter live status: helpers alerted → accepted → ETA → kit → resolved, with WebSocket + 3 s polling fallback
- Public emergency portal: pick building/floor/zone, send an alert, track recent requests on this device
- Volunteer HQ: 20 s alert countdown, availability, GPS/zone, response stats, full assignment history
- Security command console tabs: Live incidents, Volunteers, First-aid kits, Analytics, SMS & abuse
- Admin console: live map, incident list, assignments, indoor floor plan, resolve / false alarm / manual escalate, responder on/off duty
- First-aid kit inventory with OK / LOW / MISSING
- QR poster generator with print view and server-side PDF
- Response analytics vs the 9-minute (540 s) baseline
- Demo simulator: reset, move volunteers, fire test emergency, auto-accept, multi-tab quick logins
- Anti-spam: rate limit, dedupe, false-alarm block; privacy: zone-level location, no location history, hashed IPs
- EN / हिंदी / ಕನ್ನಡ language switch
- 10 unit tests + end-to-end smoke script

---

## The three role domains

### 1. Public reporter portal — no login
- Landing page has a **building → floor → zone** picker, so a person can send an alert even without scanning the poster.
- Emergency type, note, live status, kit distance, ETA, cancel, call security/112.
- **Recent requests** are stored on this device only, with a one-click clear; each card opens the live status.
- QR posters still open the same flow with the zone pre-filled.

### 2. Volunteer HQ — `/volunteer`
- On/off duty, zone or GPS location, Web Push, active-alert countdown.
- One tap into the alert → Accept/Decline → nearest kit route → Mark resolved.
- **Response stats:** accepted, resolved, average response.
- **Full assignment history:** accepted, declined, timed-out and cancelled alerts with incident status.
- Nav is volunteer-only: Home / Volunteer HQ / Report emergency.

### 3. Security command console — `/admin`
- Tabs: **Live incidents · Volunteers · First-aid kits · Analytics · SMS & abuse**.
- Live incident map, floor plan, assignment waves, resolve/false alarm/manual escalate.
- Security can put responders **on/off duty** directly.
- Kit status management, daily/p50/p90 analytics, escalation SMS outbox, blocked reporters with unblock.
- Separate **QR poster generator** at `/admin/qr`.

---

## 2. Quick start

**Requirements:** Node.js 20+ and npm.

```bash
cd ~/campus-sos
npm install
npm run db:push
npm run db:seed
npm run dev
```

Open:

| App | URL |
|---|---|
| Reporter (demo QR zone) | http://localhost:5173/r/ENG-F2-Z3 |
| Volunteer login | http://localhost:5173/volunteer/login |
| Admin / security login | http://localhost:5173/admin/login |
| API health | http://localhost:4000/api/health |

### Demo credentials

| Role | Email | Password |
|---|---|---|
| Admin | `admin@campus.edu` | `Admin@123` |
| Security | `security1@campus.edu` | `Security@123` |
| Volunteers 1–20 | `volunteer1@campus.edu` … `volunteer20@campus.edu` | `Volunteer@123` |

Volunteers 1–3 are seeded near **ENG-F2-Z3** specifically so the live demo is deterministic. Security accounts start off duty; they can be toggled on in the admin console.

---

## 3. Architecture

```mermaid
flowchart LR
  QR[QR poster /r/ENG-F2-Z3] --> R[Reporter PWA]
  R --> API[Express REST API]
  V[Volunteer PWA] <--> WS[Socket.IO]
  A[Admin PWA] <--> WS
  API --> M[Matching engine]
  API --> DB[(SQLite / PostgreSQL)]
  M --> DB
  S[Escalation sweeper 1s] --> M
  S --> SMS[SMS outbox / Twilio]
  S --> PUSH[Web Push VAPID]
  PUSH --> V
  WS --> DB
```

**Incident state machine**

```text
OPEN → ALERTING → ACCEPTED → RESOLVED
         │
         ├─ 20s timeout → wave 2 (next 3)
         └─ wave 2 timeout / all declined / no candidates
                → ESCALATED (security + ambulance SMS)
                      └─ late accept → ACCEPTED

OPEN / ALERTING / ESCALATED → CANCELLED (reporter)
```

**Matching score**

```text
score = Haversine(volunteer, zone)
      + floorPenalty (same 0m, ±1 60m, ±2 120m, then +40m/floor)
      + staleness (5m per minute, max 75m)
      + load (25m per active assignment)
      - training bonus (CPR 40m, First Aid 20m)
```

**Timing:** wave size 3, 20 s per wave, 2 volunteer waves, then security + ambulance. Override in `.env` for rehearsal (`WAVE_TIMEOUT_MS=8000`).

---

## 4. Project structure

```text
campus-sos/
├── apps/server/
│   ├── prisma/schema.prisma      # 10 models
│   ├── prisma/seed.ts            # 3 buildings, 32 zones, 20 volunteers, 10 kits
│   ├── src/services/incidents.ts # create/dispatch/accept/decline/escalate/reset
│   ├── src/lib/matching.ts       # volunteer ranking + kit selection
│   ├── src/lib/escalation.ts     # sweeper + pure policy function
│   ├── src/lib/qr.ts             # QR + PDF posters
│   ├── src/routes.ts             # REST API
│   ├── src/sockets.ts            # Socket.IO auth + rooms
│   └── src/index.ts              # Express + Socket.IO + sweeper
├── apps/web/
│   ├── src/pages/                # reporter, status, volunteer, admin, QR
│   ├── src/components/           # map, floor plan, countdown, shell
│   ├── src/lib/                  # api, socket, i18n, push
│   ├── public/sw.js              # service worker (push + offline shell)
│   └── public/manifest.webmanifest
├── scripts/smoke.mjs             # end-to-end API smoke test
├── docker-compose.yml
├── docs/PITCH.md                 # 5-min pitch, slides, Q&A, demo day
└── README.md
```

---

## 5. Demo in 3 minutes

**Before the judges arrive**

```bash
npm run db:seed     # clean slate + demo positions
npm run dev
```

Open 4 browser tabs:

1. **Admin** → http://localhost:5173/admin/login → click **Campus Admin**
2. **Volunteer 1** → http://localhost:5173/volunteer/login?as=volunteer1@campus.edu
3. **Volunteer 2** → http://localhost:5173/volunteer/login?as=volunteer2@campus.edu
4. **Reporter** → http://localhost:5173/r/ENG-F2-Z3

> Auth is kept in `sessionStorage`, so every tab can be signed in as a different person. Do not use the same tab for two roles.

**Live run**

1. On the admin console press **Reset demo** (puts volunteers 1–3 on ENG Floor 2 and clears old alerts).
2. In the reporter tab pick **Medical**, add “Student collapsed near Lab 204”, press **Send emergency alert**.
3. Volunteer tabs ring/navigate instantly to the alert. Press **Accept & respond** in Volunteer 1 within 20 s.
4. Reporter tab flips to **Responder on the way · ETA 60 s**; admin map shows the incident and responder.
5. Volunteer 1 sees the route: **Kit · 40 m**, map, “Pick up kit → reach victim”, **Mark resolved**.
6. Back on admin: show the floor plan, assignment waves, kit inventory, analytics (response seconds vs 540 s baseline).
7. Open **QR posters** → pick building/floor → **Download PDF** / **Print**.

**If Wi-Fi or a tab misbehaves**

- Admin → **Auto-accept demo** fires an alert and accepts it server-side after 3.5 s.
- Reporter status page polls every 3 s even if WebSockets drop.
- SMS is always written to `SmsOutbox` and logged as `[sms:mock]`, so escalation is visible without Twilio.

**Escalation proof (optional, 40 s)**

1. Admin → pick a zone with no open volunteer tab → **Fire test emergency**.
2. After 20 s the console shows wave 2. After another 20 s the status becomes **ESCALATED** and two mock SMS rows are written.
3. Keep this for Q&A; don’t make judges wait for it in the main demo.

---

## 6. Tests

```bash
npm test          # 10 unit tests: matching, floor penalty, kit choice, escalation policy, QR URLs
npm run smoke     # requires npm run dev in another terminal
```

Smoke test proves: health → admin login → zone lookup → anonymous incident creation → 3 volunteers alerted → reporter status → admin overview → accept → ETA.

---

## 7. Environment variables

`apps/server/.env` (already included)

```env
PORT=4000
DATABASE_URL="file:./dev.db"
JWT_SECRET="change-me"
WEB_ORIGIN="http://localhost:5173"
PUBLIC_WEB_URL="http://localhost:5173"   # used inside QR codes
IP_HASH_SALT="change-me"
DEMO_MODE=true
WAVE_SIZE=3
WAVE_TIMEOUT_MS=20000
MAX_WAVES=2
SECURITY_PHONE="+919000000001"
AMBULANCE_PHONE="+919000000002"
VAPID_PUBLIC_KEY=""
VAPID_PRIVATE_KEY=""
VAPID_SUBJECT="mailto:security@campus.edu"
# Optional. Defaults to apps/server/data/vapid.json (persists across restarts)
VAPID_KEY_FILE=""
TWILIO_ACCOUNT_SID=""
TWILIO_AUTH_TOKEN=""
TWILIO_FROM=""
SERVE_WEB=false
```

- Leave VAPID keys blank for the demo: the API generates ephemeral keys and exposes the public key at `/api/push/public-key`.
- For production, generate stable keys: `npx web-push generate-vapid-keys` and paste both into `.env`.
- To use real SMS, add Twilio credentials and a verified `TWILIO_FROM`; otherwise every message is written to `SmsOutbox` and logged as a mock.
- **QR codes use `PUBLIC_WEB_URL`.** If you demo from another machine, set it to `http://YOUR-LAN-IP:5173`.

---

## 8. Deployment

### Docker Compose (one command)

```bash
docker compose up --build
```

Open **http://localhost:8080**. The API runs on `:4000`; Nginx proxies `/api` and `/socket.io`.

### Vercel (frontend) + Render (API)

**API on Render**

1. New Web Service → repo root.
2. Build: `npm install && npm run build -w apps/server`
3. Start: `npm run start -w apps/server`
4. Add env vars from the table above; set `WEB_ORIGIN=https://your-web.vercel.app` and `PUBLIC_WEB_URL=https://your-web.vercel.app`.
5. Set a **32+ character** `JWT_SECRET` (production mode refuses the default), set `DEMO_MODE=false`, and replace the placeholder security/ambulance phone numbers. The API will warn if any of these are still localhost/demo values.

**Web on Vercel**

1. New Project → root directory `apps/web`.
2. Build command `npm run build`, output `dist`.
3. Env: `VITE_API_URL=https://your-api.onrender.com`.

### PostgreSQL

1. Set `apps/server/prisma/schema.prisma` → `provider = "postgresql"`.
2. Set `DATABASE_URL` to your Neon/Supabase/Railway URL.
3. Run `npm run db:push && npm run db:seed`.

SQLite is intentional for the demo; the schema uses no enums/arrays/JSON so the Postgres switch is one line.

---

## 9. Troubleshooting

| Symptom | Fix |
|---|---|
| `npm: command not found` | Install Node 20+ (`brew install node` or nvm). |
| Prisma client missing / `@prisma/client did not initialize` | `npm run db:push` (regenerates the client). |
| SQLite “database is locked” | Stop dev servers, remove `apps/server/prisma/dev.db-journal`, restart. |
| Login works but every tab becomes admin | Auth is per-tab in `sessionStorage`. Open a fresh tab, or clear the tab’s session. |
| Volunteer tab does not ring | Check the tab is **On duty**, the volunteer is one of the 3 nearest, and the socket shows no console error. Use **Auto-accept demo** as a fallback. |
| Push notifications do nothing | Push requires `localhost` or HTTPS, notification permission, and stable VAPID keys. The live socket is the primary channel. |
| QR PDF opens `localhost` links | Open the admin console on your LAN IP or HTTPS and regenerate; the QR page now shows the base URL and warns when it is localhost. `PUBLIC_WEB_URL` is the fallback. |
| No escalation after 20 s | Ensure the API process is running (the sweeper is inside it) and incident status is `ALERTING`. |
| Port already in use | `lsof -i :4000` / `:5173`, kill the old process, or change `PORT` and the Vite proxy. |
| Demo data is messy | `npm run db:seed` or admin → **Reset demo**. |
| Incremental demo state stuck | Admin → **Reset demo** clears incidents, assignments, SMS, audit and rate limits, and restores volunteer positions. |

---

## 10. Privacy, abuse and scale notes

- Reporters are anonymous; incident capability tokens are 32-byte random values stored only as SHA-256 hashes.
- Multiple bystanders reporting the same zone + type within 2 minutes now join **one incident** and receive their own scoped token instead of triggering another volunteer wave.
- Reporter IPs are stored only as `sha256(ip + salt)` for rate limiting and abuse blocking.
- The reporter rate limit is enforced from the database, so restarting the API no longer resets it.
- Volunteer location is a single last-known point. It is erased when the volunteer goes off duty and after 24 h without a heartbeat. There is no location-history table.
- A 30-day retention job deletes resolved/cancelled incidents (with assignments, access tokens, SMS and audit rows); inactive reporter stats are deleted after 180 days.
- Reporter sees first name + training only, never a phone number or volunteer coordinates.
- Three false alarms in 24 h blocks the reporter until an admin unblocks. SMS escalation rows and blocked reporters are visible in the admin console.
- Production mode requires a 32+ character `JWT_SECRET`, enables a CSP, HSTS, `Referrer-Policy: strict-origin-when-cross-origin`, and restricts Socket.IO/CORS to `WEB_ORIGIN`.
- Login attempts are rate-limited per IP and per email; missing accounts still perform a dummy bcrypt comparison to avoid user enumeration.
- Privileged requests re-check the user's role from the database, so a demoted admin loses access immediately.
- VAPID keys are persisted to `apps/server/data/vapid.json` (gitignored), so push subscriptions survive restarts.

**Still external / operational:** real Twilio sender and phone numbers, MFA/SSO, BLE/Wi-Fi indoor positioning, a managed Postgres + Redis deployment, legal/clinical review and a 24/7 on-call process. See [`docs/LIMITATIONS.md`](docs/LIMITATIONS.md).

**Scale path:** Postgres + Socket.IO Redis adapter + BullMQ delayed jobs + PostGIS/geohash candidate prefilter + CDN-hosted tiles/posters. The escalation sweeper now claims a 5-second lease per incident so two API instances cannot dispatch the same wave twice.

---

## 11. Screenshots

Actual captures from the running demo:

**Reporter — accepted, live ETA and kit distance**

![Reporter status](docs/screenshots/01-reporter-status.jpg)

**Volunteer — kit + victim route**

![Volunteer route](docs/screenshots/02-volunteer-route.jpg)

**Campus security console — live incident + response analytics**

![Admin console](docs/screenshots/03-admin-console.jpg)

**QR poster generator — printable PDF**

![QR posters](docs/screenshots/04-qr-posters.jpg)

---

## 12. Why this wins

1. **Campus-level, floor-level, volunteer-based** — not a generic 112 clone.
2. **90 seconds, measured** — response time is displayed and compared with the 9-minute baseline.
3. **No install, no login for the victim** — QR → one tap. The lowest possible friction in an emergency.
4. **Closed loop** — alert → accept → kit → victim → resolve, not just a notification.
5. **Works when the demo fails** — socket plus polling, push plus in-app, mock SMS always visible, auto-accept fallback.

See **`docs/PITCH.md`** for the 5-minute script, 10-slide deck, demo-day checklist and judge Q&A.
