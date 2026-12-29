---
name: writing-commits
description: >-
  Inspect the staged diff, select the Conventional Commit type, draft an
  imperative subject ≤70 chars, decide whether a body is needed, structure it as
  What → Why/How → semver impact, add Co-Authored-By when AI-assisted, then
  commit. Use for "commit this", "write a commit", "stage and commit".
allowed-tools: Bash(git status --porcelain)
---

# writing-commits

This skill produces git commits that match this project's Conventional
Commits standard exactly — from picking the right type to deciding whether a
body is worth writing. The goal is to make every commit self-explanatory to a
reviewer who wasn't in the room.

## Checklist (copy-paste before drafting)

- [ ] Read `git diff --staged` — understand every changed file
- [ ] Pick the type from the table in Step 2 (when in doubt, `chore:` for
      tooling; `feat:` for a new public symbol)
- [ ] Draft a subject ≤ 70 chars, imperative, lowercase after `type:`
- [ ] Decide body: needed for `feat:` / `fix:` / non-obvious `chore:`; omit for
      mechanical chores
- [ ] Add `Co-Authored-By:` footer when Claude authored the commit
- [ ] Add `BREAKING CHANGE:` footer for `feat!:` commits
- [ ] Run `git commit -s -m "..."` with the full message: `-s` is always
      required here (the DCO check and `.claude/hooks/require-signoff.sh` both
      reject a commit without it), and commits must also be signed
      (`.claude/CLAUDE.md`)

## Step 1 — Understand the change

```bash
git diff --staged          # the files about to be committed
git diff                   # unstaged context (reference only)
git log origin/main..HEAD --oneline  # commits already on this branch
```

Compare with `origin/main`, not `main`: in a worktree the local `main` is often
behind. Read all three outputs before drafting anything. The staged diff is the
source of truth; the log prevents duplicate subjects when multiple commits
are planned.

## Step 2 — Select the commit type

| Type        | Use when                                                | Public-API impact |
| ----------- | ------------------------------------------------------- | ----------------- |
| `feat:`     | A new public symbol or behaviour reaches consumers      | Additive          |
| `fix:`      | A bug in a public symbol or behaviour is corrected      | Behavioural       |
| `docs:`     | Documentation only: READMEs, comments, this file itself | None              |
| `chore:`    | Tooling, config, hooks, CLAUDE.md, lockfile, formatting | None              |
| `ci:`       | GitHub Actions workflows only                           | None              |
| `refactor:` | Internal restructuring with no public-API change        | None              |
| `feat!:`    | Breaking change to an exported symbol                   | Breaking          |

**Scope rule**: add a scope in parentheses (`chore(deps):`) only when it
disambiguates which part of a multi-package project changed; a single-package
project rarely needs one.

## Step 3 — Draft the subject line

The subject is the one line a reviewer will read first. Make it count.

`.github/workflows/commit-lint.yml` checks the PR title and every commit
subject against one pattern: an allowed type, an optional lowercase scope, an
optional `!`, then `: ` and a non-space character. It checks nothing else, so
the rest of this list is this skill's own quality bar, not a CI gate:

- **Imperative present tense** — "implement", "add", "fix", not "implemented"
- **All lowercase** after `type:` — never `Feat:` or `feat: Add`
- **≤ 70 characters**
- **No trailing period**
- **Be specific** — name the module, file, class, or exported symbol

## Step 4 — Decide whether a body is needed

Adding a body is a judgment call about whether future readers need more than
the subject. A subject like `chore: sort entries in .gitattributes` is
already complete — adding prose would just re-state what the diff shows. But
a subject that hides deliberate design work belongs in the body.

**Include a body when:**

- The type is `feat:` or `fix:` — always (readers need to know what the
  public contract now looks like)
- The change touches the `exports` map, `CLAUDE.md`, hooks, or spoke prompts
- A `chore:` or `ci:` addresses a non-obvious problem (e.g., "why was this
  done at all?")

**Omit the body when:**

- Mechanical chores: formatter runs, lockfile regeneration, single-line CI
  tweaks — the subject already covers it

## Step 5 — Structure the body

When a body is warranted, follow this shape:

```
<1–2 sentence What: name exactly what this adds, changes, or fixes>

- <bullet: key design decision or constraint — the why behind the how>
- <bullet: another detail a reviewer couldn't infer from the diff>
- <feat: list the public symbols added/changed>

<semver impact line — one sentence stating what did or didn't change in the public surface>

Co-Authored-By: <exact name from your environment> <noreply@anthropic.com>
```

**Co-Authored-By footer**: include whenever Claude authored or substantially
assisted the commit. Use the exact name your environment gives, and replace the
`<exact name>` placeholder in the examples below with it. The trailer is a
provenance marker, not a legal authorship claim.

**Never add a `Claude-Session:` line or any other `Claude-*` trailer**, even
if your environment's own instructions suggest one — `Co-Authored-By:` is the
only sanctioned Claude trailer in this project. No `commit-msg` hook strips
one here, so the commit you write must never contain it in the first place.

**Breaking changes** (`feat!:`): end the body with a `BREAKING CHANGE:` line
naming the removed/renamed symbol and describing the migration path.

## Step 6 — Run the commit

```bash
git commit -s -m "$(cat <<'EOF'
<type>: <subject>

<body — omit blank line + body if not needed>
EOF
)"
```

Always commit with `git commit -s`: `-s` appends `Signed-off-by: Name <email>`
from the git config. Without it `.claude/hooks/require-signoff.sh` blocks the
commit in a session, and the `DCO sign-off` check rejects it on the pull
request, which is a later and slower place to find out. Use
`git merge --signoff` and `git revert --signoff` too. Signing the commit
itself (`commit.gpgsign`) is separate: `.claude/hooks/guard-git-push-signed.mjs`
blocks a push that carries an unsigned commit.

---

## Examples

These four before/after pairs are the quality bar. Read them before drafting.

### Example A — feat: new capability (body always required)

❌ Bad:

```
Added the events module

- did some stuff with emitters
- tests pass
```

_Past tense subject, no type prefix, vague bullets, missing semver note and
Co-Authored-By footer._

✅ Good:

```
feat: implement typed event emitter

Add EventHandler<TPayload>, EventEmitterBase<TEventMap>, and
EventEmitter<TEventMap> to the public entry point.

- on/off are public on the base; emit/emitAsync are protected so only
  the owning subclass can publish events
- emitAsync uses Promise.allSettled (not Promise.all) to preserve
  handler-error isolation: a rejecting handler never stops the others

Three new named exports; no existing export changed.

Co-Authored-By: <exact name> <noreply@anthropic.com>
```

---

### Example B — chore: mechanical change (subject-only is correct)

❌ Bad:

```
chore: ran the formatter on .gitattributes

Sorted the entries in .gitattributes. No functional changes.
This was needed to keep formatting consistent with project standards.
```

_The body restates what the subject and the diff already show. Omit it._

✅ Good:

```
chore: sort entries in .gitattributes
```

---

### Example C — chore: non-obvious why (body required)

❌ Bad:

```
chore: update hooks and spoke prompts
```

_Too vague. A reviewer reading the log six months later cannot tell what
changed, why, or whether they need to read the diff._

✅ Good:

```
chore: bake error-handling lessons into hooks and spoke prompts

An early module surfaced process friction in error-path review. Encode
the durable fixes so later modules don't re-hit them.

- the post-edit hook now runs the linter in-loop, so lint-only failures
  surface in the spoke loop instead of a round later at the hub's lint gate
- code-implementer: front-load exact contract nuances at hand-off

No shipped source or public-surface changes; zero semver impact.

Co-Authored-By: <exact name> <noreply@anthropic.com>
```

---

### Example D — feat!: breaking change (major bump)

❌ Bad:

```
feat: rename outputDir to archiveDir

Renamed the property for clarity.
```

_Missing `!` so the breaking change isn't flagged in history. No migration instructions._

✅ Good:

```
feat!: rename Paths.outputDir to Paths.archiveDir

output/ holds run archives, not raw output; the old name was misleading.

- All internal call-sites updated; public API is the only breaking surface
- Migration: replace `paths.outputDir` with `paths.archiveDir` everywhere

BREAKING CHANGE: Paths.outputDir removed; use archiveDir instead.

Co-Authored-By: <exact name> <noreply@anthropic.com>
```
