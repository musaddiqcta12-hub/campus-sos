# CampusSOS — Limitations and residual risks

This is a hackathon-grade campus response tool, not a certified emergency dispatch
system. The engineering pass below fixes the code-level risks; the remaining
items need external accounts, hardware, policy decisions or a production
platform.

## Fixed in the current codebase

- QR posters no longer silently point at `localhost`: the admin console passes
  its own origin to the QR/PDF generator and warns when that origin is localhost.
- Campus-wide duplicate incident merge (same zone + type within 2 minutes) with a
  separate capability token for each reporter.
- Reporter rate limit is stored in the database, so an API restart no longer
  resets it.
- Login rate limiting per IP and per email, with dummy bcrypt comparison for
  unknown accounts and `Retry-After` responses.
- Privileged REST and Socket.IO access re-checks the user's current role in the
  database instead of trusting the JWT snapshot.
- Production startup refuses a weak/default JWT secret.
- Production CSP, HSTS, `Referrer-Policy: strict-origin-when-cross-origin`, and CORS/Socket.IO
  restricted to `WEB_ORIGIN`.
- Incident capability token is removed from the visible URL after the status page
  loads.
- Volunteer coordinates are erased when going off duty and after 24 hours
  without a heartbeat; going off duty is blocked while an alert is active.
- Retention job: resolved/cancelled incidents after 30 days, inactive reporter
  stats after 180 days.
- VAPID keys are generated once and persisted, so push subscriptions survive
  restarts.
- Escalation sweeper claims a 5-second per-incident lease, preventing two API
  instances from dispatching the same wave.
- `SmsOutbox` and blocked reporters are visible in the admin console.
- Seed script removes obsolete buildings/zones/kits instead of only upserting
  over them.
- PWA ships 192/512 PNG icons and an Apple touch icon.
- Role-based portals: public zone picker + recent request tracking, Volunteer HQ
  with stats/history, and a tabbed security command console.
- Volunteers can only go off duty after their active alert is resolved/declined;
  security can toggle responders on/off duty.
- CI workflow runs install, Prisma push, seed, unit tests and both builds.
- Privacy/emergency-limits page at `/privacy` and an explicit “not a replacement
  for 112” notice.

## Requires external work (not fixable in code alone)

| Item | Why it remains | What is needed |
|---|---|---|
| Real SMS/ambulance escalation | Mock by default | Twilio (or local SMS gateway) credentials, verified sender, real 24/7 numbers |
| MFA / campus SSO | No identity provider | Google Workspace/Entra/Keycloak integration, MFA policy |
| Background volunteer location | Web browsers throttle background geolocation | Native app or BLE/Wi-Fi anchors |
| Indoor floor-level accuracy | No indoor positioning hardware | BLE beacons, Wi-Fi RTT, or surveyed zone maps |
| High availability | SQLite + one API instance | Managed Postgres, Redis, BullMQ, multiple API replicas |
| Legal/clinical safety | No clinical review or insurance | Campus security, medical director, legal counsel, disclaimers/insurance |
| WCAG certification | Not externally audited | Accessibility audit and remediation |
| 24/7 on-call process | Software cannot staff it | Security roster, escalation phone tree, ambulance agreement |
| Map tile SLA | Esri Dark Gray + OpenStreetMap demo tiles | Paid tile provider or self-hosted tiles for scale |
| Data-processing agreements | No campus contract | DPA/privacy policy, consent and retention agreement |

## Residual technical limitations

- **20-second accept window** is intentional but short for a real human. Set
  `WAVE_TIMEOUT_MS=40000` for a live demo; a production campus may prefer 30–45 s.
- **ETA is straight-line** distance plus floor penalty, not live indoor routing.
- **Campus-wide dedupe** can merge two genuinely different emergencies of the
  same type in the same zone within 2 minutes. A “different emergency” override
  is a future feature.
- **Login throttling is in-memory** and single-instance. The incident rate limit
  is database-backed; move login throttling to Redis for multi-instance.
- **SQLite** is still the default; switch the Prisma provider to PostgreSQL for
  production and add migration history.
- **SMS is mock** unless Twilio env vars are set. Check the admin console’s
  Escalation SMS panel — a `MOCK` row is not a real emergency notification.
- **Push on iOS** requires an installed PWA (16.4+) and notification permission.
  The live socket remains the primary channel.
- **QR scanning is not geofenced**: a photographed poster can be scanned from
  anywhere.
- **Recent request tokens** for the public portal are stored in this browser’s
  `localStorage` so the user can track them; the page offers a clear-history
  button. Anyone with device access could see them.
- **Admin and security share the same console permissions**; there is no
  per-action RBAC split (e.g. security cannot be blocked from QR generation).
- **Volunteer training is self-declared**; there is no certification verification
  or expiry.
- **Harassment/fire/medical** share one matching pool; no specialist responder
  selection or female-responder preference.
- **No two-way chat, photo, arrival confirmation or handoff checklist**.
- **No drill mode**: test incidents count in analytics. Use **Reset demo** after
  a rehearsal.
- **No E2E browser tests in CI**; the smoke script is manual because it needs a
  running API.
- **Docker Compose seeds on every API start**, which wipes incidents. Change the
  container command for a persistent environment.
