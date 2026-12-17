// SPDX-FileCopyrightText: 2026 Enrico Lionello (enri3l), Giulia Montevecchi (giulmonte), monte3l
// SPDX-License-Identifier: MIT
//
// Tests for .github/workflows/release.yml. A release run can wait for an
// approval while main moves on, so it must build the commit release-please
// released, never the run's own, and prove first that it is on main. The
// guard's own shell runs here in a temporary git repository, with no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const release = readFileSync(new URL("../.github/workflows/release.yml", import.meta.url), "utf8");
const RELEASED = "$" + "{{ fromJSON(needs.prepare.outputs.outputs_json).sha }}";

/** The text of one job, up to the next job or the end of the file. */
function job(name) {
  const text = release.split(`\n  ${name}:\n`)[1];
  assert.ok(text, `release.yml has no job ${name}`);
  return text.split(/^ {2}[a-z][a-z-]*:$/m)[0];
}

/** The steps of a job, each as its text. A comment above a step belongs to the one before it. */
function steps(name) {
  return job(name).split(/^ {6}- /m).slice(1);
}

/** Every value of a key in a text. */
function values(text, key) {
  return [...text.matchAll(new RegExp(`^ +${key}: (.+)$`, "gm"))].map((match) => match[1]);
}

test("release: the build, the tag check and finalize all name the released commit", () => {
  assert.deepEqual(values(job("vsix"), "RELEASED_SHA"), [RELEASED]);
  assert.deepEqual(values(job("vsix-attach"), "BUILT_SHA"), [RELEASED]);
  assert.deepEqual(values(job("finalize"), "built-sha"), [RELEASED]);
  assert.doesNotMatch(release, /github\.sha|GITHUB_SHA/);
});

test("release: vsix checks out main with its history, and the next step switches to the released commit", () => {
  const [checkout, guard] = steps("vsix");
  assert.match(checkout, /^uses: actions\/checkout@[0-9a-f]{40} /);
  assert.deepEqual(values(checkout, "ref"), ["main"]);
  assert.deepEqual(values(checkout, "fetch-depth"), ["0"]);
  assert.match(guard, /^name: Switch to the released commit, which must be on main\n/);
  assert.equal(job("vsix").match(/actions\/checkout@/g).length, 1);
});

test("release: the two shared workflows are pinned to the same commit", () => {
  const pins = [...release.matchAll(/release-(prepare|finalize)\.yml@([0-9a-f]{40}) /g)];
  assert.deepEqual(pins.map((pin) => pin[1]), ["prepare", "finalize"]);
  assert.equal(pins[0][2], pins[1][2]);
});

// The machine's own git config must not change what the guard does.
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
const IDENTITY = ["-c", "commit.gpgsign=false", "-c", "user.name=Test", "-c", "user.email=test@example.com"];

function git(cwd, ...args) {
  const result = spawnSync("git", [...IDENTITY, ...args], { cwd, encoding: "utf8", env: ENV });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

/**
 * A repository whose main has two commits. `side` branches from the first and
 * never reaches main. `origin/main` is set by hand, where the checkout action's
 * fetch would leave it.
 */
function releaseRepo(t) {
  const dir = mkdtempSync(join(tmpdir(), "m3l-release-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const commit = (message) => {
    git(dir, "commit", "-q", "--allow-empty", "-m", message);
    return git(dir, "rev-parse", "HEAD");
  };
  git(dir, "init", "-q", "-b", "main");
  const first = commit("one");
  const tip = commit("two");
  git(dir, "update-ref", "refs/remotes/origin/main", tip);
  git(dir, "checkout", "-q", "-b", "side", first);
  const side = commit("side");
  git(dir, "checkout", "-q", "main");
  return { dir, first, tip, side };
}

/** Runs the guard step's real script, which is the last key of its step. */
function runGuard(cwd, sha) {
  const script = steps("vsix")[1].split(/^ {8}run: \|\n/m)[1].replace(/^ {10}/gm, "");
  return spawnSync("bash", ["-e", "-c", script], { cwd, encoding: "utf8", env: { ...ENV, RELEASED_SHA: sha } });
}

test("release: the guard checks out a commit that is on main, the tip or an older one", (t) => {
  const { dir, first, tip } = releaseRepo(t);
  for (const sha of [tip, first]) {
    git(dir, "checkout", "-q", "main");
    const result = runGuard(dir, sha);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(git(dir, "rev-parse", "HEAD"), sha);
  }
});

test("release: the guard refuses a commit that is not on main, and anything but a full SHA", (t) => {
  const { dir, first, tip, side } = releaseRepo(t);
  for (const [sha, message] of [
    [side, /is not in the history of main/],
    ["d".repeat(40), /is not in the history of main/],
    ["", /not a commit/],
    ["main", /not a commit/],
    [first.slice(0, 7), /not a commit/],
  ]) {
    const result = runGuard(dir, sha);
    assert.equal(result.status, 1, `'${sha}' was accepted`);
    assert.match(result.stdout, message);
    assert.equal(git(dir, "rev-parse", "HEAD"), tip);
  }
});
