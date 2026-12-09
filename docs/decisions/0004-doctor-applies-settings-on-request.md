# The Doctor applies starter settings only when asked

- **Status:** proposed
- **Date:** 2026-12-09

## Context

The Doctor was built to only report. `docs/design.md` left open whether it
ever gets a fix mode, and said one would need a person's approval before any
change. The `settings` check (tracker: M3L-227) now finds each starter setting
whose value differs, and the fix for it is mechanical: write the starter value.
Copying `editor/vscode/settings.json` by hand is slow and easy to get wrong
when a workspace or folder setting overrides the user one. Tools, signing,
extensions and the m3l-design copy are different: fixing them installs
software, changes git config or rewrites vendored files.

## Options

- **Keep reporting only.** Nothing can change by surprise. Each person still
  copies the values by hand, and the hint cannot tell them which scope wins.
- **A fix mode for every check.** One command fixes everything. It would
  install tools, change git config and rewrite files, which needs far more
  trust than a settings write, and the CLI would start changing CI machines.
- **Apply settings only, on request, in the extension.** A command, and an
  offer after a manual run, write the starter value of the settings a person
  picks to the target they pick: user settings or the folder's
  `.vscode/settings.json`. The checks stay read-only, and the CLI stays
  report-only.

## Decision

Apply settings only, on request, in the extension. Settings are the one
result whose fix is a value VS Code itself writes through its configuration
API and that the person can undo in the Settings editor. Nothing is written
until the person picks a target and, unless they chose Apply All, the keys.
A key that a more specific scope overrides is flagged before and after the
write, so a write that cannot take effect is never silent. The writer lives
in `extension.cjs`; the plan it follows is in `extension/lib/apply.cjs`, with
no `vscode` import, so `node --test` covers it.

## Consequences

The Doctor is no longer read-only end to end: the checks are, and the apply
command is the one exception. Reviews treat any other write, any write without
the person's choice, and any fix in the CLI as a break of this record. The
offer appears only after a run someone started with `m3l: Doctor`, never after
a run that a file or setting change started. Revisit this if people ask for
other fixes, or if a write lands somewhere the person did not pick.
