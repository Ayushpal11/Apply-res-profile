# Changelog

All notable changes to Autopilot (Ayush Pal's job-application engine in
`autopilot/`) are documented here. Versions follow semantic versioning and
are cut by release-please from conventional-commit messages touching
`autopilot/`.

## 0.1.0 (2027-01-02)

### Features

* Screening gate with Ayush's standing rules: experience band first, AI
  roles mandatory, India/remote, abroad only with employer-stated visa
  sponsorship, referral-company routing, duplicate rejection.
* Public ATS discovery (Greenhouse/Lever/Ashby) plus import for
  LinkedIn/Naukri/Instahyre/mail leads.
* Application packets: resume variant per family, proof points from profile
  evidence only, answer bank that answers only the question asked, excluded
  projects can never be cited.
* Playwright form filling in the user's own browser profile; review mode by
  default, auto-submit gated on mode + score + allowlisted source + approved
  batch + complete profile.
* Append-only ledger keeping confirmed / submitted_unverified / blocked /
  not_sent strictly separate.
