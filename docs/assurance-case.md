# Security assurance case

This is the argument that `m3l-dev` is secure enough for what it does, and the evidence for each step. It answers the OpenSSF criteria `assurance_case` and `implement_secure_design`, and Baseline `OSPS-SA-03`: it is the project's security assessment and its threat model. It is short on purpose. The project is a pinned toolchain (`mise.toml` and `mise.lock`), editor starter files, a font installer, the `m3l: Doctor` checks with their CLI and VS Code extension, the repository's own checks, and its CI and release pipeline.

**The top-level claim:** the tools and files a member installs from this repository are the exact versions it pins, the Doctor only reads a machine and reports, and no unreviewed change can reach the release pipeline or its credentials, except the patch and minor Dependabot updates described under [Residual risks](#residual-risks).

## Threat model

The assets are, in order:

1. **The integrity of what a member installs.** `mise install --locked` installs Node and pnpm, `mise run fonts` installs a font, and the editor starters choose extensions. A tampered pin would put someone else's binary on every member's machine.
2. **The member's machine while the Doctor runs.** The extension runs inside VS Code with the member's rights and reads files of the open workspace.
3. **The automation's credentials:** the release App key, the janitor App key and the Dependabot App key, which can approve and merge a change. They are listed with the others in [`SECURITY.md`](../SECURITY.md#secrets).

The project holds no user data, so confidentiality of data is not at stake.

| Threat | How it would work | Control | Where to check |
| --- | --- | --- | --- |
| A tool binary is swapped | A changed Node or pnpm download, or a pin moved to another version | `mise.toml` pins exact versions and `mise.lock` records a checksum per platform. `mise install --locked` refuses a tool the lock does not record, and the `Toolchain pin` lane fails on a loose version, a tool missing from the lock or a second pin file | `mise.lock`, `bin/check-toolchain-pin.mjs`, `tests/repo-checks.test.mjs` |
| The font download is swapped | A changed file at the upstream URL, or a redirect | The installer fetches from one pinned commit, refuses any redirect and any file over 1 MiB, and writes a file only after its SHA-256 matches the one in the source. It writes to a temporary name and renames, so no half file is left | `bin/install-fonts.mjs`, `tests/repo-checks.test.mjs` |
| The Doctor changes a machine | A check that installs, edits or fixes something, or a settings write nobody asked for | Every check only reads files and runs read-only commands (`mise --version`, `mise ls --current --json`, `git config --get`, `git --version`). Commands run through `execFile`, never a shell, with a 15-second timeout. The one write is `m3l: Apply Recommended Settings` in the extension: it writes starter values through VS Code's configuration API only after the person picks a target and the keys, and the CLI has no such command | `extension/lib/checks.cjs`, `extension/lib/apply.cjs`, decisions 0002 and 0004 (private records) |
| A hostile workspace attacks the extension | A cloned repository whose files are crafted to exploit the Doctor | The extension declares `untrustedWorkspaces.supported: false`, so VS Code keeps it off in Restricted Mode until the member trusts the folder. Malformed `mise.toml`, `mise.lock`, JSONC and `SHA256SUMS` input ends as a fail result, never an exception, and a `SHA256SUMS` entry that points outside `design/` is reported, not read. fast-check properties feed the parsers and checks arbitrary input on every change | `extension/package.json`, `tests/doctor.test.mjs`, `tools/fuzz/properties.js` |
| The vendored design copy is altered | Someone edits `design/` by hand, or a copy that is not an m3l-design release lands | `design/` is replaced only by m3l-design's `sync-design.sh`, which verifies the release's attestations and `SHA256SUMS` before it writes. `node bin/check.mjs` and the Doctor's `design` check fail when a vendored file no longer matches `design/SHA256SUMS` | `design/README.md`, `.github/workflows/verify.yml` |
| A malicious change merges | A compromised or careless account | One approval from someone other than the author (for a patch or minor Dependabot update outside the sensitive tools and folders, the organization's Dependabot App gives it), approval of the last push, signed commits, required checks and an empty bypass list on the `main` ruleset, and two-factor authentication for the organization | `GOVERNANCE.md` |
| CI is turned against the repository | Template injection, a replaced action, a leaked token | Every workflow starts from read-only or empty permissions and widens per job. Every checkout sets `persist-credentials: false`, every action is pinned to a commit SHA, no workflow uses `pull_request_target`, and zizmor and actionlint run on every workflow change | `.github/workflows/`, `workflow-lint.yml` |
| A secret leaks | A token committed or logged | Secret scanning with push protection, and Betterleaks on every pull request and every push to `main`. The release and janitor secrets are secrets of environments limited to `main`, so a job on another branch cannot read them | `SECURITY.md#secrets`, `secret-scan.yml` |
| A CI dependency is compromised | A malicious version of Biome, fast-check, vsce, ovsx or Betterleaks | Exact versions and integrity hashes in the `tools/lint/`, `tools/fuzz/` and `tools/publish-vscode/` lockfiles, installed with `npm ci --ignore-scripts`. Dependabot waits before proposing an update, and Dependency Review fails a pull request that adds a known high or critical vulnerability. The Betterleaks archive is checked against a SHA-256 in the workflow before it is unpacked, and that pin is moved by hand. The lint, fuzz and secret scan jobs hold a read-only token and no secret | `tools/`, `.github/dependabot.yml`, `verify.yml`, `secret-scan.yml` |
| A release is altered, or built from the wrong commit | Someone replaces an asset or moves a tag, or a run that waited for an approval builds a later commit | release-please makes a draft release. The `vsix` job builds only the released commit, after proving that it is on `main`, and the shared `release-finalize.yml` checks the tag and that commit again and attests every asset before it publishes | `release.yml`, `tests/release-workflow.test.mjs` |
## Trust boundaries

| Boundary | Trusted side | Why |
| --- | --- | --- |
| GitHub and its Actions runners | Trusted infrastructure | The ruleset, the attestations and the secret store all rely on it |
| The mise tool registry and the Node and pnpm download sites | Trusted for availability, not content | `mise.lock` holds a checksum per platform, so a changed download fails the install |
| The upstream font repository | Trusted for availability, not content | The installer checks each file against a SHA-256 in its source |
| The npm registry | Trusted for availability, not content | The lockfiles pin every integrity hash, so a changed package fails the install |
| m3l-design releases | Trusted once verified | The copy is checked against its attestations and `SHA256SUMS` before it lands |
| A workspace the member opens | Untrusted until the member trusts it in VS Code | The Doctor reads it but never executes code from it |
| A person without write access | Untrusted | They can open an issue. Pull requests are reviewed before any of their code runs with a secret |
## Secure design principles applied (Saltzer and Schroeder)

| Principle | How it shows up here |
| --- | --- |
| Economy of mechanism | One dependency-free module holds every Doctor check, and the extension and the CLI only load it. There is no server, no database and no build step |
| Fail-safe defaults | A tool the lock does not record is refused, a font with the wrong checksum is not written, and a check that throws becomes a fail. The `verify` job needs an explicit success from every lane, so a skipped or cancelled lane fails closed |
| Complete mediation | The `main` ruleset applies to every change, the maintainers included. The bypass list is empty |
| Open design | The repository, the workflows, the policies and this document are public. Nothing depends on obscurity |
| Separation of privilege | A change needs an author, a different approver, signed commits and passing checks. The approver is a person, except for a patch or minor Dependabot update outside the sensitive tools and folders, which the Dependabot App approves. A release needs a person to merge the release pull request |
| Least privilege | The Doctor's checks only read, and it writes a setting only when a person picks it. Workflows start from read-only or empty permissions, the deploy, release and janitor secrets sit in environments limited to `main`, and App tokens are minted per run |
| Least common mechanism | The deploy tool, the linter and the fuzzer each have their own directory and lockfile under `tools/`, apart from each other and from anything a member installs |
| Psychological acceptability | Every lane of `verify` can be run locally with the commands in `README.md`, so a contributor sees a failure before review does. The Doctor explains each failure and names the file to look at |

## Common implementation weaknesses countered

| Weakness | Where it could occur | Mitigation |
| --- | --- | --- |
| CWE-20, improper input validation | `mise.toml`, `mise.lock`, JSONC settings and `SHA256SUMS` read by the Doctor | Each parser accepts only the lines it understands and ignores the rest, a check that cannot read its input reports a fail or a skip, and fast-check properties exercise them with arbitrary input |
| CWE-78, OS command injection | Commands the Doctor runs | `execFile` with a fixed command and argument list, never a shell, and no argument taken from a workspace file other than the repository path |
| CWE-94, code injection in CI | Template expansion in workflows | No workflow interpolates event data into a script, values reach `run:` through `env:`, and zizmor runs on every workflow change |
| CWE-200, exposure of sensitive information | Logs and messages | No secret is written to a log. The failure notice sends only the result, the repository, the workflow, the event and the run URL |
| CWE-494, download of code without integrity check | Tool installs, the font download, CI dependencies, vendoring m3l-design | `mise.lock` checksums, the font's pinned SHA-256, lockfiles with integrity hashes, the Betterleaks archive's pinned SHA-256, and attestation and checksum checks on the m3l-design copy |
| CWE-829, inclusion of functionality from an untrusted source | Third-party actions and packages | Every action is pinned to a commit SHA, and Dependabot proposes bumps after a cooldown |

## Residual risks

- **Two accounts** are enough to merge any change. The organization requires two-factor authentication and the ruleset requires signed commits, but a compromise of both owners defeats the review control.
- **mise and the tool download sites are trusted to install what the lock names.** A compromise of mise itself is outside what this project can prevent.
- **The release workflow publishes the extensions to both stores.** It uses Trusted Publishing with no stored token, each `.vsix` carries a build provenance attestation, and the publish job waits for approval on the `release` environment. A compromise of that workflow or of an approver could still publish a malicious version.
- **Patch and minor Dependabot updates merge without a person, except those to a sensitive tool or folder.** An update to a [sensitive tool or folder](https://github.com/monte3l/.github/blob/main/blueprint/README.md#dependabot-auto-merge), such as vsce and ovsx in `tools/publish-vscode/`, waits for a person whatever its size. The organization's Dependabot App approves the others, and they still need every required check through the merge queue. A malicious release of a dependency that passes those checks could land. The cooldown and Dependency Review reduce this risk but do not remove it.
- **A workflow change that reaches `main` can read the environment secrets.** Approval controls what reaches `main`. No organization Actions secret, which any workflow on any branch could read, is shared with this repository. For a patch or minor Dependabot update outside the sensitive tools and folders, which can move an action's pin, the Dependabot App gives that approval and no person reviews it.
- **`failure-notice.yml` runs on `workflow_run`.** It checks out no code, passes event data to its script only through `env`, and skips runs from forks, so the finding zizmor reports for it is suppressed with that reason.
- **GitHub, mise and npm** are trusted. An outage or compromise of any of them is outside what this project can prevent.
