// SPDX-FileCopyrightText: 2026 Enrico Lionello (enri3l), Giulia Montevecchi (giulmonte), monte3l
// SPDX-License-Identifier: MIT
//
// Tests for the dev container part of bin/check-toolchain-pin.mjs: the optional
// .devcontainer/ must pin no Node or pnpm of its own and must lock every feature.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkDevContainer } from "../bin/check-toolchain-pin.mjs";

const MISE = "ghcr.io/devcontainers-extra/features/mise:1";
const DIGEST = `sha256:${"a".repeat(64)}`;
const LOCK = {
  features: {
    [MISE]: {
      version: "1.0.0",
      resolved: `ghcr.io/devcontainers-extra/features/mise@${DIGEST}`,
      integrity: DIGEST,
    },
  },
};

function recorder() {
  const lines = [];
  return {
    lines,
    ok: (message) => lines.push({ level: "ok", message }),
    warn: (message) => lines.push({ level: "warn", message }),
    fail: (message) => lines.push({ level: "fail", message }),
    failures: () => lines.filter((line) => line.level === "fail").map((line) => line.message),
  };
}

function fixture(config, lock) {
  const root = mkdtempSync(join(tmpdir(), "m3l-devcontainer-"));
  if (config !== undefined) {
    mkdirSync(join(root, ".devcontainer"));
    writeFileSync(join(root, ".devcontainer", "devcontainer.json"), config);
    if (lock !== undefined) {
      writeFileSync(join(root, ".devcontainer", "devcontainer-lock.json"), lock);
    }
  }
  return root;
}

function run(config, lock) {
  const root = fixture(config, lock);
  try {
    const reporter = recorder();
    checkDevContainer(root, reporter);
    return reporter;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("dev container: none at all reports nothing", () => {
  assert.deepEqual(run().lines, []);
});

test("dev container: the repository's own config and lock pass", () => {
  const root = new URL("..", import.meta.url).pathname;
  const reporter = recorder();
  checkDevContainer(root, reporter);
  assert.deepEqual(reporter.failures(), []);
  assert.ok(reporter.lines.some((line) => line.message.includes(MISE)));
});

test("dev container: a commented config with a locked mise feature passes", () => {
  const config = `// comment\n{ "features": { "${MISE}": { "version": "2026.11.16" }, }, }`;
  const reporter = run(config, JSON.stringify(LOCK));
  assert.deepEqual(reporter.failures(), []);
  assert.equal(reporter.lines.length, 2);
});

test("dev container: a Node or pnpm feature is a second pin", () => {
  for (const id of ["ghcr.io/devcontainers/features/node:1", "ghcr.io/x/features/pnpm@sha256:abc"]) {
    const config = JSON.stringify({ features: { [id]: {} } });
    const lock = JSON.stringify({ features: { [id]: { resolved: `x@${DIGEST}`, integrity: DIGEST } } });
    const failures = run(config, lock).failures();
    assert.equal(failures.length, 1, id);
    assert.match(failures[0], /second pin/);
  }
});

test("dev container: a node or pnpm version option is a second pin", () => {
  const config = JSON.stringify({ features: { [MISE]: { nodeVersion: "26", pnpm: "12" } } });
  const failures = run(config, JSON.stringify(LOCK)).failures();
  assert.equal(failures.length, 2);
});

test("dev container: a feature without a lock entry fails", () => {
  const config = JSON.stringify({ features: { [MISE]: {} } });
  assert.match(run(config).failures()[0], /lock\.json is missing/);
  assert.match(run(config, "{").failures()[0], /does not parse/);
  assert.match(run(config, JSON.stringify({ features: {} })).failures()[0], /no digest/);
});

test("dev container: a config that does not parse fails", () => {
  assert.match(run("{ nope").failures()[0], /devcontainer\.json does not parse/);
});

test("dev container: no features needs no lock", () => {
  const reporter = run(JSON.stringify({ image: "x" }));
  assert.deepEqual(reporter.failures(), []);
});

test("dev container: mise in the feature matches mise.toml's min_version", () => {
  const root = new URL("..", import.meta.url).pathname;
  const minVersion = /^min_version\s*=\s*"([^"]+)"/m.exec(readFileSync(join(root, "mise.toml"), "utf8"))[1];
  const config = readFileSync(join(root, ".devcontainer", "devcontainer.json"), "utf8");
  assert.match(config, new RegExp(`"version":\\s*"${minVersion.replaceAll(".", "\\.")}"`));
});
