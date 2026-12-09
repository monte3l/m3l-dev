# M3L Dev

The VS Code extensions every monte3l project recommends, installed together.

Installing this pack installs each extension below in one step.

| Extension | Why |
| --- | --- |
| `GitHub.vscode-github-actions` | Checks the workflow files under `.github/workflows/` |
| `monte3l.m3l-themes` | The M3L Light and M3L Dark colour themes |
| `monte3l.m3l-dev-doctor` | M3L Dev Doctor, which reports where a machine differs from the m3l baseline |
| `davidanson.vscode-markdownlint` | Lints Markdown files as you write them |
| `esbenp.prettier-vscode` | Formats files with Prettier, which reads `.editorconfig` |
| `dbaeumer.vscode-eslint` | Shows ESLint findings in the editor, in repositories that use ESLint |
| `anthropic.claude-code` | Claude Code in the editor |

The list is kept in step with the editor starters in
[monte3l/m3l-dev](https://github.com/monte3l/m3l-dev/tree/main/editor), and CI
fails when the two differ. The pack carries no code and no settings of its
own, so it does not switch the colour theme. The shared settings and font are
in the `m3l` profile in that folder.

## Icon

The icon is the MONTE3L logo. It is not under the MIT licence that covers the
pack: `BRAND-LICENSE.md` in the pack gives its terms.
