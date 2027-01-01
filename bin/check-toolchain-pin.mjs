#!/usr/bin/env node
/**
 * Makes `mise.toml` the single authoritative toolchain pin. Fails when:
 *
 * - `mise.toml` or `mise.lock` is missing;
 * - a tool in `mise.toml` is not pinned to an exact version (`latest`, a
 *   prefix such as `26`, a range, or anything that is not a plain string);
 * - a tool in `mise.toml` has no entry in `mise.lock` at that version;
 * - a second pin file exists (`.node-version`, `.nvmrc`, `.tool-versions`);
 * - a workflow sets a Node version by `node-version-file:` or by a number.
 *   The `lts/-K` aliases stay allowed: the Maintenance lanes in `verify.yml`
 *   test other Node lines on purpose, and they are not the pin;
 * - the optional dev container (`.devcontainer/devcontainer.json`) adds a Node
 *   or pnpm feature or option, or leaves a feature out of
 *   `.devcontainer/devcontainer-lock.json`. Its tools come from mise
 *   (decision 0003, private record, Confluence page 5439512).
 */
import process from "node:process";
import { readFileSync, existsSync, readdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { parseJsonFlag, createReporter, repoRoot } from "./lib/report.mjs";

const EXACT_VERSION = /^\d+(\.\d+){1,3}([-+][0-9A-Za-z.-]+)?$/;
const SECOND_PINS = [".node-version", ".nvmrc", ".tool-versions"];
const NODE_VERSION_FILE = /node-version-file:/;
const NODE_VERSION_NUMBER = /node-version:\s*['"]?\d/;
// A dev container feature whose id is node or pnpm, or an option that names
// one, is a second pin. The id is the last path segment before `:` or `@`.
const TOOL_FEATURE = /\/(node|nodejs|pnpm)(?=[:@]|$)/i;
const TOOL_OPTION = /^(node|nodejs|pnpm)(-?version)?$/i;

const { parseJsonc } = createRequire(import.meta.url)("../extension/lib/checks.cjs");

/** Strips a trailing comment and the quotes around a TOML key or value. */
function unquote(text) {
  return text.trim().replace(/^["']|["']$/g, "");
}

/** The `[tools]` table of `mise.toml` as `{ name: rawValue }`. */
export function parseTools(text) {
  const tools = {};
  let inTools = false;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/\s+#.*$/, "").trim();
    if (line === "" || line.startsWith("#")) continue;
    if (line.startsWith("[")) {
      inTools = line === "[tools]";
      continue;
    }
    if (!inTools) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    tools[unquote(line.slice(0, eq))] = line.slice(eq + 1).trim();
  }
  return tools;
}

/** The locked versions of `mise.lock` as `{ name: [version, ...] }`. */
export function parseLock(text) {
  const locked = {};
  let current = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const header = /^\[\[tools\.("?)([^\]"]+)\1\]\]$/.exec(line);
    if (header) {
      current = header[2];
      locked[current] ??= [];
      continue;
    }
    if (line.startsWith("[")) {
      current = null;
      continue;
    }
    const version = /^version\s*=\s*"([^"]+)"$/.exec(line);
    if (version && current) locked[current].push(version[1]);
  }
  return locked;
}

/** Runs the check against a repository root and returns the reporter. */
export function check(root, reporter) {
  const tomlPath = join(root, "mise.toml");
  const lockPath = join(root, "mise.lock");

  if (!existsSync(tomlPath)) {
    reporter.fail("mise.toml is missing at the repo root");
    return;
  }
  if (!existsSync(lockPath)) {
    reporter.fail("mise.lock is missing at the repo root");
    return;
  }

  const tools = parseTools(readFileSync(tomlPath, "utf8"));
  const locked = parseLock(readFileSync(lockPath, "utf8"));
  const names = Object.keys(tools);

  if (names.length === 0) {
    reporter.fail("mise.toml has no tools under [tools]");
  }

  for (const name of names) {
    const raw = tools[name];
    const match = /^["']([^"']+)["']$/.exec(raw);
    if (!match) {
      reporter.fail(
        `mise.toml pins ${name} with ${raw}, which is not a plain version string`,
      );
      continue;
    }
    const version = match[1];
    if (!EXACT_VERSION.test(version)) {
      reporter.fail(
        `mise.toml pins ${name} to "${version}", which is not an exact version`,
      );
    } else if (!(locked[name] ?? []).includes(version)) {
      reporter.fail(
        `mise.lock has no entry for ${name} ${version}; run \`mise lock\``,
      );
    } else {
      reporter.ok(`${name} ${version} is exact and locked`);
    }
  }

  for (const file of SECOND_PINS) {
    if (existsSync(join(root, file))) {
      reporter.fail(`${file} is a second pin; mise.toml is the only one`);
    }
  }

  const workflowsDir = join(root, ".github", "workflows");
  if (existsSync(workflowsDir)) {
    for (const entry of readdirSync(workflowsDir)) {
      if (!entry.endsWith(".yml") && !entry.endsWith(".yaml")) continue;
      const text = readFileSync(join(workflowsDir, entry), "utf8");
      if (NODE_VERSION_FILE.test(text) || NODE_VERSION_NUMBER.test(text)) {
        reporter.fail(
          `.github/workflows/${entry} sets a Node version outside mise.toml`,
        );
      } else {
        reporter.ok(`.github/workflows/${entry} sets no Node version of its own`);
      }
    }
  }

  checkDevContainer(root, reporter);
}

/**
 * Checks the optional dev container, if there is one: it must pin no Node or
 * pnpm of its own, and every feature must be locked in devcontainer-lock.json.
 */
export function checkDevContainer(root, reporter) {
  const dir = join(root, ".devcontainer");
  const configPath = join(dir, "devcontainer.json");
  if (!existsSync(configPath)) return;

  let config;
  try {
    config = parseJsonc(readFileSync(configPath, "utf8"));
  } catch (error) {
    reporter.fail(`.devcontainer/devcontainer.json does not parse: ${error.message}`);
    return;
  }
  const features = Object.entries(config?.features ?? {});

  let pinsTools = false;
  for (const [id, options] of features) {
    if (TOOL_FEATURE.test(id)) {
      reporter.fail(`.devcontainer/devcontainer.json adds ${id}, a second pin; mise installs Node and pnpm`);
      pinsTools = true;
      continue;
    }
    for (const key of Object.keys(options ?? {})) {
      if (TOOL_OPTION.test(key)) {
        reporter.fail(`.devcontainer/devcontainer.json sets ${key} on ${id}, a second pin; mise installs Node and pnpm`);
        pinsTools = true;
      }
    }
  }
  if (!pinsTools) reporter.ok(".devcontainer/devcontainer.json pins no Node or pnpm of its own");

  if (features.length === 0) return;
  const lockPath = join(dir, "devcontainer-lock.json");
  if (!existsSync(lockPath)) {
    reporter.fail(".devcontainer/devcontainer-lock.json is missing; build the container once to write it");
    return;
  }
  let lock;
  try {
    lock = JSON.parse(readFileSync(lockPath, "utf8"));
  } catch (error) {
    reporter.fail(`.devcontainer/devcontainer-lock.json does not parse: ${error.message}`);
    return;
  }
  for (const [id] of features) {
    const entry = lock?.features?.[id];
    if (!entry?.resolved?.includes("@sha256:") || !entry?.integrity?.startsWith("sha256:")) {
      reporter.fail(`.devcontainer/devcontainer-lock.json has no digest for ${id}`);
    } else {
      reporter.ok(`${id} is locked at ${entry.version ?? "a digest"}`);
    }
  }
}

// Run only when executed directly, so the parsers can be imported.
// Compare real paths: a URL encodes a space, and Node resolves a symlink.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const reporter = createReporter(parseJsonFlag(process.argv.slice(2)));
  check(repoRoot(), reporter);
  reporter.finish();
}
