// SPDX-FileCopyrightText: 2026 Enrico Lionello (enri3l), Giulia Montevecchi (giulmonte), monte3l
// SPDX-License-Identifier: MIT

/**
 * The M3L Dev Doctor extension: runs the checks in lib/checks.cjs for each
 * workspace folder and shows them in the status bar, the Problems view and
 * the "M3L Dev Doctor" output channel. The checks only report. The one change
 * it can make is the "m3l: Apply Recommended Settings" command, which writes
 * the starter value of the settings a person picks, to the target they pick
 * (see docs/decisions/0004-doctor-applies-settings-on-request.md). It never
 * installs anything and never writes without that choice.
 */
"use strict";

const vscode = require("vscode");
const { join } = require("node:path");
const { runChecks, summarize } = require("./lib/checks.cjs");
const { plan } = require("./lib/present.cjs");
const { choices, driftOf, outcome, targetChoices } = require("./lib/apply.cjs");

/** @param {vscode.ExtensionContext} context */
function activate(context) {
  const diagnostics = vscode.languages.createDiagnosticCollection("m3l-doctor");
  const output = vscode.window.createOutputChannel("M3L Dev Doctor");
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 0);
  status.command = "m3l.doctor";
  status.name = "M3L Dev Doctor";
  context.subscriptions.push(diagnostics, output, status);

  const SEVERITY = {
    error: vscode.DiagnosticSeverity.Error,
    warning: vscode.DiagnosticSeverity.Warning,
    information: vscode.DiagnosticSeverity.Information,
  };

  const installedExtensions = async () =>
    vscode.extensions.all.map((e) => e.id.toLowerCase());

  let running = null;
  // The settings drift of the last run, per workspace folder.
  const drifts = new Map();
  // True while the apply command writes, so each write does not start a run.
  let applying = false;

  async function doctor({ reveal = false } = {}) {
    if (running) return running;
    running = (async () => {
      const folders = vscode.workspace.workspaceFolders ?? [];
      diagnostics.clear();
      output.clear();
      drifts.clear();
      status.text = "$(sync~spin) m3l";
      status.show();
      const all = [];
      for (const folder of folders) {
        if (folder.uri.scheme !== "file") continue;
        const root = folder.uri.fsPath;
        // The value VS Code uses for each key in this folder, after user,
        // profile, workspace and folder settings. A key no installed extension
        // declares reads as undefined, which the check reports as not set.
        const effectiveSettings = async (keys) => {
          const config = vscode.workspace.getConfiguration(undefined, folder.uri);
          return Object.fromEntries(keys.map((key) => [key, config.get(key)]));
        };
        const results = await runChecks({ root, installedExtensions, effectiveSettings });
        all.push(...results);
        const drift = driftOf(results);
        if (drift.length > 0) drifts.set(folder.uri.toString(), { folder, drift });
        const p = plan(results);
        output.appendLine(`M3L Dev Doctor: ${root}`);
        for (const line of p.lines) output.appendLine(line);
        output.appendLine("");
        const byFile = new Map();
        for (const d of p.diagnostics) {
          const uri = d.file ? vscode.Uri.file(join(root, d.file)) : folder.uri;
          const key = uri.toString();
          if (!byFile.has(key)) byFile.set(key, { uri, items: [] });
          const diagnostic = new vscode.Diagnostic(
            new vscode.Range(0, 0, 0, 0),
            d.message,
            SEVERITY[d.severity],
          );
          diagnostic.source = "M3L Dev Doctor";
          diagnostic.code = d.code;
          byFile.get(key).items.push(diagnostic);
        }
        for (const { uri, items } of byFile.values()) diagnostics.set(uri, items);
      }
      const counts = summarize(all);
      const s = plan(all).status;
      status.text = s.text;
      status.tooltip = `M3L Dev Doctor: ${counts.pass} passed, ${counts.warn} warned, ${counts.fail} failed, ${counts.skip} skipped. Click to run again.`;
      status.backgroundColor =
        counts.fail > 0
          ? new vscode.ThemeColor("statusBarItem.errorBackground")
          : counts.warn > 0
            ? new vscode.ThemeColor("statusBarItem.warningBackground")
            : undefined;
      if (reveal) {
        output.show(true);
        // Offer to apply only after a run someone asked for, never after a
        // run that a file or setting change started.
        if (drifts.size > 0) offerToApply();
      }
    })().finally(() => {
      running = null;
    });
    return running;
  }

  async function offerToApply() {
    const count = [...drifts.values()].reduce((n, d) => n + d.drift.length, 0);
    const pick = await vscode.window.showWarningMessage(
      `M3L Dev Doctor: ${count} ${count === 1 ? "setting differs" : "settings differ"} from the m3l starter.`,
      "Apply All...",
      "Choose...",
    );
    if (pick === "Apply All...") await applySettings({ all: true });
    else if (pick === "Choose...") await applySettings({ all: false });
  }

  /**
   * Asks which folder (when several differ), which target and, unless `all`,
   * which settings, then writes the starter value of each chosen setting.
   * Pressing Escape at any step writes nothing.
   */
  async function applySettings({ all = false } = {}) {
    if (running) await running;
    if (drifts.size === 0) await doctor();
    const entries = [...drifts.values()];
    if (entries.length === 0) {
      vscode.window.showInformationMessage("M3L Dev Doctor: every starter setting already matches.");
      return;
    }
    let entry = entries[0];
    if (entries.length > 1) {
      const picked = await vscode.window.showQuickPick(
        entries.map((e) => ({ label: e.folder.name, description: `${e.drift.length} settings differ`, entry: e })),
        { title: "M3L Dev Doctor: apply settings for which folder?" },
      );
      if (!picked) return;
      entry = picked.entry;
    }
    const { folder, drift } = entry;
    const target = await vscode.window.showQuickPick(targetChoices(folder.name), {
      title: "M3L Dev Doctor: where should the starter values go?",
    });
    if (!target) return;
    const config = vscode.workspace.getConfiguration(undefined, folder.uri);
    let items = choices(drift, (key) => config.inspect(key), target.id);
    if (!all) {
      const picked = await vscode.window.showQuickPick(items, {
        title: `M3L Dev Doctor: apply which settings to ${target.label.toLowerCase()}?`,
        canPickMany: true,
      });
      if (!picked || picked.length === 0) return;
      items = picked;
    }
    const scope =
      target.id === "user" ? vscode.ConfigurationTarget.Global : vscode.ConfigurationTarget.WorkspaceFolder;
    const done = { applied: [], overridden: [], failed: [] };
    applying = true;
    try {
      for (const item of items) {
        try {
          await config.update(item.key, item.want, scope);
          done.applied.push(item.key);
          if (item.overridden) done.overridden.push(item.key);
        } catch (error) {
          done.failed.push({ key: item.key, error: error?.message ?? String(error) });
        }
      }
    } finally {
      applying = false;
    }
    const { severity, text } = outcome(done, target.id);
    output.appendLine(text);
    if (severity === "error") vscode.window.showErrorMessage(text);
    else if (severity === "warning") vscode.window.showWarningMessage(text);
    else vscode.window.showInformationMessage(text);
    await doctor();
  }

  context.subscriptions.push(
    vscode.commands.registerCommand("m3l.doctor", () => doctor({ reveal: true })),
    vscode.commands.registerCommand("m3l.applySettings", () => applySettings()),
    vscode.extensions.onDidChange(() => doctor()),
    vscode.workspace.onDidChangeWorkspaceFolders(() => doctor()),
    vscode.workspace.onDidChangeConfiguration(() => {
      if (!applying) doctor();
    }),
  );

  // Run again when a file the checks read changes.
  for (const glob of [
    "mise.toml",
    "mise.lock",
    ".editorconfig",
    ".vscode/extensions.json",
    ".vscode/settings.json",
    "editor/vscode/extensions.json",
    "design/SHA256SUMS",
  ]) {
    const watcher = vscode.workspace.createFileSystemWatcher(`**/${glob}`);
    watcher.onDidChange(() => doctor());
    watcher.onDidCreate(() => doctor());
    watcher.onDidDelete(() => doctor());
    context.subscriptions.push(watcher);
  }

  doctor();
}

function deactivate() {}

module.exports = { activate, deactivate };
