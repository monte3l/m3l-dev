# design/ -- m3l-design, vendored

This repository follows **m3l-design**, the shared design system for
everything published under the `monte3l` GitHub org.

- **Source:** [github.com/monte3l/m3l-design](https://github.com/monte3l/m3l-design)
- **Version copied:** `v1.6.1`
- **Last re-synced:** 2026-12-08
- **Tier:** vendored

## What "vendored tier" means here

This repository publishes a docs site, so it carries a copy of the system:
`source/`, `tokens.css` and `SHA256SUMS`, replaced wholesale by
`bin/sync-design.sh` from an m3l-design checkout. The docs kit in
`source/docs-kit/` builds the site, and its `--check` verifies the copy
against `SHA256SUMS`. Never edit them by hand: local divergence belongs in
`design/local/`, which a re-sync never touches.
