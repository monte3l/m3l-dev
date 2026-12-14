// SPDX-FileCopyrightText: 2026 Enrico Lionello (enri3l), Giulia Montevecchi (giulmonte), monte3l
// SPDX-License-Identifier: MIT
//
// Tests for bin/doc-parity.mjs, the docs-versus-code module bin/check.mjs runs.
// Each case copies the three files it reads into a temporary folder and
// changes one, so the tests read nothing outside it but this repository.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import check, { major } from "../bin/doc-parity.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const FILES = ["README.md", "extension/README.md", "mise.toml"];

/** A temporary copy of the files the module reads, with `edit` applied to one. */
function copy(edit = {}) {
  const root = mkdtempSync(join(tmpdir(), "m3l-parity-"));
  for (const path of FILES) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    const text = readFileSync(join(ROOT, path), "utf8");
    writeFileSync(join(root, path), edit[path] ? edit[path](text) : text);
  }
  return root;
}

test("this repository's docs match its code", () => {
  assert.deepEqual(check({ root: ROOT }), []);
});

test("major takes the first component", () => {
  assert.equal(major("26.14.0"), "26");
  assert.equal(major("12"), "12");
});

test("a Doctor check missing from the table is reported", () => {
  const root = copy({
    "extension/README.md": (t) => t.replace(/^\| `signing` \|.*\n/m, ""),
  });
  assert.deepEqual(check({ root }), ["extension/README.md checks table: in code, not in the docs: signing"]);
});

test("a documented check the code lacks is reported", () => {
  const root = copy({
    "extension/README.md": (t) => t.replace("| `design` |", "| `design` |\n| `fonts` | x | x |\n|"),
  });
  assert.ok(check({ root }).some((p) => p.includes("in the docs, not in code: fonts")));
});

test("a Node major the README does not name is reported", () => {
  const root = copy({ "mise.toml": (t) => t.replace(/node = "26\.[^"]*"/, 'node = "28.0.0"') });
  assert.deepEqual(check({ root }), ["README Requirements does not name Node.js 28, the major mise.toml pins"]);
});

test("a pnpm major the README does not name is reported", () => {
  const root = copy({ "README.md": (t) => t.replace("pnpm 12", "pnpm 11") });
  assert.deepEqual(check({ root }), ["README Requirements does not name pnpm 12, the major mise.toml pins"]);
});

test("missing sections and pins are reported", () => {
  const root = copy({
    "README.md": (t) => t.replace("## Requirements", "## Needs"),
    "extension/README.md": (t) => t.replace("## What it checks", "## Checks"),
  });
  assert.deepEqual(check({ root }), [
    "extension/README.md has no What it checks section",
    "README has no Requirements section",
  ]);
  const noPnpm = copy({ "mise.toml": (t) => t.replace(/^pnpm = .*\n/m, "") });
  assert.deepEqual(check({ root: noPnpm }), ["mise.toml pins no pnpm"]);
});
