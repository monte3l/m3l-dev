# M3L Dev

The VS Code extensions every monte3l project recommends, installed together.

Installing this pack installs each extension below in one step.

| Extension | Why |
| --- | --- |
| `EditorConfig.EditorConfig` | Applies `.editorconfig`, which every monte3l repository carries |
| `hverlin.mise-vscode` | Uses the tools that `mise.toml` and `mise.lock` pin, so the editor runs the same Node as CI |
| `GitHub.vscode-github-actions` | Checks the workflow files under `.github/workflows/` |
| `monte3l.m3l-themes` | The M3L Light and M3L Dark colour themes |

The list is kept in step with the editor starters in
[monte3l/m3l-dev](https://github.com/monte3l/m3l-dev/tree/main/editor), and CI
fails when the two differ. The pack carries no code and no settings of its
own, so it does not switch the colour theme. The shared settings and font are
in the `m3l` profile in that folder.

## Icon

The icon is the MONTE3L logo. It is not under the MIT licence that covers the
pack: `BRAND-LICENSE.md` in the pack gives its terms.
