---
paths:
  - "editor/**"
  - ".vscode/**"
  - "extension/starter/**"
  - "bin/check-editor-files.mjs"
---

# Editor files (`editor/**`, `.vscode/**`)

> Loads when you read or edit the editor starters or a file derived from them.

- The starters in `editor/vscode/` (`extensions.json`, `settings.json`) are the source.
  Edit them, never a derived copy.
- These are derived, and `node bin/check-editor-files.mjs --write` rebuilds them:
  `.vscode/extensions.json`, `.vscode/settings.json`, the Doctor's
  `extension/starter/settings.json`, `editor/m3l.code-profile`, and the `icon.png` and
  `BRAND-LICENSE.md` copies in both extensions. Run it again without `--write` and commit
  the source and the rebuilt files together.
- `--write` does not touch the extension pack's list. When a recommendation in
  `editor/vscode/extensions.json` changes, change `extensionPack` in
  `editor/extension-pack/package.json` by hand to the same set.
- The icon and brand licence come from the vendored `design/`. Never edit them in an
  extension folder; a re-sync of `design/` plus `--write` updates them.
- The pack's name, display name and version follow `.claude/rules/publishing.md`.
