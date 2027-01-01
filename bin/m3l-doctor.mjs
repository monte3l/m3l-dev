#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Enrico Lionello (enri3l), Giulia Montevecchi (giulmonte), monte3l
// SPDX-License-Identifier: MIT
/**
 * The Doctor CLI: the same read-only checks as the `m3l: Doctor` command in
 * VS Code, from extension/lib/checks.cjs, so CI and the editor agree.
 *
 *   node bin/m3l-doctor.mjs [--json] [--only a,b] [--skip a,b] [folder]
 *
 * The folder defaults to the git root of the current directory. Exits 1 when
 * any check fails; a warning or a skipped check does not fail the run. Exits
 * 2 when nothing was checked: the arguments are wrong, leave no check to run
 * or name a folder it cannot read, or every check was skipped. It never
 * installs or edits anything.
 */
import process from "node:process";
import { readdirSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import checks from "../extension/lib/checks.cjs";

const { runChecks, runCommand, summarize, CHECKS } = checks;

const USAGE = `Usage: node bin/m3l-doctor.mjs [--json] [--only ids] [--skip ids] [folder]

Checks this machine against the repository's baseline and only reports.
Checks: ${CHECKS.map((c) => c.id).join(", ")}.`;

/** Parses argv into options; throws on an unknown flag or an empty `--only`. */
export function parseArgs(argv) {
  const options = { json: false, only: null, skip: [], folder: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const list = () => {
      const value = argv[++i];
      if (value === undefined) throw new Error(`${arg} needs a comma-separated list of checks`);
      return value.split(",").map((s) => s.trim()).filter(Boolean);
    };
    if (arg === "--json") options.json = true;
    else if (arg === "--only") {
      options.only = list();
      if (options.only.length === 0) throw new Error("--only names no check");
    } else if (arg === "--skip") options.skip = list();
    else if (arg === "-h" || arg === "--help") options.help = true;
    else if (arg.startsWith("-")) throw new Error(`Unknown option ${arg}`);
    else options.folder = arg;
  }
  return options;
}

/** The installed VS Code extensions, from `code --list-extensions`, or null. */
async function installedExtensions() {
  const out = await runCommand("code", ["--list-extensions"]);
  if (!out.ok) return null;
  return out.stdout.split("\n").map((s) => s.trim().toLowerCase()).filter(Boolean);
}

const MARK = { pass: "  ok", warn: "warn", fail: "fail", skip: "skip" };

/** Formats results as the human-readable report. */
export function formatReport(results) {
  const lines = [];
  for (const r of results) {
    lines.push(`${MARK[r.status]}  ${r.title}: ${r.message}`);
    if (r.hint && (r.status === "fail" || r.status === "warn")) lines.push(`      ${r.hint}`);
  }
  const c = summarize(results);
  lines.push("", `${c.pass} passed, ${c.warn} warned, ${c.fail} failed, ${c.skip} skipped.`);
  return lines.join("\n");
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`${error.message}\n\n${USAGE}`);
    process.exitCode = 2;
    return;
  }
  if (options.help) {
    console.log(USAGE);
    return;
  }
  let root = options.folder ? resolve(options.folder) : null;
  if (!root) {
    const top = await runCommand("git", ["rev-parse", "--show-toplevel"]);
    root = top.ok ? top.stdout.trim() : process.cwd();
  }
  try {
    // In a folder that is missing or unreadable every check would skip.
    readdirSync(root);
  } catch (error) {
    console.error(`Cannot check ${root}: ${error.message}`);
    process.exitCode = 2;
    return;
  }
  let results;
  try {
    results = await runChecks({ root, installedExtensions }, options);
    if (results.length === 0) throw new Error("--only and --skip leave no check to run");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
    return;
  }
  const failed = results.some((r) => r.status === "fail");
  // One skip is fine, but a run of skips only, such as in the wrong folder,
  // checked nothing and must not read as healthy.
  const nothing = results.every((r) => r.status === "skip");
  if (options.json) {
    console.log(JSON.stringify({ ok: !failed && !nothing, root, results }, null, 2));
  } else {
    console.log(formatReport(results));
  }
  if (nothing) console.error(`Nothing was checked in ${root}: every check was skipped.`);
  process.exitCode = nothing ? 2 : failed ? 1 : 0;
}

// Run only when executed directly, so the helpers can be imported by tests.
// Compare real paths: a URL encodes a space, and Node resolves a symlink.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
