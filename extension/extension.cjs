// SPDX-FileCopyrightText: 2026 Enrico Lionello (enri3l), Giulia Montevecchi (giulmonte), monte3l
// SPDX-License-Identifier: MIT

/**
 * The M3L Dev Doctor extension: runs the checks in lib/checks.cjs for each
 * workspace folder and shows them in the status bar, the Problems view and
 * the "M3L Dev Doctor" output channel. It only reports: it never installs,
 * edits or fixes anything.
 */
"use strict";

const vscode = require("vscode");
const { join } = require("node:path");
const { runChecks, summarize } = require("./lib/checks.cjs");
const { plan } = require("./lib/present.cjs");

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

  async function doctor({ reveal = false } = {}) {
    if (running) return running;
    running = (async () => {
      const folders = vscode.workspace.workspaceFolders ?? [];
      diagnostics.clear();
      output.clear();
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
      if (reveal) output.show(true);
    })().finally(() => {
      running = null;
    });
    return running;
  }

  context.subscriptions.push(
    vscode.commands.registerCommand("m3l.doctor", () => doctor({ reveal: true })),
    vscode.extensions.onDidChange(() => doctor()),
    vscode.workspace.onDidChangeWorkspaceFolders(() => doctor()),
    vscode.workspace.onDidChangeConfiguration(() => doctor()),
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
