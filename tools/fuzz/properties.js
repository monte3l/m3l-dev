// SPDX-FileCopyrightText: 2026 Enrico Lionello (enri3l), Giulia Montevecchi (giulmonte), monte3l
// SPDX-License-Identifier: MIT

/**
 * Property-based fuzz tests with fast-check, over the Doctor's code that reads
 * files a repository author controls: `mise.toml`, `mise.lock`,
 * `.vscode/extensions.json` and `.vscode/settings.json` (JSON with comments),
 * `.editorconfig`,
 * `design/SHA256SUMS`, and the output of `mise` and `git`. The Doctor runs in
 * the editor and in CI on whatever repository is open, so these inputs are
 * not trusted to be well formed.
 *
 * The example tests in `tests/doctor.test.mjs` need no library and run on every
 * Node lane. These add generated inputs and shrinking, so a failure is
 * reported as its smallest input. fast-check is the one library OpenSSF
 * Scorecard's Fuzzing check recognizes for JavaScript, and it looks only in
 * `.js` files, which is why this file is not `.mjs` and why it lives next to
 * its lockfile.
 *
 * The file name does not match `node --test`'s default patterns on purpose:
 * the root test run must pass without installing anything. Run it with
 *   npm ci --ignore-scripts --prefix tools/fuzz
 *   node --test tools/fuzz/properties.js
 */
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import checks from "../../extension/lib/checks.cjs";

const { CHECKS, compareVersions, parseJsonc, parseMiseLock, parseMiseToml, runChecks, settingsDrift } = checks;

const RUNS = { numRuns: 300 };
const STATUSES = new Set(["pass", "warn", "fail", "skip"]);

/** Characters that reach the parsers' special branches more often than random Unicode does. */
const syntaxish = (chars) => fc.string({ unit: fc.constantFrom(...chars), maxLength: 80 });
const anyText = (chars) => fc.oneof(syntaxish(chars), fc.string({ unit: "grapheme", maxLength: 80 }));

/** A JSON value with no `-0`, which `JSON.stringify` writes as `0`. */
const jsonValue = fc.jsonValue().map((v) => JSON.parse(JSON.stringify(v)));

/**
 * Writes a JSON value the way a person edits `.vscode/*.json`: comments and
 * blank space between tokens, and sometimes a trailing comma.
 */
function jsoncText(value, extras) {
  let n = 0;
  const gap = () => extras[n++ % extras.length];
  const write = (v) => {
    if (Array.isArray(v)) {
      const items = v.map((x) => `${gap().space}${write(x)}${gap().space}`);
      const trailing = items.length > 0 && gap().trailing ? "," : "";
      return `[${items.join(",")}${trailing}${gap().space}]`;
    }
    if (v !== null && typeof v === "object") {
      const items = Object.entries(v).map(
        ([k, x]) => `${gap().space}${JSON.stringify(k)}${gap().space}:${gap().space}${write(x)}${gap().space}`,
      );
      const trailing = items.length > 0 && gap().trailing ? "," : "";
      return `{${items.join(",")}${trailing}${gap().space}}`;
    }
    return JSON.stringify(v);
  };
  return write(value);
}

/** Blank space or a comment that cannot end early: no `*\/` in a block, no newline in a line comment. */
const commentText = fc.string({ maxLength: 12 }).map((s) => s.replace(/\*\//g, "").replace(/[\n\r]/g, ""));
const gapExtra = fc.record({
  space: fc.oneof(
    fc.constantFrom("", " ", "\n", "\n  "),
    commentText.map((c) => `/*${c}*/`),
    commentText.map((c) => ` //${c}\n`),
  ),
  trailing: fc.boolean(),
});

describe("parseJsonc: reads JSON back, with or without comments", () => {
  it("parses plain JSON as JSON.parse does", async () => {
    await fc.assert(
      fc.property(jsonValue, fc.constantFrom(0, 2), (value, indent) => {
        assert.deepEqual(parseJsonc(JSON.stringify(value, null, indent)), value);
      }),
      RUNS,
    );
  });

  it("ignores comments and trailing commas between tokens, and keeps strings intact", async () => {
    await fc.assert(
      fc.property(jsonValue, fc.array(gapExtra, { minLength: 1, maxLength: 8 }), (value, extras) => {
        assert.deepEqual(parseJsonc(jsoncText(value, extras)), value);
      }),
      RUNS,
    );
  });

  it("throws nothing but a SyntaxError on any text", async () => {
    await fc.assert(
      fc.property(anyText(['"', "\\", "/", "*", ",", "[", "]", "{", "}", ":", "\n", " ", "1", "a"]), (text) => {
        try {
          parseJsonc(text);
        } catch (error) {
          if (!(error instanceof SyntaxError)) throw error;
        }
      }),
      RUNS,
    );
  });
});

/** A dotted numeric version such as 2026.11.16. */
const version = fc.array(fc.nat({ max: 3000 }), { minLength: 1, maxLength: 4 }).map((parts) => parts.join("."));

describe("compareVersions: a total order on dotted versions", () => {
  it("is reflexive and antisymmetric, and returns only -1, 0 or 1", async () => {
    await fc.assert(
      fc.property(version, version, (a, b) => {
        assert.equal(compareVersions(a, a), 0);
        const ab = compareVersions(a, b);
        assert.ok([-1, 0, 1].includes(ab));
        assert.equal(compareVersions(b, a), -ab || 0);
      }),
      RUNS,
    );
  });

  it("is transitive", async () => {
    await fc.assert(
      fc.property(version, version, version, (a, b, c) => {
        if (compareVersions(a, b) <= 0 && compareVersions(b, c) <= 0) {
          assert.ok(compareVersions(a, c) <= 0);
        }
      }),
      RUNS,
    );
  });

  it("treats missing trailing parts as zero", async () => {
    await fc.assert(
      fc.property(version, fc.integer({ min: 1, max: 3 }), (v, zeros) => {
        assert.equal(compareVersions(v, `${v}${".0".repeat(zeros)}`), 0);
      }),
      RUNS,
    );
  });

  it("never throws on any text", async () => {
    await fc.assert(
      fc.property(fc.string({ maxLength: 30 }), fc.string({ maxLength: 30 }), (a, b) => {
        assert.ok([-1, 0, 1].includes(compareVersions(a, b)));
      }),
      RUNS,
    );
  });
});

/** Tool names as mise writes them: a bare name or a backend such as `npm:prettier`. */
const toolName = fc.oneof(
  fc.stringMatching(/^[a-z][a-z0-9_-]{0,12}$/),
  fc.stringMatching(/^[a-z]{2,6}:[a-z][a-z0-9/@._-]{0,16}$/),
);
const tools = fc.dictionary(toolName, version, { maxKeys: 6 });

describe("parseMiseToml and parseMiseLock: read back what mise writes", () => {
  it("parseMiseToml returns min_version and the [tools] table, with comments ignored", async () => {
    await fc.assert(
      fc.property(fc.option(version, { nil: null }), tools, fc.boolean(), (minVersion, table, comments) => {
        const note = comments ? "  # a comment" : "";
        const lines = [];
        if (comments) lines.push("# mise.toml");
        if (minVersion !== null) lines.push(`min_version = "${minVersion}"${note}`);
        lines.push("", "[settings]", 'experimental = "true"', "", "[tools]");
        for (const [name, v] of Object.entries(table)) {
          const key = /^[a-z0-9_-]+$/.test(name) ? name : `"${name}"`;
          lines.push(`${key} = "${v}"${note}`);
        }
        assert.deepEqual(parseMiseToml(`${lines.join("\n")}\n`), { minVersion, tools: { ...table } });
      }),
      RUNS,
    );
  });

  it("parseMiseLock returns every locked version of every tool, in order", async () => {
    const locked = fc.dictionary(toolName, fc.array(version, { minLength: 1, maxLength: 3 }), { maxKeys: 6 });
    await fc.assert(
      fc.property(locked, (table) => {
        const lines = ["lockfile_version = 5", ""];
        for (const [name, versions] of Object.entries(table)) {
          const key = /^[a-z0-9_-]+$/.test(name) ? name : `"${name}"`;
          for (const v of versions) {
            lines.push(`[[tools.${key}]]`, `version = "${v}"`, `backend = "core:${name}"`, "");
            lines.push(`[tools.${key}."platforms.linux-x64"]`, 'checksum = "sha256:00"', "");
          }
        }
        assert.deepEqual(parseMiseLock(lines.join("\n")), { ...table });
      }),
      RUNS,
    );
  });

  it("neither throws on any text", async () => {
    await fc.assert(
      fc.property(anyText(["[", "]", '"', "'", "=", "#", ".", "\n", " ", "t", "o", "l", "s", "1"]), (text) => {
        const toml = parseMiseToml(text);
        assert.equal(typeof toml.tools, "object");
        const lock = parseMiseLock(text);
        for (const versions of Object.values(lock)) assert.ok(Array.isArray(versions));
      }),
      RUNS,
    );
  });
});

/** What a fake `mise` or `git` prints: nothing, JSON of any shape, or any text. */
const commandOutput = fc.oneof(
  fc.constant(null),
  fc.jsonValue().map((v) => JSON.stringify(v)),
  fc.string({ maxLength: 60 }),
);

describe("settingsDrift: the settings comparison", () => {
  const settings = fc.dictionary(fc.string({ maxLength: 12 }), jsonValue, { maxKeys: 6 });

  it("finds no drift between settings and themselves, or a superset of them", async () => {
    await fc.assert(
      fc.property(settings, settings, (starter, extra) => {
        assert.deepEqual(settingsDrift(starter, starter), []);
        assert.deepEqual(settingsDrift(starter, { ...extra, ...starter }), []);
      }),
      RUNS,
    );
  });

  it("reports exactly the starter keys whose value changed or went missing", async () => {
    await fc.assert(
      fc.property(settings, fc.func(fc.oneof(fc.constant("keep"), fc.constant("drop"), fc.constant("change"))), (starter, pick) => {
        // No prototype, so a "__proto__" key becomes a property, as JSON.parse makes it.
        const actual = Object.create(null);
        const expected = [];
        for (const [key, value] of Object.entries(starter)) {
          const what = pick(key);
          if (what === "keep") actual[key] = value;
          else if (what === "change") actual[key] = { changed: value };
          if (what !== "keep") expected.push(key);
        }
        assert.deepEqual(settingsDrift(starter, actual).map((d) => d.key), expected);
      }),
      RUNS,
    );
  });
});

describe("runChecks: every check answers on any repository and any command output", () => {
  const fileText = anyText(['"', "[", "]", "{", "}", "=", "#", "\n", " ", ",", "/", "*", "a", "1"]);
  const repoFiles = fc.record(
    {
      "mise.toml": fc.oneof(fileText, tools.map((t) => `[tools]\n${Object.entries(t).map(([k, v]) => `"${k}" = "${v}"`).join("\n")}\n`)),
      "mise.lock": fileText,
      ".vscode/extensions.json": fc.oneof(fileText, fc.jsonValue().map((v) => JSON.stringify(v))),
      ".vscode/settings.json": fc.oneof(fileText, fc.jsonValue().map((v) => JSON.stringify(v))),
      ".editorconfig": fileText,
      "design/SHA256SUMS": fc.oneof(
        fileText,
        fc.array(fc.tuple(fc.stringMatching(/^[0-9a-f]{64}$/), fc.stringMatching(/^[a-z][a-z0-9./-]{0,15}$/)), { maxLength: 3 })
          .map((rows) => rows.map(([h, p]) => `${h}  ${p}`).join("\n")),
      ),
      "design/README.md": fileText,
    },
    { requiredKeys: [] },
  );
  const outputs = fc.record({
    "mise --version": commandOutput,
    "mise ls --current --json": commandOutput,
    "git --version": commandOutput,
    "git config --get commit.gpgsign": commandOutput,
    "git config --get user.signingkey": commandOutput,
    "git config --get gpg.format": commandOutput,
  });
  const installed = fc.option(fc.array(fc.string({ maxLength: 20 }), { maxLength: 4 }), { nil: null });
  // What VS Code answers for the settings: nothing, or any JSON value.
  const effective = fc.option(fc.jsonValue(), { nil: null });

  it("returns one well-formed result per check, and no check throws", async () => {
    await fc.assert(
      fc.asyncProperty(repoFiles, outputs, installed, effective, async (files, table, extensions, settings) => {
        const root = mkdtempSync(join(tmpdir(), "m3l-doctor-fuzz-"));
        try {
          for (const [path, text] of Object.entries(files)) {
            mkdirSync(join(root, path, ".."), { recursive: true });
            writeFileSync(join(root, path), text);
          }
          const run = async (cmd, args) => {
            const key = [cmd, ...args.filter((a, i) => a !== "-C" && args[i - 1] !== "-C")].join(" ");
            const out = table[key];
            return out === null || out === undefined
              ? { ok: false, stdout: "", stderr: "not found" }
              : { ok: true, stdout: out, stderr: "" };
          };
          const results = await runChecks({
            root,
            run,
            installedExtensions: async () => extensions,
            effectiveSettings: async () => settings,
          });
          assert.deepEqual(results.map((r) => r.id), CHECKS.map((c) => c.id));
          for (const r of results) {
            assert.ok(STATUSES.has(r.status), `${r.id}: status ${r.status}`);
            assert.equal(typeof r.message, "string");
            assert.doesNotMatch(r.message, /^The check itself failed/, `${r.id} threw: ${r.message}`);
          }
        } finally {
          rmSync(root, { recursive: true, force: true });
        }
      }),
      { numRuns: 150 },
    );
  });

  // The test above rarely writes a mise.lock that locks what mise.toml asks
  // for, so the comparison with `mise ls` gets a property of its own.
  it("the tools check answers on any `mise ls --json` output once the lock matches", async () => {
    const entry = fc.oneof(
      fc.record({ version, installed: fc.boolean(), active: fc.boolean() }, { requiredKeys: [] }),
      fc.jsonValue(),
    );
    const listing = fc.oneof(
      fc.jsonValue(),
      fc.dictionary(toolName, fc.oneof(fc.array(entry, { maxLength: 3 }), fc.jsonValue()), { maxKeys: 4 }),
    );
    await fc.assert(
      fc.asyncProperty(tools, listing, async (table, ls) => {
        const root = mkdtempSync(join(tmpdir(), "m3l-doctor-fuzz-"));
        try {
          const rows = Object.entries(table);
          writeFileSync(join(root, "mise.toml"), `[tools]\n${rows.map(([k, v]) => `"${k}" = "${v}"`).join("\n")}\n`);
          writeFileSync(join(root, "mise.lock"), rows.map(([k, v]) => `[[tools."${k}"]]\nversion = "${v}"\n`).join("\n"));
          const run = async () => ({ ok: true, stdout: JSON.stringify(ls), stderr: "" });
          const [r] = await runChecks({ root, run }, { only: ["tools"] });
          assert.ok(STATUSES.has(r.status));
          assert.doesNotMatch(r.message, /^The check itself failed/, r.message);
        } finally {
          rmSync(root, { recursive: true, force: true });
        }
      }),
      { numRuns: 150 },
    );
  });
});
