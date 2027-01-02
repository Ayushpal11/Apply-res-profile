# Autopilot — self-sufficient job application engine

Career-ops (the upstream system this repo is based on, by
[santifer](https://github.com/santifer/career-ops), MIT) evaluates offers and
tailors CVs, but by design it **never submits** and it ships with no candidate
profile. Autopilot is the layer added in this repo to close that gap for
Ayush Pal: it carries his standing targeting rules, screens every posting
against them before any form is opened, builds an application packet from
evidence in his profile, fills forms in his own logged-in browser, and keeps
an honest ledger of what was actually submitted.

## What it does, end to end

```
scan / import ─► screen (experience gate first) ─► packets ─► apply ─► ledger + report
public ATS APIs   AI mandatory · 1–2 yrs · India/remote/      fill form, stop
+ dropped links   visa-only abroad · referral routing ·      before submit
                  duplicate check · skill overlap            (review mode)
```

1. **Discover** — `scan` pulls public, no-auth ATS boards (Greenhouse, Lever,
   Ashby). `import` takes jobs dropped from anywhere else (JSON export or a
   list of URLs) — that is how LinkedIn / Naukri / Instahyre / mail leads
   enter, because those portals are login-walled and their terms forbid
   scraping. An AI agent driving the user's own browser handles those
   sources via [`modes/autopilot.md`](../modes/autopilot.md).
2. **Screen** — deterministic gate, no LLM: experience band, seniority,
   role family (AI mandatory, backend/product in scope), location/remote,
   abroad only with employer-stated visa sponsorship, company-size
   preference, referral companies shortlisted instead of applied to,
   duplicates rejected. Every verdict lists its reasons and flags.
3. **Packet** — resume variant per family, proof points selected by keyword
   overlap from the profile (never fabricated), and a screening answer bank
   that answers **only the question asked** — CTC/notice/start date never get
   appended to essay fields. Projects listed in `excludedFromApplications`
   can never be cited.
4. **Apply** — Playwright with a persistent browser profile. The user signs
   in once by hand (Google sign-in preferred); passwords are never stored or
   typed by this code, CAPTCHAs stay with the human.
5. **Ledger** — append-only `autopilot/state/ledger.jsonl`. States are kept
   strictly separate: `confirmed` (confirmation signal seen) vs
   `submitted_unverified` vs `blocked` / `not_sent` / `awaiting_approval`.
   A blocked application is never reported as applied.

## Submission policy

Default is **review mode**: forms are filled, the human clicks submit.

Auto-submit exists but is gated on *all* of: `apply.mode: "auto"` in the
local profile, complete profile (no placeholders), score ≥
`autoSubmitMinScore`, source in `autoSubmitSources` (public ATS only — never
login-walled portals), no open screening flags, and an explicitly approved
batch (`--approved-batch`). A daily cap, when set, is a ceiling, never a
quota to fill with weak matches.

## Quick start

```bash
npm install                       # repo root; provides Playwright
node autopilot/src/cli.mjs init   # creates gitignored profile.local.json + resumes/
# fill every REPLACE_ME in autopilot/profile.local.json
# drop resume PDFs into autopilot/resumes/
node autopilot/src/cli.mjs doctor
node autopilot/src/cli.mjs import autopilot/examples/jobs.json
node autopilot/src/cli.mjs screen
node autopilot/src/cli.mjs packets
node autopilot/src/cli.mjs apply            # review mode: fill + stop
node autopilot/src/cli.mjs report
node --test autopilot/test/autopilot.test.mjs
```

To scan real boards, add board slugs to `sources` in `profile.local.json`
(e.g. `"greenhouseBoards": ["anthropic"]`), then run `scan`.

## Privacy

This repo is public. `profile.local.json`, `resumes/`, `state/` and
`browser-profile/` are gitignored — email, phone, CTC, notice period and the
application ledger never enter git. The committed
`profile.example.json` carries only targeting rules and public profile facts.

## Honest limits

- LinkedIn / Naukri / Instahyre cannot be scraped or auto-submitted by a
  repo alone: they need the user's logged-in session, and automated access
  violates their terms. Autopilot screens and packets those leads; the
  agent mode (`modes/autopilot.md`) applies through the user's browser with
  approval, exactly like a human assistant would.
- Generic form filling covers standard ATS fields. Exotic widgets,
  assessments, and unanswered screening questions stop as `blocked` with the
  exact question named — answers are never guessed.
- Email-apply openings are drafted from the packet; sending stays with the
  user's mailbox and approval.
