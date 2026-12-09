---
paths:
  - "extension/package.json"
  - "editor/extension-pack/**"
  - ".github/workflows/release.yml"
  - "tools/publish-vscode/**"
  - "release-please-config.json"
---

# Publishing the extensions

> Loads when you read or edit an extension manifest, the release workflow or the publishing
> tool pins. Two extensions ship from this repository: the Doctor
> (`monte3l.m3l-dev-doctor`, "M3L Dev Doctor", `extension/`) and the extension pack
> (`monte3l.m3l-dev`, "M3L Dev", `editor/extension-pack/`).

## Names are permanent

- Never change an extension's `name`, `publisher` or `displayName` without a recorded
  decision. A new name means a new listing: installs do not move over.
- Never remove an extension from the VS Code Marketplace. Removing it reserves its
  identifier and its display name for good, so neither can be published again. That is why
  the Doctor and the pack moved from `monte3l.m3l-doctor` and `monte3l.m3l` to their current
  identifiers in 1.2.1, and to their current display names in 1.2.2. To take a version
  down, unpublish it instead.

## What a release publishes

- release-please sets one version for the repository and writes it into both
  `extension/package.json` and `editor/extension-pack/package.json` (`extra-files` in
  `release-please-config.json`). Never edit `version` by hand.
- Each extension needs a `files` allowlist in its `package.json`, so vsce packs only what
  is listed. `node bin/check-editor-files.mjs` fails without one.
- The `publish-vscode` job of `.github/workflows/release.yml` publishes every released
  `.vsix` to both stores with no stored token: `vsce publish --oidc` and
  `ovsx publish --trusted-publishing`. It runs only when the repository variable
  `PUBLISH_VSCODE_EXTENSION` is `true`, and in the `release` environment, which a
  reviewer must approve.
- vsce and ovsx are pinned by `tools/publish-vscode/package-lock.json`, on the same
  versions as m3l-themes. Change them together.

## Trusted publishing differs per store

| Store | Scope of the trust | What a new extension needs |
| --- | --- | --- |
| VS Code Marketplace | The publisher: one policy names this repository, `release.yml` and the `release` environment, and covers every extension | Nothing more. The first OIDC publish creates the listing |
| Open VSX | Each extension | A first publish by hand with a token, then a trusted-publisher entry for that extension, before the workflow can publish it |

So a third extension, or a renamed one, publishes to the Marketplace from the workflow but
fails on Open VSX until someone does that manual first publish.
