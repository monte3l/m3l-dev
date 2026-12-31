# Security Policy

## Scope

This covers `m3l-dev`: a toolchain and editor baseline, and a VS Code extension that checks a machine against it. The main risk is in two places: the extension, which reads a workspace and runs on a developer's machine, and the pinned tools that every machine and CI run install.

## Supported versions

| Version | Supported |
| --- | --- |
| The latest commit on `main` | Yes |
| Anything else | No |

m3l-dev is maintained by its two authors as part of monte3l, on a best-effort basis, so a fix follows the response process below and there is no on-call cover.

## Reporting a vulnerability

Use GitHub's [private vulnerability reporting](https://github.com/monte3l/m3l-dev/security/advisories/new) for this repository.

> [!IMPORTANT]
> Do not open a public issue for a suspected vulnerability.

Include the affected version, the steps to reproduce and the impact you think it has. You should get an acknowledgment within 7 days, and you will hear back before a fix ships.

## Response process

1. **Acknowledge** the report within 7 days.
2. **Triage.** Reproduce it, and decide its severity and scope.
3. **Fix privately** in a security advisory's temporary private fork. A confirmed vulnerability of medium or higher severity is fixed within 60 days of confirmation, and a critical one as fast as a review allows.
4. **Request a CVE** through the advisory when the issue warrants one.
5. **Publish** the advisory once the fix is released, crediting the reporter unless they ask not to be.

## What you can and cannot expect

**What this project guarantees.** Each of these is checked in CI.

- Betterleaks scans for committed secrets, as the `Secret scan` check.
- Dependency Review and CodeQL check for known-vulnerable dependencies and new code-scanning alerts.
- Biome lints the JavaScript, and a warning fails the `Lint` lane.
- The tests cover at least 80% of the lines and 75% of the branches of `bin/` and `extension/` that they load, or the `Doctor` lane fails, and fast-check properties fuzz the Doctor's parsers and checks in the `Doctor fuzz` lane.

How these and the other controls fit together, and what is left over, is in the [security assurance case](docs/assurance-case.md).

**What it does not guarantee.** Nothing else is checked yet. In particular, the design says the Doctor's checks only report and that the extension writes a setting only after a person picks it and a target (decision 0004), but no test drives a real VS Code window to enforce that, so do not rely on it until one does. The build provenance on a release names the commit its workflow run started from, which can differ from the released commit: the release tag names the commit that was built.

## Dependency and code-scanning findings

Dependency Review fails a pull request that adds a dependency with a high or critical known vulnerability or a license outside the allow-list. CodeQL fails it on a new alert of error severity or critical or high security severity. The `main` ruleset then blocks the merge. GitHub [does not apply that rule](https://docs.github.com/en/code-security/concepts/code-scanning/merge-protection#exceptions-and-limitations) to a Dependabot pull request that CodeQL default setup analyzes, or to a merge queue group. `Secret scan` (`secret-scan.yml`), run by Betterleaks, scans for secrets in the commits of every pull request and push to `main`, and weekly in the full history, with merge commits and commit messages. Its check is required on `main`, so a finding blocks the merge.

### Adding a dependency

The Doctor, the extension and the scripts in `bin/` take no package dependency: they use Node's standard library only, so a member installs nothing from npm to run them. A new one needs a reason in the pull request, and the reviewer weighs whether the project can do without it, whether it is maintained, and whether its license is on the allow-list in `.github/workflows/dependency-review.yml`.

| Kind | Selected by | Obtained from | Tracked by |
| --- | --- | --- | --- |
| A tool every machine installs (Node, pnpm) | An exact version in `mise.toml`, decided in a pull request. `mise.toml` and `mise.lock` are the only tool pin (decision 0001) | mise, checked against the per-platform checksums in `mise.lock`, with `mise install --locked` | The `Toolchain pin` lane, and a person who bumps the pin and refreshes the lock |
| An npm tool only CI runs (Biome, fast-check, vsce, ovsx) | Its own directory under `tools/`, with a `package.json` that says why it is there | The npm registry, through the committed `package-lock.json`, which pins an exact version and an integrity hash. CI installs it with `npm ci --ignore-scripts` | Dependabot, which proposes updates weekly after a cooldown, and Dependency Review, which fails a pull request that adds a vulnerable or disallowed one |
| The Betterleaks scanner, which only CI runs | The organization's `Secret scan` workflow template | Its GitHub release archive, checked against a SHA-256 in `.github/workflows/secret-scan.yml` before it is unpacked | A person, who bumps the version and the checksum together. Dependabot does not read them |
| A GitHub Action | An action the organization's Actions policy allows | GitHub, pinned to a full commit SHA | Dependabot's `github-actions` entry, after a 7-day cooldown |
| The editor font | The font m3l-design names | The upstream repository at a pinned commit, checked against a SHA-256 in `bin/install-fonts.mjs` | A person, who bumps the commit and both checksums together |
| The m3l-design copy | An m3l-design release | `sync-design.sh`, which verifies the release's attestations and `SHA256SUMS` | `node bin/check.mjs` and the Doctor's `design` check |

How each one fits the threat model is in the [assurance case](docs/assurance-case.md).

## Secrets

These are the credentials the repository's automation uses, and the ones it no longer uses, which stay listed until they are deleted. A credential lives only in GitHub's secret store, never in a file, a log, an issue or a message, and a workflow gets one only by name, never through `secrets: inherit`: on the step that needs it, or through `secrets:` on the job that calls a shared workflow, as `release.yml` and `dependabot-automerge.yml` do. Only the two organization owners can create, replace or delete one.

| Secret | Scope | Reaches | Expiry |
| --- | --- | --- | --- |
| `RELEASE_APP_CLIENT_ID`, `RELEASE_APP_PRIVATE_KEY` | The `release` environment, limited to `main`, read by the token jobs of `release.yml` | A GitHub App, installed in every organization repository, that opens the release pull request, tags and drafts the release, and publishes it. The token it mints lasts an hour | The private key has no expiry date in GitHub and is rotated by hand every year (last 2026-12-01, next 2027-12-01). The client id is an identifier |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | The `docs-cloudflare` environment, limited to `main`. No workflow reads them since this repository stopped publishing a docs site (tracker: M3L-298) | Nothing here. They are deleted with the environment | The token is issued for one year at most (last 2026-12-01). The account id is an identifier |
| `JANITOR_APP_CLIENT_ID`, `JANITOR_APP_PRIVATE_KEY` | The `env-janitor` environment, limited to `main`, read by `environments.yml` | A GitHub App that deletes stale deployment environments | The private key is rotated by hand every year (last 2026-12-01, next 2027-12-01). The client id is an identifier |
| `DEPENDABOT_APP_CLIENT_ID`, `DEPENDABOT_APP_PRIVATE_KEY` | Organization Dependabot secrets, which only a run that Dependabot starts can read. `dependabot-automerge.yml` passes them to the shared `dependabot-merge.yml` in `monte3l/.github` | A GitHub App that approves a patch or minor Dependabot update and turns on auto-merge. The token it mints is limited to this repository with `contents: write`, `pull-requests: write` and `workflows: write`, and lasts an hour | The private key has no expiry date in GitHub and is rotated by hand every year. The client id is an identifier |
| `SLACK_ALERTS_WEBHOOK_URL` | The `slack-alerts` environment, limited to `main`, read by `failure-notice.yml` | An incoming webhook that posts one line to a Slack channel when a workflow run on `main` fails or times out. It reads nothing | No expiry date. It is revoked and replaced if it is exposed |
| `GITLEAKS_LICENSE` | Organization secret still shared with this repository. No workflow here reads it since Betterleaks became the only scanner (tracker: M3L-285) | The license key of a scanner this repository no longer runs. It reads nothing in the repository | Deleted, not renewed. It exists until the organization deletes it |

Environment secrets reach only the jobs running on `main`, so `bin/env-secrets.sh set NAME` in `monte3l/.github` writes the release or janitor App's key to the environment of every repository that has one, and no organization secret of those names is shared here. That script does not write the Dependabot App's key: an owner stores it in the organization's Dependabot secrets. If a secret is exposed, revoke or rotate it first, read what it reaches above, check the workflow runs for use, and write a short private record.

## Accepted OpenSSF Scorecard findings

Background, not policy: this explains the Scorecard results for anyone who looks them up. `scorecard.yml` runs weekly and surfaces its findings as Code Scanning alerts. A new repository gets several on its first run (Maintained, Fuzzing and others it cannot satisfy yet). One that is dismissed instead of fixed is listed here with the reason, and the dismissal cites this section. Do not turn a dismissed finding into a standing bypass.

| Check | Score | Why it stays |
| --- | --- | --- |
| Branch-Protection | 8 | The top tier asks for two approvals. The organization has two members, so a PR has one reviewer who is not its author, and requiring two would block every merge unless a standing bypass existed. The `main` ruleset has an empty bypass list on purpose. The other protections are on: pull requests, required checks, signed commits, and no force-push or deletion. |
| Maintained | 0 | Scorecard scores any repository under 90 days old as 0. This one was created on 2026-11-30, so it resolves itself at the end of February 2027. |
| SAST | 9 | One of the last 30 commits, PR #34, has no CodeQL check on its PR head. Its merge commit on `main` was analysed. CodeQL default setup runs on every PR and every push to `main`, and the `main` ruleset gates on CodeQL results. The score returns to 10 once that commit leaves Scorecard's 30-commit window. |
| CII-Best-Practices | 2 | The OpenSSF Best Practices badge for project 17339 is in progress. Reaching passing means finishing the questionnaire on bestpractices.dev, which only an owner can do. Revisit this row when the badge reaches passing. |
