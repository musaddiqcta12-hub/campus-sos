# CampusSOS — Pitch, Demo Day & Judge Q&A

## 1. Five-minute pitch script

**0:00–0:25 — Hook**

> “It’s 2:14 PM. A student collapses outside Lab 204. Someone calls for help. People look around. Nobody knows who is trained, where the first-aid kit is, or which security guard is closest. Nine minutes later, an ambulance arrives. Those nine minutes are the gap we built CampusSOS to close.”

**0:25–1:10 — Problem**

- Campus emergencies are location problems, not information problems. The victim cannot type an address.
- Generic emergency apps stop at “alert sent”. No floor, no zone, no trained volunteer, no kit, no ownership.
- Campus security has no live picture of who can help and where equipment is.
- The average response today is ~9 minutes. Our target is **under 90 seconds**.

**1:10–1:35 — Solution**

> “Every floor gets a QR poster. Scan it — no app, no login. Tap one button: medical, fire, accident or harassment. CampusSOS instantly finds the 3 nearest available trained volunteers using their last known location and the QR zone. They get a live 20-second alert. The first to accept gets the closest first-aid kit and a route to the victim. If nobody accepts, it escalates to the next 3, then to campus security and the ambulance contact.”

**1:35–3:35 — Live demo (do not narrate every click)**

1. Reporter scans ENG Floor 2 North Lab. Taps **Medical**. Sends.
2. Three volunteer tabs receive the alert. One accepts in under 20 s.
3. Reporter screen: *3 helpers alerted → 1 accepted → ETA 60 s → Kit · 40 m*.
4. Volunteer screen: map, kit, victim, steps, **Mark resolved**.
5. Admin screen: live map, floor plan, assignments, kit inventory, analytics — **11 s average vs 540 s baseline**.
6. QR page: generate/print the poster PDF.

**3:35–4:15 — How it works**

> “React PWA on the front, Express + Socket.IO behind it, Prisma + Postgres/SQLite. The matcher is Haversine distance plus a floor penalty, current workload and a training bonus — no paid maps API. A 1-second sweeper owns escalation, so timers survive restarts. The QR poster is the only hardware we need.”

**4:15–4:45 — Why it wins / differentiators**

- **Floor-level**: the QR knows the building, floor and zone. No typing.
- **Closed loop**: alert → accept → kit → victim → resolve, with a measured response time.
- **Trust and safety**: location only shared during an incident; reporter IPs hashed; false-alarm blocking; rate limits.
- **Failure-proof demo**: socket + polling, push + in-app, SMS mock always visible, auto-accept fallback.
- **Inclusive**: English, Hindi, Kannada; large tap targets; high-contrast emergency theme.
- **Scales**: same schema on SQLite/Postgres; Redis + BullMQ path documented.

**4:45–5:00 — Ask**

> “We need one building and one week to prove it. Ten QR posters, twenty volunteers, and a response-time dashboard. If we hit under 90 seconds, we roll it across campus — and then every campus in the country.”

---

## 2. Ten-slide deck outline

1. **Title** — CampusSOS. 90 seconds. One scan.
2. **The 9-minute gap** — a collapsed student, a crowd, no floor-level help.
3. **Why existing tools fail** — generic alerts, no zone, no volunteers, no kit, no accountability.
4. **The product** — QR → tap type → 3 nearest volunteers → accept → kit → victim → escalate.
5. **Live demo** — one screenshot: reporter status, volunteer route, admin map.
6. **How matching works** — Haversine + floor penalty + load + training; 3 nearest; 20 s waves.
7. **Escalation** — wave 1 → wave 2 → security + ambulance SMS; restart-safe sweeper.
8. **Trust by design** — anonymous reporter, hashed IPs, no location history, false-alarm block, language switch.
9. **Admin value** — live map, kit inventory, QR PDFs, response analytics vs 540 s baseline.
10. **Traction plan / ask** — pilot 1 building, 20 volunteers, 10 kits, <90 s target; then campus-wide.

**Design notes:** dark red/black, one accent colour, large type, no walls of text. Put the live product on slides 5 and 9; keep the rest to one idea each.

---

## 3. Demo-day walkthrough

### 10 minutes before

```bash
cd ~/campus-sos
npm run db:seed
npm run dev
```

Tabs, in this order:

1. Admin — `http://localhost:5173/admin/login` → **Campus Admin**
2. Volunteer 1 — `http://localhost:5173/volunteer/login?as=volunteer1@campus.edu`
3. Volunteer 2 — `http://localhost:5173/volunteer/login?as=volunteer2@campus.edu`
4. Reporter — `http://localhost:5173/r/ENG-F2-Z3`
5. QR posters — open from admin header

Checklist:

- [ ] Admin console shows **14 available volunteers**, 10/10 kits.
- [ ] Volunteer tabs say **Ready to respond**.
- [ ] Admin → **Reset demo** (places volunteers 1–3 on ENG Floor 2).
- [ ] Volume up for the live socket / push.
- [ ] If presenting on a projector, zoom browser to 110–125%.
- [ ] Keep a terminal ready with `npm run db:seed` as the emergency reset.

### The 3-minute run

| Time | Action | What judges see |
|---|---|---|
| 0:00 | Reporter taps Medical, sends | Zone attached automatically |
| 0:10 | Volunteer tab rings, accept | 20 s countdown, location + distance |
| 0:25 | Reporter screen updates | 3 alerted → accepted → ETA |
| 0:40 | Volunteer route | Kit · 48 m, map, steps |
| 1:10 | Mark resolved | Reporter “Help has arrived”, response time |
| 1:25 | Admin console | Live map, floor plan, assignments |
| 2:00 | Analytics | 11 s vs 540 s baseline, 98 % faster |
| 2:20 | QR posters → PDF | One poster per zone, printable |

### Fallbacks (say nothing, just click)

- **Volunteer tab does not ring** → admin **Auto-accept demo** (server accepts after 3.5 s).
- **Socket drops** → reporter polls every 3 s; refresh the tab once.
- **Push permission blocked** → in-app socket alert is the primary channel.
- **No internet for tiles** → map still shows markers on the dark canvas; route and distances are server-side.
- **Everything is slow** → `npm run db:seed`, restart `npm run dev`, reset demo.

### If a judge asks to see escalation

Fire an alert at a zone with no open volunteer tab, do not accept, and keep talking for 40 seconds. The admin console moves to wave 2 at 20 s and **ESCALATED** at 40 s. The SMS rows are visible in the database (`SmsOutbox`) and logged in the API terminal as `[sms:mock]`.

---

## 4. Likely judge Q&A

**Q: Is this just another emergency app?**
A: No. Generic apps broadcast. We resolve the three hard parts of a campus emergency: exact indoor location (QR zone), the nearest *available trained* person (matching), and the nearest equipment (kit route). Then we close the loop with acceptance, ETA and resolution.

**Q: How do you know the volunteer is actually nearby?**
A: Their last known location, updated by browser geolocation or zone selection while on duty. We add a floor penalty, a staleness penalty and current workload. For the demo, positions are seeded; in production we would add BLE/Wi-Fi anchors for indoor accuracy.

**Q: What if nobody accepts?**
A: Wave 1 alerts the 3 nearest for 20 s. Wave 2 alerts the next 3. Then campus security and the ambulance contact get an SMS, and the incident is marked escalated. A late volunteer can still accept. The sweeper is restart-safe because the deadline lives in the database.

**Q: What if the reporter is faking it?**
A: Rate limit (3 per 10 min), duplicate suppression, a honeypot and minimum form dwell time, and a false-alarm counter. Three false alarms in 24 h blocks the reporter until an admin unblocks. Every incident has an audit trail.

**Q: Where is the victim’s location? Is this surveillance?**
A: We store the QR **zone**, not a continuous location trail. Volunteer location is a single last-known point used only while on duty. Reporter IPs are salted hashes. No location history table exists.

**Q: Do volunteers need to install an app?**
A: No. It is an installable PWA. Reporters need nothing at all. Volunteers can install it for reliable push, but the live socket works in a normal browser tab.

**Q: iOS push?**
A: iOS 16.4+ supports Web Push for installed PWAs; otherwise the in-app socket and SMS fallback cover it. Android and desktop work out of the box.

**Q: What happens with no internet?**
A: The reporter shell is cached. If the alert POST fails, the UI still offers tap-to-call security/112. Escalation SMS is server-side. For a full offline path we would add a native SMS deep link and a campus Wi-Fi fallback.

**Q: How is this different from calling 112?**
A: 112 is the last mile. CampusSOS is the first 90 seconds: a trained person on the same floor with a kit, while security and the ambulance are being notified. It complements, not replaces, emergency services.

**Q: What about privacy of the reporter?**
A: No account, no name, no phone required. The incident is accessible only through a random capability token, stored hashed server-side.

**Q: How do you prevent alert fatigue for volunteers?**
A: Only 3 people per wave, only available volunteers, only within the campus, with a load penalty so the same person is not pinged repeatedly. Declining is one tap and removes them from that incident.

**Q: What is the actual response-time metric?**
A: Time from incident creation to a volunteer accepting. The demo shows ~11 s. The 540 s baseline is the current campus average; analytics also show p50/p90 and resolution time. We are not claiming ambulance arrival in 90 s.

**Q: Does it scale beyond one campus?**
A: The schema already has buildings and zones; add a campus/tenant column and scope admin queries. Matching is O(volunteers) per incident, trivial at campus scale. For multi-campus, move timers to BullMQ, sockets to a Redis adapter, and candidate search to PostGIS/geohash.

**Q: Why SQLite?**
A: Zero-friction hackathon demo. The Prisma schema avoids SQLite-only features, so switching to Postgres is one line plus a `DATABASE_URL`. Production would be Postgres from day one.

**Q: What was the hardest part?**
A: Making escalation correct under races — accept vs timeout vs decline vs cancel. We used a per-incident async lock, conditional updates, and database deadlines instead of fragile `setTimeout`s.

**Q: What would you build with another 48 hours?**
A: Indoor positioning (BLE/Wi-Fi), a real Twilio number, volunteer training/certification expiry, drill mode for campuses, and a responder hand-off checklist with security.

**Q: How do you make money?**
A: Per-campus SaaS for security teams (dashboard, analytics, QR lifecycle, compliance reporting), with a free volunteer responder network. Hardware is just printed posters.

**Q: What is the one number that matters?**
A: Median acceptance time. If it is under 90 seconds and the kit arrives with the responder, we have changed the outcome.

---

## 5. Differentiators — one-liners for judges

- **Privacy:** “Zone, not GPS. Last known point, not a trail. Hashed IPs, capability tokens.”
- **Anti-spam:** “3 per 10 minutes, duplicate merge, false-alarm block, audit trail.”
- **Offline fallback:** “If the network dies, the page still gives tap-to-call; the server still sends the escalation SMS.”
- **Accessibility:** “English, Hindi, Kannada; huge tap targets; high contrast; mobile-first.”
- **Scalability:** “Same schema on SQLite/Postgres; Redis + BullMQ + PostGIS when we leave one campus.”
- **Demo resilience:** “Socket plus polling, push plus in-app, mock SMS plus auto-accept.”
- **Measured impact:** “Median acceptance ~11 s in the demo vs a 540 s baseline — 98 % faster.”

---

## 6. Suggested 30-second closing

> “CampusSOS is not a notification. It is a chain of custody for the next 90 seconds: the right floor, the right three people, the right kit, and a timer that refuses to let the emergency go unanswered. Give us one building for one week. We will bring the posters, the volunteers and the stopwatch.”
