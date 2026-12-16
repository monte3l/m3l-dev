---
paths:
  - "extension/**"
  - "bin/m3l-doctor.mjs"
  - "tests/doctor.test.mjs"
  - "tools/fuzz/**"
---

# The Doctor (`extension/**`, `bin/m3l-doctor.mjs`)

> Loads when you read or edit the Doctor, its CLI, its tests or its fuzz file.

- The checks live once, in `extension/lib/checks.cjs` (see decision 0002). The VS Code
  extension (`extension/extension.cjs`) and the CLI (`bin/m3l-doctor.mjs`) only load them.
- Keep `extension/` and the CLI free of dependencies and of a build step, and keep `vscode` out of
  `extension/lib/`.
- Keep every check read-only. The one write is the extension's `m3l: Apply Recommended
  Settings` command (decision 0004). `extension/lib/apply.cjs` decides what to offer and words the
  outcome, and never writes. `extension/extension.cjs` writes only the settings a person picks, to
  the target they pick.
- A new check goes in `CHECKS`, in the table in `extension/README.md` and in
  `tests/doctor.test.mjs`. `bin/doc-parity.mjs` fails `node bin/check.mjs` when the README
  table and `CHECKS` disagree.
- The `.cjs` extension is deliberate: VS Code loads an extension as CommonJS. Do not convert
  these files to ESM.
- `tools/fuzz/properties.js` is `.js`, not `.mjs`, on purpose: OpenSSF Scorecard's Fuzzing
  check looks for fast-check only in `.js` files. Run it with
  `npm ci --ignore-scripts --prefix tools/fuzz && node --test tools/fuzz/properties.js`.
- Store-facing fields of `extension/package.json` (`name`, `publisher`, `displayName`,
  `files`) follow `.claude/rules/publishing.md`.
