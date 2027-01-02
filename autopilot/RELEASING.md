# Releasing Autopilot

Autopilot versions independently of the upstream career-ops system in this
repo. Upstream's release pipeline (publishing `@santifer/career-ops` to npm)
is disabled; this is Ayush's own.

## How a release happens

1. Land changes under `autopilot/` with conventional-commit messages
   (`feat:`, `fix:`, `feat!:` for breaking).
2. `.github/workflows/autopilot-release.yml` runs release-please on push to
   `main`. It opens/updates a release PR bumping `autopilot/VERSION` and
   `autopilot/CHANGELOG.md` from those commits.
3. Review and merge the release PR. release-please tags
   `apply-res-autopilot-vX.Y.Z` and creates the GitHub release.

No npm publish, no extra secrets: the workflow uses the built-in
`GITHUB_TOKEN`. Note that PRs opened by `GITHUB_TOKEN` do not trigger other
workflows, so the release PR will not run CI automatically — the change it
contains is version + changelog only. If that ever matters, add a
`RELEASE_PLEASE_TOKEN` secret (fine-grained PAT, contents + pull-requests
write on this repo only) and point the workflow token at it.

## Versioning

Semantic versioning, starting at 0.1.0. While on 0.x, minor bumps may
include breaking changes to the profile schema or CLI; they will be called
out in the changelog.
