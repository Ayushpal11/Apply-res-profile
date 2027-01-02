# Autopilot Mode — apply for Ayush, the standing process

Use this mode when Ayush asks to find and apply to jobs. It encodes the exact
process and rules he has set; the deterministic engine in `autopilot/`
enforces the same gates in code. Read `autopilot/profile.local.json` first —
it is the single source of truth for targeting and screening answers. Never
commit it; this repo is public.

## Scope (standing, widen only when Ayush says so)

- Role families: **AI roles are mandatory to apply to**; backend/full-stack
  and product roles are in scope. No embedded/hardware.
- Experience: **1–2 years** (2-year roles fine; up to 3 is a stretch to flag,
  above that skip). Check experience and match **first**, before opening any
  form; skip poor matches and duplicates.
- Locations: Gurugram, Bengaluru, Noida, Delhi, anywhere in India, fully
  remote. Abroad only with employer-stated **visa sponsorship** — relocation
  support alone is a near miss to flag, not apply to silently.
- Prefer stable companies with a good number of employees; never skip a big
  company that matches.
- Referral companies (GE HealthCare, HPE, Booking.com, Cisco, SAP): shortlist
  matched open roles for the referral; do **not** apply directly.
- A daily target is a **ceiling, not a quota**. Matching first; ending below
  target with matched applications is the right result. Sources contribute
  as many good openings as they have — no fixed split per portal.

## Sources, all of them

LinkedIn Jobs **and** hiring posts in the feed, LinkedIn notifications,
Naukri, Instahyre, company careers sites, and job mail (invites, incomplete
applications, questionnaires). A portal form that will not open is a route
failure, not a skip: go to the company's official careers site and apply
there. Verify a lead from a post/reel/aggregator on the employer's own
listing before counting it as a match.

## Per application

1. Duplicate check against the ledger (`autopilot/state/ledger.jsonl`) and
   confirmation mail before starting.
2. Screen on the posting's own page: experience band, location, work mode,
   must-haves, still open. `node autopilot/src/cli.mjs screen` does this for
   imported jobs; do the same checks by eye in the browser.
3. Tailor the resume to the role family; upload that version. **Never cite
   PatientsFollowUp** — it is personal and stays out of resumes and answers.
4. Answer each field's actual question. Current/expected CTC, notice period
   and start date appear only where asked — never appended to essays.
   Standing answers: not a protected veteran, no military service, no
   disability. Address = city + pin only (Gurugram 122002).
5. Draft essays from evidence in the profile. "Make up answers from what you
   know about me" means draft from known evidence — never invent clients,
   ratings, metrics or responsibilities. Name the examples used in the report.
6. Sign in with **Google** wherever sign-in is required. Batch every sign-in
   Ayush must complete into one ask; check signed-in state before showing a
   card. Do not register him for aggregator upsells (e.g. ProPeers).
7. Apply-by-email goes through the connected mailbox with the exact draft
   shown first — never webmail sign-in in the browser.

## Verify and report

- Count an application as submitted only from a confirmation page, portal
  status, or confirmation mail. Keep **confirmed**, **submitted but
  unverified**, and **blocked / not sent** as separate counts with roles
  named. A blocked step is never reported as done.
- Before resubmitting after a failure, check portal status / mail first so a
  retry never duplicates.
- Report in English, plainly, at each milestone: submitted so far, still
  running, blocked and on whom. End with the full list grouped by outcome,
  each blocked role with the exact next step that needs Ayush.
- Record every outcome in the ledger so the next run dedupes correctly.
