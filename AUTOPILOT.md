# Autopilot

This repo is Ayush Pal's self-sufficient job-application system, built on the
open-source [career-ops](https://github.com/santifer/career-ops) pipeline
(MIT, by santifer) and extended with the layer career-ops deliberately does
not have: Ayush's own profile, targeting rules, screening gate, application
packets, form filling, and an honest submission ledger.

- Engine + docs: [`autopilot/README.md`](autopilot/README.md)
- Agent process (any AI CLI): [`modes/autopilot.md`](modes/autopilot.md)
- Targeting template: [`autopilot/profile.example.json`](autopilot/profile.example.json)

```bash
node autopilot/src/cli.mjs init     # private local profile (gitignored)
node autopilot/src/cli.mjs doctor
node autopilot/src/cli.mjs import autopilot/examples/jobs.json
node autopilot/src/cli.mjs screen   # experience gate first, reasons printed
node autopilot/src/cli.mjs packets
node autopilot/src/cli.mjs apply    # review mode by default: fill, human submits
node autopilot/src/cli.mjs report   # confirmed vs unverified vs blocked, kept separate
```
