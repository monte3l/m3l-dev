// SPDX-FileCopyrightText: 2026 Enrico Lionello (enri3l), Giulia Montevecchi (giulmonte), monte3l
// SPDX-License-Identifier: MIT
//
// Tests for the repository checks the verify lanes run (bin/check-*.mjs) and
// for the font installer (bin/install-fonts.mjs). Each check runs in process
// against a temporary repository, and the installer's downloads are faked, so
// the tests need no network and change nothing outside a temporary folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import * as pin from "../bin/check-toolchain-pin.mjs";
import * as editor from "../bin/check-editor-files.mjs";
import * as fonts from "../bin/install-fonts.mjs";
import { createReporter, parseJsonFlag } from "../bin/lib/report.mjs";

const ROOT = new URL("..", import.meta.url).pathname;

/** A temporary repository with the given files. */
function repo(files) {
  const root = mkdtempSync(join(tmpdir(), "m3l-checks-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

/** A reporter that collects lines instead of printing them. */
function collector() {
  const lines = [];
  return {
    lines,
    ok: (message) => lines.push(["ok", message]),
    warn: (message) => lines.push(["warn", message]),
    fail: (message) => lines.push(["fail", message]),
    failures: () => lines.filter(([level]) => level === "fail").map(([, message]) => message),
  };
}

const MISE_TOML = `min_version = "2026.11.16"

[tools]
node = "26.14.0" # the pin
pnpm = "12.25.1"

[tasks.fonts]
run = "node bin/install-fonts.mjs"
`;

const MISE_LOCK = `[[tools.node]]
version = "26.14.0"

[tools.node."platforms.linux-x64"]
checksum = "sha256:00"

[[tools."pnpm"]]
version = "12.25.1"
`;

test("toolchain pin: the parsers read [tools] and the locked versions", () => {
  assert.deepEqual(pin.parseTools(MISE_TOML), { node: '"26.14.0"', pnpm: '"12.25.1"' });
  assert.deepEqual(pin.parseLock(MISE_LOCK), { node: ["26.14.0"], pnpm: ["12.25.1"] });
});

test("toolchain pin: an exact, locked pin and clean workflows pass", () => {
  const root = repo({
    "mise.toml": MISE_TOML,
    "mise.lock": MISE_LOCK,
    ".github/workflows/ci.yml": "steps:\n  - uses: actions/setup-node@v7\n    with:\n      node-version: lts/-1\n",
    ".github/workflows/notes.txt": "node-version: 22\n",
  });
  const reporter = collector();
  pin.check(root, reporter);
  assert.deepEqual(reporter.failures(), []);
  assert.equal(reporter.lines.length, 3);
});

test("toolchain pin: loose, unlocked and second pins fail", () => {
  const root = repo({
    "mise.toml": '[tools]\nnode = "26"\npnpm = "12.25.2"\npython = { version = "3.14" }\n',
    "mise.lock": MISE_LOCK,
    ".nvmrc": "26\n",
    ".github/workflows/a.yml": "node-version: 26\n",
    ".github/workflows/b.yaml": "node-version-file: .node-version\n",
  });
  const reporter = collector();
  pin.check(root, reporter);
  const failures = reporter.failures().join("\n");
  assert.match(failures, /node to "26", which is not an exact version/);
  assert.match(failures, /no entry for pnpm 12\.25\.2/);
  assert.match(failures, /python with \{ version = "3\.14" \}, which is not a plain version string/);
  assert.match(failures, /\.nvmrc is a second pin/);
  assert.match(failures, /a\.yml sets a Node version outside mise\.toml/);
  assert.match(failures, /b\.yaml sets a Node version outside mise\.toml/);
});

test("toolchain pin: a missing file or an empty [tools] fails", () => {
  for (const [files, expected] of [
    [{}, /mise\.toml is missing/],
    [{ "mise.toml": MISE_TOML }, /mise\.lock is missing/],
    [{ "mise.toml": "[settings]\nx = 1\n", "mise.lock": "" }, /no tools under \[tools\]/],
  ]) {
    const reporter = collector();
    pin.check(repo(files), reporter);
    assert.match(reporter.failures().join("\n"), expected);
  }
});

const EXTENSIONS = JSON.stringify({ recommendations: ["editorconfig.editorconfig", "monte3l.m3l-doctor"] });
const SETTINGS = '{\n  "editor.tabSize": 2\n}\n';
const PACK = JSON.stringify({
  name: "m3l",
  publisher: "monte3l",
  version: "0.0.0",
  engines: { vscode: "^1.100.0" },
  extensionPack: ["monte3l.m3l-doctor", "EditorConfig.EditorConfig"],
  icon: "icon.png",
  galleryBanner: { color: "#120e10", theme: "dark" },
  files: ["README.md", "LICENSE", "icon.png", "BRAND-LICENSE.md"],
});

/** The first 24 bytes of a PNG: signature, then an IHDR chunk header with width and height. */
function pngHeader(width, height, chunkType = "IHDR") {
  const bytes = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write(chunkType, 12, "latin1");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

const ICON = pngHeader(512, 512);
const BRAND_LICENSE = "MONTE3L brand assets: licence notice\n";
const TOKENS_CSS = ':root {\n  --color-surface-default: #fefcfd;\n}\n\n[data-theme="dark"] {\n  --color-surface-default: #120e10;\n}\n';
const BANNER = { icon: "icon.png", galleryBanner: { color: "#120E10", theme: "dark" } };
const DOCTOR_FILES = ["extension.cjs", "lib/", "README.md", "LICENSE", "icon.png", "BRAND-LICENSE.md"];

/** A temporary repository whose editor files agree. */
function editorRepo(overrides = {}) {
  const files = {
    "editor/vscode/extensions.json": EXTENSIONS,
    "editor/vscode/settings.json": SETTINGS,
    "editor/extension-pack/package.json": PACK,
    ".vscode/extensions.json": EXTENSIONS,
    ".vscode/settings.json": SETTINGS,
    "extension/starter/settings.json": SETTINGS,
    "editor/m3l.code-profile": editor.buildProfile(SETTINGS, JSON.parse(EXTENSIONS).recommendations),
    "editor/extension-pack/README.md": "# m3l\n",
    "editor/extension-pack/LICENSE": "MIT\n",
    "extension/package.json": JSON.stringify({ name: "m3l-doctor", version: "0.0.0", ...BANNER, files: DOCTOR_FILES }),
    "design/source/brand/favicon/icon-512.png": ICON,
    "design/source/brand/LICENSE.md": BRAND_LICENSE,
    "design/tokens.css": TOKENS_CSS,
    "extension/icon.png": ICON,
    "extension/BRAND-LICENSE.md": BRAND_LICENSE,
    "editor/extension-pack/icon.png": ICON,
    "editor/extension-pack/BRAND-LICENSE.md": BRAND_LICENSE,
    ...overrides,
  };
  for (const [path, text] of Object.entries(files)) if (text === null) delete files[path];
  return repo(files);
}

test("editor files: starters, copies, pack and profile that agree pass", () => {
  const reporter = collector();
  editor.check(editorRepo(), reporter);
  assert.deepEqual(reporter.failures(), []);
});

test("editor files: drift in a copy, the pack or the profile fails, and --write repairs the derived files", () => {
  const root = editorRepo({
    ".vscode/settings.json": "{}\n",
    ".vscode/extensions.json": null,
    "extension/starter/settings.json": null,
    "editor/m3l.code-profile": "{}\n",
    "editor/extension-pack/package.json": JSON.stringify({ extensionPack: ["a.b"], engines: { vscode: "*" } }),
  });
  const reporter = collector();
  editor.check(root, reporter);
  const failures = reporter.failures().join("\n");
  assert.match(failures, /\.vscode\/settings\.json differs/);
  assert.match(failures, /\.vscode\/extensions\.json is missing/);
  assert.match(failures, /extension\/starter\/settings\.json is missing/);
  assert.match(failures, /m3l\.code-profile is not built from the starters/);
  assert.match(failures, /must list exactly the extensions/);
  assert.match(failures, /has no "name"/);
  assert.match(failures, /"engines\.vscode" range other than "\*"/);

  editor.check(root, collector(), { write: true });
  const after = collector();
  editor.check(root, after);
  assert.deepEqual(after.failures().filter((f) => !f.includes("extension-pack")), []);
});

test("editor files: unusable starters fail with the file named", () => {
  const cases = [
    [{ "editor/vscode/extensions.json": null }, /extensions\.json is missing/],
    [{ "editor/vscode/extensions.json": "{" }, /extensions\.json is not valid JSON/],
    [{ "editor/vscode/extensions.json": "{}" }, /has no "recommendations" list/],
    [{ "editor/vscode/settings.json": "[]" }, /settings\.json is not a JSON object/],
    [{ "editor/extension-pack/package.json": '{"name":"m3l"}' }, /has no "extensionPack" list/],
    [{ "editor/m3l.code-profile": null }, /m3l\.code-profile is missing/],
    [{ "extension/package.json": JSON.stringify({ version: "1.0.0" }) }, /version 0\.0\.0 differs from extension\/package\.json version 1\.0\.0/],
    [{ "editor/extension-pack/LICENSE": null }, /extension-pack\/LICENSE is missing; the packaged pack needs it/],
    [{ "editor/extension-pack/README.md": null }, /extension-pack\/README\.md is missing/],
  ];
  for (const [overrides, expected] of cases) {
    const reporter = collector();
    editor.check(editorRepo(overrides), reporter);
    assert.match(reporter.failures().join("\n"), expected);
  }
  const reporter = collector();
  editor.check(editorRepo({ "editor/vscode/extensions.json": '{"recommendations":["nodot","a.b","A.B"]}' }), reporter);
  const failures = reporter.failures().join("\n");
  assert.match(failures, /"nodot", which is not a publisher\.name id/);
  assert.match(failures, /lists A\.B twice/);
});

test("editor files: each extension ships the brand icon and licence, and --write copies them again", () => {
  const root = editorRepo({
    "extension/icon.png": null,
    "editor/extension-pack/BRAND-LICENSE.md": "changed\n",
  });
  const reporter = collector();
  editor.check(root, reporter);
  const failures = reporter.failures().join("\n");
  assert.match(failures, /extension\/icon\.png is missing; run `node bin\/check-editor-files\.mjs --write`/);
  assert.match(failures, /extension-pack\/BRAND-LICENSE\.md differs from design\/source\/brand\/LICENSE\.md/);

  editor.check(root, collector(), { write: true });
  assert.deepEqual(readFileSync(join(root, "extension/icon.png")), ICON);
  const after = collector();
  editor.check(root, after);
  assert.deepEqual(after.failures(), []);
});

test("editor files: a manifest without the icon, the files or the dark banner fails", () => {
  const cases = [
    [{ "extension/package.json": JSON.stringify({ version: "0.0.0", galleryBanner: BANNER.galleryBanner }) }, /extension\/package\.json must name "icon\.png" as its "icon"/],
    [{ "extension/package.json": JSON.stringify({ version: "0.0.0", icon: "icon.png" }) }, /extension\/package\.json needs a dark "galleryBanner" in the dark surface colour #120e10/],
    [{ "extension/package.json": JSON.stringify({ version: "0.0.0", icon: "icon.png", galleryBanner: { color: "#fefcfd", theme: "dark" } }) }, /needs a dark "galleryBanner"/],
    [{ "editor/extension-pack/package.json": JSON.stringify({ ...JSON.parse(PACK), files: ["README.md", "LICENSE"] }) }, /extension-pack\/package\.json "files" must list icon\.png/],
    [{ "extension/package.json": JSON.stringify({ version: "0.0.0", ...BANNER }) }, /extension\/package\.json needs a "files" list/],
    [{ "design/tokens.css": ":root {}\n" }, /design\/tokens\.css has no --color-surface-default/],
    [{ "design/source/brand/LICENSE.md": null }, /design\/source\/brand\/LICENSE\.md is missing; re-sync design\//],
    [{ "design/source/brand/favicon/icon-512.png": pngHeader(64, 64) }, /is 64 x 64; the icon must be square and at least 128 pixels/],
    [{ "design/source/brand/favicon/icon-512.png": "not a png" }, /icon-512\.png: not a PNG file/],
  ];
  for (const [overrides, expected] of cases) {
    const reporter = collector();
    editor.check(editorRepo(overrides), reporter);
    assert.match(reporter.failures().join("\n"), expected);
  }
});

test("pngSize reads the IHDR size and rejects anything else", () => {
  assert.deepEqual(editor.pngSize(pngHeader(300, 200)), { width: 300, height: 200 });
  assert.throws(() => editor.pngSize(pngHeader(300, 200).subarray(0, 23)), TypeError);
  assert.throws(() => editor.pngSize(pngHeader(300, 200, "IDAT")), /first chunk is not IHDR/);
});

test("darkSurface reads only the dark block", () => {
  assert.equal(editor.darkSurface(TOKENS_CSS), "#120e10");
  assert.equal(editor.darkSurface(":root {\n  --color-surface-default: #fff;\n}\n"), undefined);
  assert.equal(editor.darkSurface('[data-theme="dark"] {\n  --x: 1;\n}\n  --color-surface-default: #fff;\n'), undefined);
});

test("the repository checks pass on this repository", () => {
  for (const script of ["bin/check-toolchain-pin.mjs", "bin/check-editor-files.mjs", "bin/check-harness.mjs"]) {
    const out = execFileSync(process.execPath, [join(ROOT, script), "--json"], { cwd: ROOT, encoding: "utf8" });
    assert.equal(JSON.parse(out.slice(out.indexOf("{"))).ok, true, script);
  }
});

// M3L-456
test("the toolchain pin check runs from a path with a space and through a symlink", () => {
  const away = mkdtempSync(join(tmpdir(), "m3l-checks-cli-"));
  try {
    const spaced = join(away, "a folder");
    for (const part of ["bin", "extension"]) {
      cpSync(join(ROOT, part), join(spaced, part), { recursive: true });
    }
    const link = join(away, "pin.mjs");
    symlinkSync(join(ROOT, "bin/check-toolchain-pin.mjs"), link);
    for (const script of [join(spaced, "bin/check-toolchain-pin.mjs"), link]) {
      const out = spawnSync(process.execPath, [script], { cwd: ROOT, encoding: "utf8" });
      assert.equal(out.status, 0, out.stderr);
      assert.match(out.stdout, /node \S+ is exact and locked/, script);
    }
  } finally {
    rmSync(away, { recursive: true, force: true });
  }
});

test("the reporter prints lines, or one JSON object, and sets the exit code", () => {
  assert.equal(parseJsonFlag(["--json"]), true);
  assert.equal(parseJsonFlag([]), false);
  const script = `
    import { createReporter } from ${JSON.stringify(join(ROOT, "bin/lib/report.mjs"))};
    const r = createReporter(process.argv.includes("--json"));
    r.ok("fine"); r.warn("careful"); if (process.argv.includes("--fail")) r.fail("broken");
    r.finish();`;
  const plain = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8" });
  assert.equal(plain.status, 0);
  assert.match(plain.stdout, /ok {2}fine/);
  assert.match(plain.stderr, /warn {2}careful/);
  const json = spawnSync(process.execPath, ["--input-type=module", "-e", script, "--", "--json", "--fail"], { encoding: "utf8" });
  assert.equal(json.status, 1);
  assert.equal(JSON.parse(json.stdout).ok, false);
  assert.equal(typeof createReporter, "function");
});

test("fonts: the font folder and the pinned URL", () => {
  assert.equal(fonts.fontDir("darwin", {}, "/h"), "/h/Library/Fonts");
  assert.equal(fonts.fontDir("linux", {}, "/h"), "/h/.local/share/fonts");
  assert.equal(fonts.fontDir("linux", { XDG_DATA_HOME: "/x" }, "/h"), "/x/fonts");
  assert.equal(fonts.fontDir("win32", {}, "/h"), null);
  assert.match(fonts.fontUrl("A[wght].ttf"), /\/fonts\/variable\/A%5Bwght%5D\.ttf$/);
  assert.match(fonts.fontUrl("A.ttf"), /^https:\/\/raw\.githubusercontent\.com\/googlefonts\//);
});

/** Replaces fetch for one call of `fn`, and the pinned checksums with ones for `body`. */
async function withFakeDownload(respond, body, fn) {
  const realFetch = globalThis.fetch;
  const realSums = fonts.FONTS.map((font) => font.sha256);
  globalThis.fetch = async (url, init) => respond(url, init);
  if (body) for (const font of fonts.FONTS) font.sha256 = createHash("sha256").update(body).digest("hex");
  try {
    return await fn();
  } finally {
    globalThis.fetch = realFetch;
    fonts.FONTS.forEach((font, i) => {
      font.sha256 = realSums[i];
    });
  }
}

test("fonts: --check reports missing and different files and writes nothing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "m3l-fonts-"));
  writeFileSync(join(dir, fonts.FONTS[0].file), "not the font");
  const reporter = collector();
  const wrote = await fonts.run(dir, reporter, { checkOnly: true });
  assert.equal(wrote, false);
  const failures = reporter.failures().join("\n");
  assert.match(failures, /is different in/);
  assert.match(failures, /is missing from/);
  assert.equal(readFileSync(join(dir, fonts.FONTS[0].file), "utf8"), "not the font");
});

test("fonts: a verified download is installed, and a second run changes nothing", async () => {
  const body = Buffer.from("font bytes");
  const dir = join(mkdtempSync(join(tmpdir(), "m3l-fonts-")), "fonts");
  const seen = [];
  await withFakeDownload(
    (url, init) => {
      seen.push([url, init.redirect]);
      return new Response(body);
    },
    body,
    async () => {
      const first = collector();
      assert.equal(await fonts.run(dir, first), true);
      assert.deepEqual(first.failures(), []);
      assert.equal(fonts.fontState(dir, fonts.FONTS[0]), "installed");
      const second = collector();
      assert.equal(await fonts.run(dir, second), false);
      assert.match(second.lines.map(([, m]) => m).join("\n"), /is installed in/);
    },
  );
  assert.equal(seen.length, 2);
  assert.ok(seen.every(([url, redirect]) => url.startsWith("https://") && redirect === "error"));
  assert.deepEqual(readdirSync(dir).sort(), fonts.FONTS.map((font) => font.file).sort());
});

test("fonts: a bad download is refused and leaves no file", async () => {
  const dir = join(mkdtempSync(join(tmpdir(), "m3l-fonts-")), "fonts");
  const big = 2 * 1024 * 1024;
  const cases = [
    [() => new Response("nope", { status: 404 }), /HTTP 404/],
    [() => new Response("x", { headers: { "content-length": String(big) } }), /larger than/],
    [() => new Response(new Uint8Array(big)), /larger than/],
    [() => new Response("tampered"), /checksum mismatch/],
  ];
  for (const [respond, expected] of cases) {
    const reporter = collector();
    await withFakeDownload(respond, null, () => fonts.run(dir, reporter));
    assert.match(reporter.failures().join("\n"), expected);
    assert.equal(existsSync(join(dir, fonts.FONTS[0].file)), false);
  }
});

test("fonts: the CLI checks a folder, and refuses --dir without one", () => {
  const cli = join(ROOT, "bin/install-fonts.mjs");
  const dir = mkdtempSync(join(tmpdir(), "m3l-fonts-"));
  const check = spawnSync(process.execPath, [cli, "--check", "--json", "--dir", dir], { encoding: "utf8" });
  assert.equal(check.status, 1);
  assert.equal(JSON.parse(check.stdout).lines.length, fonts.FONTS.length);
  const bad = spawnSync(process.execPath, [cli, "--dir"], { encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /--dir needs a folder/);
});
