# M3L Dev Doctor

M3L Dev Doctor checks a machine against a monte3l repository's toolchain and editor
baseline, and tells you where it differs. The checks only report. The one thing
it can change is your editor settings, and only when you ask: it then writes
the starter values you pick, to the place you pick. It never installs anything.

The same checks run in two places: the `m3l: Doctor` command in VS Code, and
the `bin/m3l-doctor.mjs` CLI that CI runs. Both read the code in
`extension/lib/checks.cjs`, so the editor and CI give the same answer.

## What it checks

| Check | Passes when | Reads |
| --- | --- | --- |
| `mise` | mise is on `PATH` and at least the `min_version` in `mise.toml` | `mise.toml` |
| `tools` | Every tool in `mise.toml` is in `mise.lock` and installed at that version | `mise.toml`, `mise.lock` |
| `signing` | git signs commits: `commit.gpgsign` is true and `user.signingkey` is set | git config |
| `extensions` | Every extension that `.vscode/extensions.json` recommends is installed | `.vscode/extensions.json`, else `editor/vscode/extensions.json` |
| `settings` | Every setting in the m3l starter has the starter's value: in VS Code the value the editor uses for the folder, in the CLI the value in `.vscode/settings.json` | The Doctor's copy of `editor/vscode/settings.json`, `.vscode/settings.json` |
| `editorconfig` | `.editorconfig` says `root = true`, so no file above the repository applies | `.editorconfig` |
| `design` | Every file of the vendored m3l-design copy matches `design/SHA256SUMS` | `design/` |

Each check ends as **pass**, **warn**, **fail** or **skip**. A check skips when
the repository has nothing for it to read, such as a repository with no
`design/` folder. Only a fail makes the CLI exit with status 1.

The `tools` check asks mise which tools are installed. When mise is missing or
`mise ls` gives an error, the check fails and shows mise's message, because
nothing was compared. So a machine without mise has two failures, `mise` and
`tools`.

The `extensions` check needs the list of installed
extensions. The extension reads it from VS Code. The CLI runs
`code --list-extensions`, and skips that part when `code` is not on `PATH`, as
in CI.

The `settings` check compares with the m3l starter, `editor/vscode/settings.json`.
The Doctor ships a copy of it in `extension/starter/settings.json`, which the
`Editor files` lane keeps equal to the starter, so it checks any repository,
not only m3l-dev. In VS Code it reads the value the editor uses for each
starter setting in the folder, after user, profile, workspace and folder
settings, so it also finds a setting that `.vscode/settings.json` sets but a
folder setting overrides. The CLI cannot read VS Code's settings, so it
compares the repository's `.vscode/settings.json` instead, and skips when there
is none. A setting the starter does not name is the repository's own choice and
is not reported. A difference is a warning, not a failure. In VS Code you can
apply the starter values, as the next section shows.

## Use it in VS Code

The extension starts when the workspace has a `mise.toml` or a
`design/SHA256SUMS`, and runs the checks once. It runs them again when one of
the files it reads changes, when a setting changes, or when an extension is
installed or removed.

- The status bar shows `m3l` with a check mark, or the number of failed or
  warned checks. Click it to run the checks again.
- The Problems view lists each failed or warned check on the file that states
  what was expected, such as `mise.lock`. The `signing` check is about the
  machine, so it sits on the workspace folder.
- **m3l: Doctor** in the Command Palette runs the checks and opens the
  **M3L Dev Doctor** output channel with the full report and a hint for each
  problem.

The extension is on the Visual Studio Marketplace and Open VSX as M3L Dev
Doctor (`monte3l.m3l-dev-doctor`): install it from the Extensions view. Its
version follows the m3l-dev release, which release-please writes
into `extension/package.json`. Each m3l-dev release attaches it to the GitHub
release as `m3l-dev-doctor-<version>.vsix`, with a build provenance attestation
you can check with
`gh attestation verify m3l-dev-doctor-<version>.vsix --repo monte3l/m3l-dev`.
Install that file with `code --install-extension m3l-dev-doctor-<version>.vsix`.

Its id is `monte3l.m3l-dev-doctor`. Releases up to 1.2.0 used
`monte3l.m3l-doctor`, an id the Marketplace no longer accepts. If you installed
that one, uninstall it and install `monte3l.m3l-dev-doctor`: the old id gets no
updates.

The release workflow publishes that same file to both stores through Trusted
Publishing, with no stored token: each store accepts only `release.yml` of
this repository, in the `release` environment.

To build it yourself from a clone of m3l-dev:

```sh
cd extension
npx @vscode/vsce package --no-dependencies --out m3l-dev-doctor.vsix
code --install-extension m3l-dev-doctor.vsix
```

## Apply the recommended settings

When the `settings` check finds differences, **m3l: Doctor** offers to fix
them: **Apply All...** or **Choose...**. **m3l: Apply Recommended Settings** in
the Command Palette does the same at any time. Nothing is written until you
answer each step, and Escape at any step writes nothing.

1. With several workspace folders that differ, pick the folder.
2. Pick where the starter values go:

   | Target | Writes to | Use it when |
   | --- | --- | --- |
   | **User settings** | Your user settings in the active profile | You want the m3l values in every folder you open. This is the first choice. |
   | **This folder's settings** | The folder's `.vscode/settings.json` | The repository should carry the values. The file is usually committed, so the change shows in `git status`. |

3. With **Choose...** or the command, pick the settings. Each line shows the
   value in use and the starter value.

VS Code uses the most specific value: a folder setting wins over a workspace
setting, which wins over a user setting. A user value has no effect on a key
that a workspace or folder setting already names. The list marks those keys
and leaves them unpicked, and the message after applying names any that still
differ, so apply them to this folder's settings instead. The Doctor runs again
after the write. Undo a change in the Settings editor.

The CLI cannot apply settings: it only reports. With `--json`, a settings
warning also carries `drift`, a list of `{ key, want, got }`.

## Icon

The icon is the MONTE3L logo. It is not under the MIT licence that covers the
extension: `BRAND-LICENSE.md` next to it gives its terms. Both are copies of
the files in `design/source/brand/`, and the `Editor files` lane fails when
they differ.

## Use the CLI

```sh
# All checks, for the git repository you are in
node bin/m3l-doctor.mjs

# Some checks, another folder, JSON output
node bin/m3l-doctor.mjs --only tools,design --json ../m3l-themes

# Everything except the machine's git signing setup
node bin/m3l-doctor.mjs --skip signing
```

The exit status is 0 when nothing failed, 1 when a check failed and 2 when
nothing was checked. Status 2 means a bad argument, a folder that is missing or
cannot be read, `--only` or `--skip` values that leave no check to run, or a run
where every check was skipped.

`--json` prints `{ ok, root, results }`, where `ok` is true only when the exit
status is 0. With a bad argument or folder it prints no JSON, only the error.
Each result has `id`, `title`, `status`, `message` and, when there is one, `file`, `hint` and `drift`.

## What it does not do

- **Fix anything but settings.** It does not install mise or tools, change git
  config, install extensions or re-sync m3l-design. Settings are the one
  exception, and only on request: the extension writes a setting only after
  you pick it and where it goes.
- **Compare the m3l-design copy with the newest release.** It checks that the
  copy is intact and names its version. Finding the newest release needs the
  network, and the checks stay offline.
- **Check which profile is active.** VS Code gives an extension no way to
  read which profile is in use, so there is no `profile` check. The m3l
  profile, `editor/m3l.code-profile`, is built from the two starters, and the
  `Editor files` lane keeps it that way. The `settings` and `extensions`
  checks compare what is in effect with those starters, so they report what
  the profile would have set, whichever profile is open.
