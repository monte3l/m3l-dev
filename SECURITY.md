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

- Gitleaks scans for committed secrets.
- Dependency Review and CodeQL check for known-vulnerable dependencies and new code-scanning alerts.

**What it does not guarantee.** Nothing else is checked yet. In particular, the design says the Doctor command only reports and never edits files silently, but no test enforces that, so do not rely on it until one does. Nothing is published, so no release is covered.

## Dependency and code-scanning findings

Dependency Review fails a pull request that adds a dependency with a high or critical known vulnerability or a license outside the allow-list. CodeQL fails it on a new alert of error severity or critical or high security severity. Gitleaks scans for secrets.

## Secrets

These are the credentials the repository's automation uses. A credential lives only in GitHub's secret store, never in a file, a log, an issue or a message, and a workflow gets one only by name on the step that needs it. Only the two organization owners can create, replace or delete one.

| Secret | Scope | Reaches | Expiry |
| --- | --- | --- | --- |
| `RELEASE_APP_CLIENT_ID`, `RELEASE_APP_PRIVATE_KEY` | The `release` environment, limited to `main`, read by the token jobs of `release.yml` | A GitHub App, installed in every organization repository, that opens the release pull request. The token it mints lasts an hour | The private key has no expiry date in GitHub and is rotated by hand every year (last 2026-12-01, next 2027-12-01). The client id is an identifier |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | The `docs-cloudflare` environment, limited to `main`, read by the deploy job of `docs.yml` | Deploys the static docs site | The token is issued for one year at most (last 2026-12-01, next 2027-12-01). The account id is an identifier |
| `JANITOR_APP_CLIENT_ID`, `JANITOR_APP_PRIVATE_KEY` | The `env-janitor` environment, limited to `main`, read by `environments.yml` | A GitHub App that deletes stale deployment environments | The private key is rotated by hand every year (last 2026-12-01, next 2027-12-01). The client id is an identifier |
| `GITLEAKS_LICENSE` | Organization secret shared with this repository | A free license for the Gitleaks action. It reads nothing in the repository | Annual renewal |

Environment secrets reach only the jobs running on `main`, so `bin/env-secrets.sh set NAME` in `monte3l/.github` writes each App key and the Cloudflare token to the environment of every repository that has one, and no organization secret of those names is shared here. If a secret is exposed, revoke or rotate it first, read what it reaches above, check the workflow runs for use, and write a short private record.

## Accepted OpenSSF Scorecard findings

Background, not policy: this explains the Scorecard results for anyone who looks them up. `scorecard.yml` runs weekly and surfaces its findings as Code Scanning alerts. A new repository gets several on its first run (Maintained, Fuzzing and others it cannot satisfy yet). One that is dismissed instead of fixed is listed here with the reason, and the dismissal cites this section. Do not turn a dismissed finding into a standing bypass.

| Check | Score | Why it stays |
| --- | --- | --- |
| Branch-Protection | 8 | The top tier asks for two approvals. The organization has two members, so a PR has one reviewer who is not its author, and requiring two would block every merge unless a standing bypass existed. The `main` ruleset has an empty bypass list on purpose. The other protections are on: pull requests, required checks, signed commits, and no force-push or deletion. |
| Maintained | 0 | Scorecard scores any repository under 90 days old as 0. This one was created on 2026-11-30, so it resolves itself at the end of February 2027. |
| Fuzzing | 0 | Not applicable yet: the repository holds no code that parses input. The Doctor extension and its CLI will read `mise.lock`, git configuration and workspace files, so revisit this row when they ship. |
| SAST | 9 | One of the last 30 commits, PR #34, has no CodeQL check on its PR head. Its merge commit on `main` was analysed. CodeQL default setup runs on every PR and every push, and the `main` ruleset gates on CodeQL results. The score returns to 10 once that commit leaves Scorecard's 30-commit window. |
| CII-Best-Practices | 2 | The OpenSSF Best Practices badge for project 17339 is in progress. Reaching passing means finishing the questionnaire on bestpractices.dev, which only an owner can do. Revisit this row when the badge reaches passing. |
