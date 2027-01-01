// SPDX-FileCopyrightText: 2026 Enrico Lionello (enri3l), Giulia Montevecchi (giulmonte), monte3l
// SPDX-License-Identifier: MIT
//
// Tests for the Doctor checks (extension/lib/checks.cjs), the extension's
// presentation (extension/lib/present.cjs), its apply-settings plan
// (extension/lib/apply.cjs) and the CLI (bin/m3l-doctor.mjs).
// Commands are faked, so the tests need neither mise, git config nor VS Code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import checks from "../extension/lib/checks.cjs";
import present from "../extension/lib/present.cjs";
import apply from "../extension/lib/apply.cjs";
import { parseArgs, formatReport } from "../bin/m3l-doctor.mjs";

const { runChecks, parseJsonc, parseMiseToml, parseMiseLock, compareVersions, settingsDrift, summarize } = checks;

/** The m3l starter settings, as text and as an object. */
const STARTER_TEXT = readFileSync(join(import.meta.dirname, "..", "editor", "vscode", "settings.json"), "utf8");
const STARTER = JSON.parse(STARTER_TEXT);

const MISE_TOML = `min_version = "2026.11.16"

[tools]
node = "26.14.0"
pnpm = "12.25.1"
`;

const MISE_LOCK = `lockfile_version = 5

[[tools.node]]
version = "26.14.0"

[tools.node."platforms.linux-x64"]
checksum = "sha256:00"

[[tools.pnpm]]
version = "12.25.1"
`;

function current(node = "26.14.0", pnpm = "12.25.1", installed = true) {
  return JSON.stringify({
    node: [{ version: node, installed, active: true }],
    pnpm: [{ version: pnpm, installed, active: true }],
  });
}

/** A temporary repository with the given files. */
function repo(files) {
  const root = mkdtempSync(join(tmpdir(), "m3l-doctor-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

/** A fake `run` answering from a table keyed by "cmd arg arg". */
function fakeRun(table) {
  return async (cmd, args) => {
    const key = [cmd, ...args.filter((a, i) => !(args[i - 1] === "-C" || a === "-C"))].join(" ");
    const hit = table[key];
    if (hit === undefined) return { ok: false, stdout: "", stderr: "not found" };
    return { ok: true, stdout: hit, stderr: "" };
  };
}

const HEALTHY = {
  "mise --version": "2026.11.16 linux-x64 (2026-11-30)\n",
  "mise ls --current --json": current(),
  "git --version": "git version 2.50.0\n",
  "git config --get commit.gpgsign": "true\n",
  "git config --get user.signingkey": "~/.ssh/id_ed25519.pub\n",
  "git config --get gpg.format": "ssh\n",
};

function byId(results) {
  return Object.fromEntries(results.map((r) => [r.id, r]));
}

test("parsers read mise.toml, mise.lock and JSONC", () => {
  assert.deepEqual(parseMiseToml(MISE_TOML), {
    minVersion: "2026.11.16",
    tools: { node: "26.14.0", pnpm: "12.25.1" },
  });
  assert.deepEqual(parseMiseLock(MISE_LOCK), { node: ["26.14.0"], pnpm: ["12.25.1"] });
  assert.deepEqual(
    parseJsonc('{\n  // comment\n  "recommendations": ["a.b", "c//d", /* x */],\n}\n'),
    { recommendations: ["a.b", "c//d"] },
  );
  assert.equal(compareVersions("2026.11.16", "2026.11.16"), 0);
  assert.equal(compareVersions("2026.9.1", "2026.11.16"), -1);
  assert.equal(compareVersions("2027.1.0", "2026.11.16"), 1);
});

test("a healthy machine passes every check", async () => {
  const root = repo({
    "mise.toml": MISE_TOML,
    "mise.lock": MISE_LOCK,
    ".editorconfig": "root = true\n",
    ".vscode/extensions.json": '{ "recommendations": ["EditorConfig.EditorConfig"] }',
    ".vscode/settings.json": STARTER_TEXT,
  });
  try {
    const results = await runChecks({
      root,
      run: fakeRun(HEALTHY),
      installedExtensions: async () => ["editorconfig.editorconfig"],
    });
    const r = byId(results);
    assert.equal(r.mise.status, "pass");
    assert.equal(r.tools.status, "pass");
    assert.equal(r.signing.status, "pass");
    assert.equal(r.extensions.status, "pass");
    assert.equal(r.settings.status, "pass");
    assert.equal(r.settings.file, ".vscode/settings.json");
    assert.equal(r.editorconfig.status, "pass");
    assert.equal(r.design.status, "skip");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("drift fails or warns, and names the file to look at", async () => {
  const root = repo({
    "mise.toml": MISE_TOML,
    "mise.lock": MISE_LOCK,
    ".editorconfig": "[*]\nindent_size = 2\n",
    "editor/vscode/extensions.json": '{ "recommendations": ["monte3l.m3l"] }',
  });
  try {
    const results = await runChecks({
      root,
      run: fakeRun({
        ...HEALTHY,
        "mise --version": "2026.9.1 macos-arm64\n",
        "mise ls --current --json": current("24.1.0"),
        "git config --get commit.gpgsign": "false\n",
      }),
      installedExtensions: async () => [],
    });
    const r = byId(results);
    assert.equal(r.mise.status, "fail");
    assert.match(r.mise.message, /older than min_version 2026\.11\.16/);
    assert.equal(r.tools.status, "fail");
    assert.match(r.tools.message, /node is 24\.1\.0, the lock says 26\.14\.0/);
    assert.equal(r.tools.file, "mise.lock");
    assert.equal(r.signing.status, "fail");
    assert.equal(r.signing.file, undefined);
    assert.equal(r.extensions.status, "warn");
    assert.equal(r.extensions.file, "editor/vscode/extensions.json");
    assert.equal(r.editorconfig.status, "warn");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("editorconfig passes on root = true without the EditorConfig extension", async () => {
  const root = repo({ ".editorconfig": "root = true\n" });
  try {
    const results = await runChecks({
      root,
      run: fakeRun(HEALTHY),
      installedExtensions: async () => [],
    }, { only: ["editorconfig"] });
    const [r] = results;
    assert.equal(r.status, "pass");
    assert.equal(r.file, ".editorconfig");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("missing mise, a tool not installed and a stale lock fail", async () => {
  const root = repo({
    "mise.toml": MISE_TOML.replace('pnpm = "12.25.1"', 'pnpm = "12.26.0"'),
    "mise.lock": MISE_LOCK,
  });
  try {
    const noMise = byId(await runChecks({ root, run: fakeRun({}) }, { only: ["mise", "tools"] }));
    assert.equal(noMise.mise.status, "fail");
    // Not a skip: with `--only tools` that would exit 0 with nothing compared.
    assert.equal(noMise.tools.status, "fail");

    const r = byId(
      await runChecks(
        { root, run: fakeRun({ ...HEALTHY, "mise ls --current --json": current("26.14.0", "12.25.1", false) }) },
        { only: ["tools"] },
      ),
    );
    assert.equal(r.tools.status, "fail");
    assert.match(r.tools.message, /node 26\.14\.0 is not installed/);
    assert.match(r.tools.message, /pnpm 12\.26\.0 is not in mise\.lock/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the Doctor ships the starter settings it compares with", () => {
  assert.equal(readFileSync(checks.STARTER_SETTINGS, "utf8"), STARTER_TEXT);
});

test("settingsDrift lists starter keys that differ, and ignores a repository's own keys", () => {
  const starter = { a: 1, b: { x: [1, 2], y: "z" }, c: false };
  assert.deepEqual(settingsDrift(starter, { ...starter, extra: true }), []);
  // Object keys in another order are the same value.
  assert.deepEqual(settingsDrift(starter, { c: false, b: { y: "z", x: [1, 2] }, a: 1 }), []);
  assert.deepEqual(settingsDrift(starter, { a: 2, b: { x: [2, 1], y: "z" } }), [
    { key: "a", want: 1, got: 2 },
    { key: "b", want: { x: [1, 2], y: "z" }, got: { x: [2, 1], y: "z" } },
    { key: "c", want: false, got: undefined },
  ]);
});

test("the settings check compares .vscode/settings.json with the starter when VS Code is absent", async () => {
  const drifted = { ...STARTER, "editor.fontLigatures": true, "editor.tabSize": 4 };
  delete drifted["workbench.colorTheme"];
  const cases = [
    [{ ".vscode/settings.json": STARTER_TEXT }, "pass", /All 9 starter settings match in \.vscode\/settings\.json/],
    [
      { ".vscode/settings.json": `// edited\n${JSON.stringify(drifted, null, 2)}` },
      "warn",
      /2 of 9 starter settings differ in \.vscode\/settings\.json: editor\.fontLigatures is true \(starter: false\); workbench\.colorTheme is not set \(starter: "M3L Dark"\)\./,
    ],
    [{ ".vscode/settings.json": "{" }, "fail", /\.vscode\/settings\.json is not valid JSON/],
    [{ ".vscode/settings.json": "[]" }, "fail", /is not a JSON object of settings/],
    [{}, "skip", /No \.vscode\/settings\.json, and VS Code's settings cannot be read here/],
  ];
  for (const [files, status, message] of cases) {
    const root = repo(files);
    try {
      const [r] = await runChecks({ root }, { only: ["settings"] });
      assert.equal(r.status, status, r.message);
      assert.match(r.message, message);
      if (status !== "skip") assert.equal(r.file, ".vscode/settings.json");
      if (status === "warn") assert.match(r.hint, /editor\/vscode\/settings\.json/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

test("the settings check compares VS Code's effective settings with the starter in the editor", async () => {
  const root = repo({ ".vscode/settings.json": STARTER_TEXT });
  try {
    const asked = [];
    const effective = (values) => async (keys) => {
      asked.push(keys);
      return values;
    };
    let [r] = await runChecks({ root, effectiveSettings: effective({ ...STARTER }) }, { only: ["settings"] });
    assert.equal(r.status, "pass");
    assert.match(r.message, /match in VS Code's settings for this folder/);
    assert.deepEqual(asked[0], Object.keys(STARTER));

    // The repository's file matches, but the editor uses other values: a user,
    // profile or folder setting, or an extension that is not installed.
    const many = Object.fromEntries(Object.keys(STARTER).map((k) => [k, undefined]));
    [r] = await runChecks({ root, effectiveSettings: effective(many) }, { only: ["settings"] });
    assert.equal(r.status, "warn");
    assert.match(r.message, /^9 of 9 starter settings differ in VS Code's settings for this folder: editor\.fontFamily is not set/);
    assert.match(r.message, /; and 4 more\.$/);
    assert.equal(r.file, ".vscode/settings.json");
    // The warning carries every differing key, not only the five it names,
    // so the extension can offer to apply them.
    assert.equal(r.drift.length, 9);
    assert.deepEqual(r.drift[0], { key: "editor.fontFamily", want: STARTER["editor.fontFamily"], got: undefined });
    assert.match(r.hint, /m3l: Apply Recommended Settings/);

    [r] = await runChecks({ root, effectiveSettings: effective(["nope"]) }, { only: ["settings"] });
    assert.equal(r.status, "skip");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  // With no settings file, the result sits on the folder, not on a file.
  const bare = repo({});
  try {
    const long = { ...STARTER, "editor.fontFamily": "x".repeat(80) };
    const [r] = await runChecks({ root: bare, effectiveSettings: async () => long }, { only: ["settings"] });
    assert.equal(r.status, "warn");
    assert.equal(r.file, undefined);
    assert.match(r.message, /editor\.fontFamily is "x{56}\.\.\. \(starter:/);
  } finally {
    rmSync(bare, { recursive: true, force: true });
  }
});

test("the design check verifies the vendored copy against SHA256SUMS", async () => {
  const body = "tokens\n";
  const sum = createHash("sha256").update(body).digest("hex");
  const root = repo({
    "design/README.md": "- **Version copied:** `v1.6.0`\n",
    "design/tokens.css": body,
    "design/SHA256SUMS": `${sum}  tokens.css\n${"0".repeat(64)}  source/gone.md\n`,
  });
  try {
    const r = byId(await runChecks({ root, run: fakeRun({}) }, { only: ["design"] }));
    assert.equal(r.design.status, "fail");
    assert.match(r.design.message, /v1\.6\.0/);
    assert.match(r.design.message, /source\/gone\.md \(missing\)/);
    assert.doesNotMatch(r.design.message, /tokens\.css/);

    writeFileSync(join(root, "design/SHA256SUMS"), `${sum}  tokens.css\n`);
    const ok = byId(await runChecks({ root, run: fakeRun({}) }, { only: ["design"] }));
    assert.equal(ok.design.status, "pass");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Found by the fast-check properties in tools/fuzz/properties.js. These
// examples keep the fixes covered on every lane, without the library.
test("inputs the fuzz tests found: JSONC strings, odd mise ls output, SHA256SUMS paths", async () => {
  assert.deepEqual(parseJsonc('{ "a": ",}", "b": [",]", 1,], }'), { a: ",}", b: [",]", 1] });

  const root = repo({
    "mise.toml": MISE_TOML,
    "mise.lock": MISE_LOCK,
    "design/sub/file.txt": "x\n",
    "design/SHA256SUMS": `${"0".repeat(64)}  sub\n${"0".repeat(64)}  ../mise.toml\n`,
  });
  try {
    for (const listing of ["null", "[]", '{ "node": [null], "pnpm": "x" }']) {
      const r = byId(
        await runChecks(
          { root, run: fakeRun({ ...HEALTHY, "mise ls --current --json": listing }) },
          { only: ["tools"] },
        ),
      );
      assert.doesNotMatch(r.tools.message, /check itself failed/, listing);
    }
    const d = byId(await runChecks({ root, run: fakeRun({}) }, { only: ["design"] }));
    assert.equal(d.design.status, "fail");
    assert.match(d.design.message, /sub \(not a file\)/);
    assert.match(d.design.message, /\.\.\/mise\.toml \(outside design\/\)/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("nothing to read means skip, and an unknown check id throws", async () => {
  const root = repo({});
  try {
    const results = await runChecks({ root, run: fakeRun({}) }, { skip: ["signing"] });
    assert.deepEqual(
      results.map((r) => r.status),
      ["skip", "skip", "skip", "skip", "skip", "skip"],
    );
    await assert.rejects(runChecks({ root }, { only: ["nope"] }), /Unknown check "nope"/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a check that throws becomes a fail result", async () => {
  const root = repo({ "mise.toml": MISE_TOML });
  try {
    const r = byId(
      await runChecks(
        { root, run: async () => { throw new Error("boom"); } },
        { only: ["mise"] },
      ),
    );
    assert.equal(r.mise.status, "fail");
    assert.match(r.mise.message, /boom/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("present.plan maps results to diagnostics and the status bar", () => {
  const results = [
    { id: "tools", title: "Locked tools", status: "fail", message: "x.", file: "mise.lock", hint: "Run it." },
    { id: "signing", title: "Commit signing", status: "warn", message: "y." },
    { id: "design", title: "m3l-design copy", status: "pass", message: "z.", file: "design/README.md" },
  ];
  const p = present.plan(results);
  assert.deepEqual(
    p.diagnostics.map((d) => [d.file, d.severity, d.code]),
    [["mise.lock", "error", "tools"], [null, "warning", "signing"]],
  );
  assert.equal(p.status.text, "$(error) m3l: 1");
  assert.equal(present.plan([results[2]]).status.text, "$(check) m3l");
  assert.equal(present.plan([results[1]]).status.text, "$(warning) m3l: 1");
  assert.deepEqual(summarize(results), { pass: 1, warn: 1, fail: 1, skip: 0 });
});

test("apply.driftOf returns the settings drift of a warning only", () => {
  const drift = [{ key: "files.eol", want: "\n", got: "\r\n" }];
  assert.deepEqual(apply.driftOf([{ id: "mise", status: "pass" }, { id: "settings", status: "warn", drift }]), drift);
  assert.deepEqual(apply.driftOf([{ id: "settings", status: "pass" }]), []);
  assert.deepEqual(apply.driftOf([{ id: "settings", status: "warn" }]), []);
  assert.deepEqual(apply.driftOf([]), []);
});

test("apply.overridingScope finds the scope that wins over the target", () => {
  assert.equal(apply.overridingScope(undefined, "user"), null);
  assert.equal(apply.overridingScope({ globalValue: 1 }, "user"), null);
  assert.equal(apply.overridingScope({ workspaceValue: 1 }, "user"), "workspace");
  assert.equal(apply.overridingScope({ workspaceValue: 1, workspaceFolderValue: 2 }, "user"), "folder");
  // Nothing in the inspection beats a folder setting.
  assert.equal(apply.overridingScope({ workspaceValue: 1, workspaceFolderValue: 2 }, "folder"), null);
});

test("apply.choices picks every key a write would fix, and flags the overridden ones", () => {
  const drift = [
    { key: "files.eol", want: "\n", got: "\r\n" },
    { key: "editor.fontLigatures", want: false, got: undefined },
  ];
  const inspections = { "files.eol": { workspaceFolderValue: "\r\n" } };
  const user = apply.choices(drift, (k) => inspections[k], "user");
  assert.deepEqual(
    user.map((c) => [c.label, c.description, c.picked, c.overridden]),
    [
      ["files.eol", '"\\r\\n" to "\\n"', false, "folder"],
      ["editor.fontLigatures", "not set to false", true, null],
    ],
  );
  assert.match(user[0].detail, /A folder setting overrides this key/);
  assert.equal(user[1].detail, undefined);
  assert.deepEqual(user.map((c) => c.want), ["\n", false]);
  const folder = apply.choices(drift, (k) => inspections[k], "folder");
  assert.deepEqual(folder.map((c) => c.picked), [true, true]);
});

test("apply.targetChoices offers user settings first, then the folder", () => {
  const t = apply.targetChoices("m3l-dev");
  assert.deepEqual(t.map((c) => c.id), ["user", "folder"]);
  assert.match(t[1].description, /^m3l-dev: \.vscode\/settings\.json/);
});

test("apply.outcome words the result and picks its severity", () => {
  let o = apply.outcome({ applied: ["files.eol"], overridden: [], failed: [] }, "user");
  assert.equal(o.severity, "information");
  assert.equal(o.text, "M3L Dev Doctor: Applied 1 starter setting to user settings.");
  o = apply.outcome({ applied: ["a", "b"], overridden: ["b"], failed: [] }, "user");
  assert.equal(o.severity, "warning");
  assert.match(o.text, /Applied 2 starter settings to user settings\. A workspace or folder setting still overrides b: apply it to this folder's settings instead\./);
  o = apply.outcome({ applied: [], overridden: ["a", "b"], failed: [{ key: "c", error: "nope" }] }, "folder");
  assert.equal(o.severity, "error");
  assert.match(o.text, /Applied no setting\. .*overrides a, b: apply them .* Could not write c \(nope\)\./);
});

test("the CLI parses its arguments and formats a report", () => {
  assert.deepEqual(parseArgs(["--json", "--only", "tools,design", "../x"]), {
    json: true,
    only: ["tools", "design"],
    skip: [],
    folder: "../x",
    help: false,
  });
  assert.throws(() => parseArgs(["--fix"]), /Unknown option --fix/);
  assert.throws(() => parseArgs(["--only"]), /needs a comma-separated list/);
  const text = formatReport([
    { id: "tools", title: "Locked tools", status: "fail", message: "x.", hint: "Run it." },
    { id: "design", title: "m3l-design copy", status: "skip", message: "none." },
  ]);
  assert.match(text, /^fail {2}Locked tools: x\.\n {6}Run it\.\nskip {2}m3l-design copy: none\./);
  assert.match(text, /0 passed, 0 warned, 1 failed, 1 skipped\.$/);
});

const CLI = join(import.meta.dirname, "..", "bin", "m3l-doctor.mjs");

/** Runs the CLI at `cli` and returns its exit status and output. */
function doctor(args, { cli = CLI, ...options } = {}) {
  return spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", ...options });
}

// M3L-456
test("the CLI runs its checks from a path with a space and through a symlink", () => {
  const root = repo({ ".editorconfig": "root = true\n" });
  const away = mkdtempSync(join(tmpdir(), "m3l-doctor-cli-"));
  try {
    const spaced = join(away, "a folder");
    for (const part of ["bin", "extension"]) {
      cpSync(join(import.meta.dirname, "..", part), join(spaced, part), { recursive: true });
    }
    const link = join(away, "doctor.mjs");
    symlinkSync(CLI, link);
    for (const cli of [join(spaced, "bin", "m3l-doctor.mjs"), link]) {
      const out = doctor(["--only", "editorconfig", root], { cli });
      assert.equal(out.status, 0, out.stderr);
      assert.match(out.stdout, /1 passed, 0 warned, 0 failed, 0 skipped\./, cli);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(away, { recursive: true, force: true });
  }
});

// M3L-457
test("the CLI exits 2 when the folder is missing or is a file", () => {
  const root = repo({ "a-file": "x\n" });
  try {
    for (const [name, reason] of [["gone", /ENOENT/], ["a-file", /ENOTDIR/]]) {
      const folder = join(root, name);
      const out = doctor(["--skip", "signing", folder]);
      assert.equal(out.status, 2, out.stdout);
      assert.equal(out.stdout, "");
      assert.ok(out.stderr.startsWith(`Cannot check ${folder}: `), out.stderr);
      assert.match(out.stderr, reason);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// M3L-457
test("the CLI exits 2 when every check was skipped, and 0 when only some were", () => {
  const empty = repo({});
  const some = repo({ ".editorconfig": "root = true\n" });
  try {
    const out = doctor(["--only", "design,editorconfig", "--json", empty]);
    assert.equal(out.status, 2);
    assert.equal(out.stderr, `Nothing was checked in ${empty}: every check was skipped.\n`);
    const report = JSON.parse(out.stdout);
    assert.equal(report.ok, false);
    assert.deepEqual(report.results.map((r) => r.status), ["skip", "skip"]);
    assert.equal(doctor(["--only", "design,editorconfig", some]).status, 0);
  } finally {
    rmSync(empty, { recursive: true, force: true });
    rmSync(some, { recursive: true, force: true });
  }
});

// M3L-458
test("the CLI exits 2 when its options leave no check to run", () => {
  const root = repo({});
  const all = checks.CHECKS.map((c) => c.id).join(",");
  try {
    for (const [args, message] of [
      [["--only", ""], /^--only names no check/],
      [["--only", " , "], /^--only names no check/],
      [["--skip", all], /^--only and --skip leave no check to run/],
      [["--only", "tools", "--skip", "tools"], /^--only and --skip leave no check to run/],
    ]) {
      const out = doctor([...args, root]);
      assert.equal(out.status, 2, args.join(" "));
      assert.equal(out.stdout, "");
      assert.match(out.stderr, message);
    }
    // Skipping nothing still runs every check, so it stays allowed.
    assert.deepEqual(parseArgs(["--skip", ""]).skip, []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// M3L-459
test("the CLI exits 1 with mise's own error when mise ls fails", () => {
  const root = repo({ "mise.toml": MISE_TOML, "mise.lock": MISE_LOCK });
  const bin = mkdtempSync(join(tmpdir(), "m3l-doctor-bin-"));
  const env = { ...process.env, PATH: bin };
  try {
    const missing = doctor(["--only", "tools", root], { env });
    assert.equal(missing.status, 1, missing.stderr);
    assert.match(missing.stdout, /^fail {2}Locked tools: .*not compared: mise was not found on PATH\.$/m);

    const stub = `#!/bin/sh
echo 'mise WARN  a newer mise is available' >&2
echo 'mise ERROR error parsing config file: mise.toml' >&2
echo 'mise ERROR Config files in mise.toml are not trusted.' >&2
echo 'mise ERROR Run with --verbose or MISE_VERBOSE=1 for more information' >&2
exit 1
`;
    writeFileSync(join(bin, "mise"), stub, { mode: 0o755 });
    const failing = doctor(["--only", "tools", root], { env });
    assert.equal(failing.status, 1, failing.stderr);
    assert.match(
      failing.stdout,
      /^fail {2}Locked tools: `mise ls` failed, so the tools were not compared: error parsing config file: mise\.toml Config files in mise\.toml are not trusted\.$/m,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(bin, { recursive: true, force: true });
  }
});

test("the tools check fails when mise's answer cannot be compared", async () => {
  const root = repo({ "mise.toml": MISE_TOML, "mise.lock": MISE_LOCK });
  try {
    for (const [out, message] of [
      [{ ok: false, stdout: "", stderr: "", error: "it did not finish in 15 seconds" }, /not compared: it did not finish in 15 seconds\.$/],
      [{ ok: false, stdout: "", stderr: "" }, /not compared: it gave no reason\.$/],
      [{ ok: false, stdout: "", stderr: "x".repeat(900) }, /not compared: x{297}\.\.\.$/],
      [{ ok: true, stdout: "oops", stderr: "" }, /not JSON/],
      [{ ok: true, stdout: "[]", stderr: "" }, /did not print an object/],
    ]) {
      const [r] = await runChecks({ root, run: async () => out }, { only: ["tools"] });
      assert.equal(r.status, "fail", r.message);
      assert.match(r.message, message);
      assert.equal(r.file, "mise.lock");
      assert.match(r.hint, /mise ls --current/);
      // The extension shows a fail, and so the reason, in the Problems view.
      const [shown] = present.plan([r]).diagnostics;
      assert.equal(shown.severity, "error");
      assert.ok(shown.message.includes(r.message));
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("runCommand says why a command failed", async () => {
  const node = (code, options) => checks.runCommand(process.execPath, ["-e", code], options);
  assert.equal((await node("")).error, null);
  assert.equal((await node("process.exit(3)")).error, "it exited with status 3");
  assert.equal(
    (await node("setInterval(() => {}, 1000)", { timeout: 200 })).error,
    "it did not finish in 0.2 seconds",
  );
  assert.equal((await checks.runCommand("m3l-no-such-command", [])).error, "m3l-no-such-command was not found on PATH");
});

test("the CLI exits 1 on a failed check and 2 on a bad argument", () => {
  const root = repo({
    "design/README.md": "",
    "design/SHA256SUMS": `${"0".repeat(64)}  gone.md\n`,
  });
  const cli = join(import.meta.dirname, "..", "bin", "m3l-doctor.mjs");
  try {
    let status = 0;
    let stdout = "";
    try {
      execFileSync(process.execPath, [cli, "--only", "design", "--json", root], { encoding: "utf8" });
    } catch (error) {
      status = error.status;
      stdout = error.stdout;
    }
    assert.equal(status, 1);
    assert.equal(JSON.parse(stdout).ok, false);

    let bad = 0;
    try {
      execFileSync(process.execPath, [cli, "--bogus"], { encoding: "utf8", stdio: "pipe" });
    } catch (error) {
      bad = error.status;
    }
    assert.equal(bad, 2);

    // A settings drift is a warning: reported, exit status 0.
    const drifted = repo({ ".vscode/settings.json": JSON.stringify({ ...STARTER, "files.eol": "\r\n" }) });
    try {
      const out = execFileSync(process.execPath, [cli, "--only", "settings", "--json", drifted], { encoding: "utf8" });
      const report = JSON.parse(out);
      assert.equal(report.ok, true);
      assert.equal(report.results[0].status, "warn");
      assert.match(report.results[0].message, /files\.eol is "\\r\\n" \(starter: "\\n"\)/);
    } finally {
      rmSync(drifted, { recursive: true, force: true });
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
