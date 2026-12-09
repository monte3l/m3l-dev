# Editor setup

The files in this folder set up VS Code the same way on every machine: the
same extensions, the same few settings and the same font. They are the
starters other monte3l repositories copy, and this repository uses them too,
as its own `.vscode/`.

| File | What it is |
| --- | --- |
| `vscode/extensions.json` | The recommended extensions. VS Code offers to install them when a folder opens. |
| `vscode/settings.json` | The shared workspace settings: the font, the colour theme, no ligatures, trailing whitespace shown, LF line ends. |
| `m3l.code-profile` | A VS Code profile built from the two files above, for setting up a whole editor rather than one folder. |
| `extension-pack/` | The `monte3l.m3l-dev` extension pack, which installs the recommended extensions in one step. |

The two starters are the source. `.vscode/`, the profile, the pack's list and
the Doctor's copy of the settings in `extension/starter/` are derived from
them, and the `Editor files` lane of the `verify` workflow fails when they
drift apart.

## The recommended extensions

| Extension | Why |
| --- | --- |
| `GitHub.vscode-github-actions` | Checks the workflow files under `.github/workflows/`. |
| `monte3l.m3l-themes` | The M3L Light and M3L Dark colour themes from m3l-themes. See [The colour theme](#the-colour-theme). |
| `monte3l.m3l-dev-doctor` | M3L Dev Doctor, which reports where the machine differs from these files. Its source is `extension/` in this repository. |
| `davidanson.vscode-markdownlint` | Lints Markdown files as you write them. |
| `esbenp.prettier-vscode` | Formats files with Prettier, which reads `.editorconfig`. |
| `dbaeumer.vscode-eslint` | Shows ESLint findings in the editor, in repositories that use ESLint. |
| `anthropic.claude-code` | Claude Code in the editor. |

## Set up a repository

1. Copy `vscode/extensions.json` and `vscode/settings.json` into the
   repository's `.vscode/` folder.
2. Commit them. VS Code then recommends the same extensions to everyone who
   opens the folder.

## Set up an editor

1. Install the font with `mise run fonts` in a clone of m3l-dev. See
   [The font](#the-font).
2. In VS Code, open the Profiles editor, choose **Import Profile...** and pick
   `editor/m3l.code-profile`. Create the profile, and VS Code installs its
   extensions into it.
3. Open a folder with that profile, or start VS Code with
   `code --profile m3l`.

## The colour theme

The settings set `workbench.colorTheme` to M3L Dark, the theme that
`monte3l.m3l-themes` contributes. They also name M3L Dark and M3L Light as the
preferred dark and light themes, so turning on **Window: Auto Detect Color
Scheme** follows the system appearance with the m3l pair. A repository whose
`.vscode/settings.json` sets another theme overrides the profile in that
folder.

The extension is on the Visual Studio Marketplace. It is not on Open VSX yet,
so VSCodium and other editors that use Open VSX cannot install it from the
Extensions view. They fall back to their default theme until it is there.

## The extension pack

`extension-pack/package.json` is an extension pack manifest with the id
`monte3l.m3l-dev`. Releases up to 1.2.0 used `monte3l.m3l`, an id the
Marketplace no longer accepts. It is not published to the Visual Studio
Marketplace or Open VSX yet, so the profile and `extensions.json` list each
extension on its own.
It is released with the Doctor extension, at the same version: release-please
bumps both, and the `Editor files` lane fails when the two versions differ or
the pack's `README.md` or `LICENSE` is missing. The Marketplace shows it as
M3L Dev, with the MONTE3L icon: `icon.png` and `BRAND-LICENSE.md` are copies of
the files in `design/source/brand/`, and the same lane fails when they differ
(`node bin/check-editor-files.mjs --write` copies them again). `README.md` is the pack's
Marketplace page. The release workflow packages it next to the Doctor,
attaches the `.vsix` to each GitHub release and sends it to both stores once
publishing is turned on.

Until it is in the stores, download `m3l-dev-<version>.vsix` from a release, or
package it with `npx @vscode/vsce package` in that folder, and install it with
`code --install-extension` on the file. Installing the `.vsix` has not been
tried yet.

## The font

The editor font is Atkinson Hyperlegible Mono, the monospace face of
m3l-design. `mise run fonts` runs `bin/install-fonts.mjs`, which downloads the
two variable font files (upright and italic) from the upstream repository at a
pinned commit, checks each against a SHA-256 recorded in the script, and only
then writes it to the user font folder. A second run changes nothing.

| Platform | Folder |
| --- | --- |
| macOS | `~/Library/Fonts` |
| Linux | `$XDG_DATA_HOME/fonts`, by default `~/.local/share/fonts`, then `fc-cache` refreshes fontconfig |
| Windows | Not supported yet: per-user fonts there also need a registry entry |

`node bin/install-fonts.mjs --check` reports whether the font is installed and
changes nothing. `--dir DIR` installs into another folder.

The font is licensed under the SIL Open Font License 1.1. Its copyright and
licence text are in `design/source/licenses/`.
