// SPDX-FileCopyrightText: 2026 Enrico Lionello (enri3l), Giulia Montevecchi (giulmonte), monte3l
// SPDX-License-Identifier: MIT

/**
 * The Doctor checks, shared by the VS Code extension (`extension.cjs`) and
 * the CLI (`bin/m3l-doctor.mjs`), so the editor and CI give the same answer.
 *
 * Every check only reads. None installs, edits or fixes anything. A check gets
 * a context and returns one result:
 *
 *   { id, title, status: "pass" | "warn" | "fail" | "skip", message,
 *     file?, hint?, drift? }
 *
 * `file` is the repository file that states what was expected, relative to
 * the root. The extension uses it to place the result in the Problems view.
 * `drift` is on a settings warning only: the starter keys that differ, as
 * `{ key, want, got }`, so the extension can offer to apply them. The check
 * itself never writes them.
 *
 * The context holds `root` (the repository folder), `run(cmd, args)` (runs a
 * command, resolves `{ ok, stdout, stderr, error }`, never rejects),
 * `installedExtensions()` (resolves a list of lower-case extension ids, or
 * null when it cannot tell) and `effectiveSettings(keys)` (resolves the value
 * the editor uses for each key, as `{ key: value }`, or null when it cannot
 * tell). Tests pass fakes for the last three.
 *
 * This file is CommonJS with no dependencies, so the extension host can
 * `require` it and the CLI can `import` it without a build step.
 */
"use strict";

const { readFileSync, existsSync } = require("node:fs");
const { createHash } = require("node:crypto");
const { join, relative, isAbsolute } = require("node:path");
const { execFile } = require("node:child_process");

const STATUSES = ["pass", "warn", "fail", "skip"];

/** Reads a file under root, or returns null when it is missing. */
function readOptional(root, file) {
  const path = join(root, file);
  return existsSync(path) ? readFileSync(path, "utf8") : null;
}

/** Strips quotes around a TOML key or value. */
function unquote(text) {
  return text.trim().replace(/^["']|["']$/g, "");
}

/**
 * The top-level keys and the `[tools]` table of `mise.toml`, as
 * `{ minVersion, tools: { name: version } }`. Enough TOML for this file only.
 */
function parseMiseToml(text) {
  const tools = {};
  let minVersion = null;
  let table = "";
  for (const raw of text.split("\n")) {
    const line = raw.replace(/\s+#.*$/, "").trim();
    if (line === "" || line.startsWith("#")) continue;
    if (line.startsWith("[")) {
      table = line;
      continue;
    }
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = unquote(line.slice(0, eq));
    const value = unquote(line.slice(eq + 1));
    if (table === "" && key === "min_version") minVersion = value;
    if (table === "[tools]") tools[key] = value;
  }
  return { minVersion, tools };
}

/** The locked versions of `mise.lock`, as `{ name: [version, ...] }`. */
function parseMiseLock(text) {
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

/** Compares dotted numeric versions such as 2026.11.16: -1, 0 or 1. */
function compareVersions(a, b) {
  const pa = String(a).split(/[.-]/).map((n) => Number.parseInt(n, 10) || 0);
  const pb = String(b).split(/[.-]/).map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

/** The index just past the string literal that starts at `i`. */
function stringEnd(text, i) {
  let j = i + 1;
  while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
  return j + 1;
}

/**
 * Parses JSON with comments and trailing commas, as VS Code writes
 * `.vscode/*.json`. Strings are kept intact: a `//` or `,]` inside one is
 * text, not syntax.
 */
function parseJsonc(text) {
  let bare = "";
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '"') {
      const end = stringEnd(text, i);
      bare += text.slice(i, end);
      i = end;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
    } else if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 2;
    } else {
      bare += c;
      i++;
    }
  }
  // With the comments gone, drop a comma whose next token closes an array or
  // an object. Strings are skipped, so a `,]` inside one stays.
  let out = "";
  i = 0;
  while (i < bare.length) {
    const c = bare[i];
    if (c === '"') {
      const end = stringEnd(bare, i);
      out += bare.slice(i, end);
      i = end;
      continue;
    }
    if (c === ",") {
      let j = i + 1;
      while (j < bare.length && /\s/.test(bare[j])) j++;
      if (bare[j] === "}" || bare[j] === "]") {
        i++;
        continue;
      }
    }
    out += c;
    i++;
  }
  return JSON.parse(out);
}

/** First line of a command's output, trimmed. */
function firstLine(text) {
  return String(text).trim().split("\n")[0] ?? "";
}

/** The longest command error a message quotes. */
const REASON_MAX = 300;

/**
 * Why a mise command failed, as one line that ends with a full stop: what it
 * wrote to stderr from its first ERROR line on, or else why it did not run.
 * mise can spread one error over several lines, so all of them are kept,
 * without its prefix and its closing advice to use --verbose.
 */
function failureReason(out) {
  const lines = out.stderr.split("\n").map((s) => s.trim()).filter(Boolean);
  const first = lines.findIndex((s) => s.startsWith("mise ERROR"));
  const said = lines
    .slice(Math.max(first, 0))
    .map((s) => s.replace(/^mise ERROR\s*/, ""))
    .filter((s) => !s.startsWith("Run with --verbose"))
    .join(" ");
  const reason = said || out.error || "it gave no reason";
  if (reason.length > REASON_MAX) return `${reason.slice(0, REASON_MAX - 3)}...`;
  return reason.endsWith(".") ? reason : `${reason}.`;
}

function result(check, status, message, extra = {}) {
  return { id: check.id, title: check.title, status, message, ...extra };
}

/** Where the extension recommendations are read from, in order. */
const RECOMMENDATION_FILES = [
  ".vscode/extensions.json",
  "editor/vscode/extensions.json",
];

/**
 * The m3l starter settings, as the Doctor ships them. It is a copy of
 * `editor/vscode/settings.json` that `bin/check-editor-files.mjs` keeps equal,
 * so the Doctor compares any repository with the starter, not only m3l-dev.
 */
const STARTER_SETTINGS = join(__dirname, "..", "starter", "settings.json");

/** The repository's own copy of the starter settings. */
const WORKSPACE_SETTINGS = ".vscode/settings.json";

/** True when `value` is a plain JSON object, not null or an array. */
function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** JSON text with object keys sorted, so equal values give equal text. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (isObject(value)) {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  }
  return value === undefined ? "undefined" : JSON.stringify(value);
}

/** A setting's value for a message, cut short when it is long. */
function shown(value) {
  if (value === undefined) return "not set";
  const text = canonical(value);
  return text.length > 60 ? `${text.slice(0, 57)}...` : text;
}

/**
 * The starter keys whose value in `actual` differs from `expected`, as
 * `{ key, want, got }`, in the starter's order. Keys that only `actual` has
 * are a repository's own choice and are not drift.
 */
function settingsDrift(expected, actual) {
  const drift = [];
  for (const [key, want] of Object.entries(expected)) {
    const got = Object.hasOwn(actual, key) ? actual[key] : undefined;
    if (canonical(got) !== canonical(want)) drift.push({ key, want, got });
  }
  return drift;
}

const CHECKS = [
  {
    id: "mise",
    title: "mise",
    async run(ctx) {
      const toml = readOptional(ctx.root, "mise.toml");
      if (toml === null) {
        return result(this, "skip", "No mise.toml in this repository.");
      }
      const { minVersion } = parseMiseToml(toml);
      const out = await ctx.run("mise", ["--version"]);
      if (!out.ok) {
        return result(this, "fail", "mise is not installed or not on PATH.", {
          file: "mise.toml",
          hint: "Install mise: `brew install mise` on Apple Silicon, `sudo port install mise` on an Intel Mac.",
        });
      }
      const live = firstLine(out.stdout).split(/\s+/)[0];
      if (minVersion && compareVersions(live, minVersion) < 0) {
        return result(
          this,
          "fail",
          `mise ${live} is older than min_version ${minVersion}.`,
          { file: "mise.toml", hint: "Upgrade mise with the installer you used." },
        );
      }
      return result(this, "pass", `mise ${live}${minVersion ? `, at least ${minVersion}` : ""}.`);
    },
  },
  {
    id: "tools",
    title: "Locked tools",
    async run(ctx) {
      const toml = readOptional(ctx.root, "mise.toml");
      const lock = readOptional(ctx.root, "mise.lock");
      if (toml === null) {
        return result(this, "skip", "No mise.toml in this repository.");
      }
      if (lock === null) {
        return result(this, "fail", "mise.toml has no mise.lock beside it.", {
          file: "mise.toml",
          hint: "Run `mise lock --platform linux-x64,linux-arm64,macos-x64,macos-arm64` and commit the lock.",
        });
      }
      const { tools } = parseMiseToml(toml);
      const locked = parseMiseLock(lock);
      const out = await ctx.run("mise", ["ls", "--current", "--json"]);
      // No usable answer is a fail, not a skip: the repository does pin tools,
      // and a skip would let the CLI exit 0 with none of them compared.
      const unanswered = {
        file: "mise.lock",
        hint: "Run `mise ls --current` in this repository to see what mise reports.",
      };
      if (!out.ok) {
        return result(
          this,
          "fail",
          `\`mise ls\` failed, so the tools were not compared: ${failureReason(out)}`,
          unanswered,
        );
      }
      let current;
      try {
        current = JSON.parse(out.stdout);
      } catch (error) {
        return result(
          this,
          "fail",
          `mise ls --json printed something that is not JSON: ${firstLine(error.message)}`,
          unanswered,
        );
      }
      if (!isObject(current)) {
        return result(this, "fail", "mise ls --json did not print an object of tools.", unanswered);
      }
      const problems = [];
      const fine = [];
      for (const [name, wanted] of Object.entries(tools)) {
        if (!(locked[name] ?? []).includes(wanted)) {
          problems.push(`${name} ${wanted} is not in mise.lock`);
          continue;
        }
        const entries = (Array.isArray(current[name]) ? current[name] : []).filter(
          (e) => e !== null && typeof e === "object",
        );
        const match = entries.find((e) => e.version === wanted);
        if (match?.installed) {
          fine.push(`${name} ${wanted}`);
        } else if (entries.length > 0 && entries[0].version !== wanted) {
          problems.push(`${name} is ${entries[0].version}, the lock says ${wanted}`);
        } else {
          problems.push(`${name} ${wanted} is not installed`);
        }
      }
      if (problems.length > 0) {
        return result(this, "fail", `${problems.join("; ")}.`, {
          file: "mise.lock",
          hint: "Run `mise install --locked` in this repository.",
        });
      }
      return result(this, "pass", `${fine.join(", ")} match mise.lock.`);
    },
  },
  {
    id: "signing",
    title: "Commit signing",
    async run(ctx) {
      const get = async (key) => {
        const out = await ctx.run("git", ["-C", ctx.root, "config", "--get", key]);
        return out.ok ? firstLine(out.stdout) : "";
      };
      const gitVersion = await ctx.run("git", ["--version"]);
      if (!gitVersion.ok) {
        return result(this, "fail", "git is not installed or not on PATH.");
      }
      const missing = [];
      if ((await get("commit.gpgsign")) !== "true") missing.push("commit.gpgsign is not true");
      const key = await get("user.signingkey");
      if (key === "") missing.push("user.signingkey is not set");
      const format = (await get("gpg.format")) || "openpgp";
      if (missing.length > 0) {
        return result(this, "fail", `Commits will not be signed: ${missing.join(", ")}.`, {
          hint: "The main ruleset rejects unsigned commits. See GitHub's guide to signing commits, then set commit.gpgsign and user.signingkey.",
        });
      }
      return result(this, "pass", `Commits are signed (gpg.format ${format}).`);
    },
  },
  {
    id: "extensions",
    title: "Recommended extensions",
    async run(ctx) {
      const file = RECOMMENDATION_FILES.find((f) => existsSync(join(ctx.root, f)));
      if (!file) {
        return result(this, "skip", "No .vscode/extensions.json lists recommendations.");
      }
      let wanted;
      try {
        const data = parseJsonc(readFileSync(join(ctx.root, file), "utf8"));
        wanted = (Array.isArray(data.recommendations) ? data.recommendations : []).map(
          (id) => String(id).toLowerCase(),
        );
      } catch (error) {
        return result(this, "fail", `${file} is not valid JSON: ${error.message}`, { file });
      }
      if (wanted.length === 0) {
        return result(this, "skip", `${file} recommends no extension.`, { file });
      }
      const installed = await ctx.installedExtensions();
      if (installed === null) {
        return result(this, "skip", "Cannot list installed extensions: the `code` command is not on PATH.", {
          file,
        });
      }
      const have = new Set(installed.map((id) => id.toLowerCase()));
      const absent = wanted.filter((id) => !have.has(id));
      if (absent.length > 0) {
        return result(this, "warn", `Not installed: ${absent.join(", ")}.`, {
          file,
          hint: "Install them from the Extensions view: Show Recommended Extensions.",
        });
      }
      return result(this, "pass", `All ${wanted.length} recommended extensions are installed.`, { file });
    },
  },
  {
    id: "settings",
    title: "Editor settings",
    async run(ctx) {
      const starter = parseJsonc(readFileSync(STARTER_SETTINGS, "utf8"));
      if (!isObject(starter)) throw new Error("the Doctor's starter settings are not a JSON object");
      const keys = Object.keys(starter);
      const file = existsSync(join(ctx.root, WORKSPACE_SETTINGS)) ? WORKSPACE_SETTINGS : undefined;
      const where = file ? { file } : {};
      // In VS Code, compare what the editor uses for this folder: user,
      // profile, workspace and folder settings together. The CLI cannot read
      // those, so it compares the repository's own copy of the starter.
      let actual = await ctx.effectiveSettings(keys);
      let source = "VS Code's settings for this folder";
      if (actual === null) {
        if (!file) {
          return result(this, "skip", `No ${WORKSPACE_SETTINGS}, and VS Code's settings cannot be read here.`);
        }
        try {
          actual = parseJsonc(readFileSync(join(ctx.root, file), "utf8"));
        } catch (error) {
          return result(this, "fail", `${file} is not valid JSON: ${error.message}`, where);
        }
        if (!isObject(actual)) {
          return result(this, "fail", `${file} is not a JSON object of settings.`, where);
        }
        source = file;
      } else if (!isObject(actual)) {
        return result(this, "skip", "VS Code did not answer with the settings, so they were not compared.", where);
      }
      const drift = settingsDrift(starter, actual);
      if (drift.length > 0) {
        const listed = drift
          .slice(0, 5)
          .map((d) => `${d.key} is ${shown(d.got)} (starter: ${shown(d.want)})`)
          .join("; ");
        const more = drift.length > 5 ? `; and ${drift.length - 5} more` : "";
        return result(
          this,
          "warn",
          `${drift.length} of ${keys.length} starter settings differ in ${source}: ${listed}${more}.`,
          {
            ...where,
            hint: "In VS Code, run m3l: Apply Recommended Settings. Elsewhere, copy editor/vscode/settings.json from m3l-dev into .vscode/settings.json, or use the m3l profile.",
            drift,
          },
        );
      }
      return result(this, "pass", `All ${keys.length} starter settings match in ${source}.`, where);
    },
  },
  {
    id: "editorconfig",
    title: "EditorConfig",
    async run(ctx) {
      const text = readOptional(ctx.root, ".editorconfig");
      if (text === null) {
        return result(this, "skip", "No .editorconfig in this repository.");
      }
      if (!/^\s*root\s*=\s*true\s*$/im.test(text)) {
        return result(this, "warn", ".editorconfig does not say root = true, so files above it also apply.", {
          file: ".editorconfig",
        });
      }
      // The m3l starters recommend no EditorConfig extension: Prettier reads
      // .editorconfig, so this check asks only that the file stands alone.
      return result(this, "pass", ".editorconfig is present and says root = true.", {
        file: ".editorconfig",
      });
    },
  },
  {
    id: "design",
    title: "m3l-design copy",
    async run(ctx) {
      const sums = readOptional(ctx.root, "design/SHA256SUMS");
      if (sums === null) {
        return result(this, "skip", "This repository does not vendor m3l-design.");
      }
      const marker = readOptional(ctx.root, "design/README.md") ?? "";
      const version = /Version copied:\*\*\s*`([^`]+)`/.exec(marker)?.[1] ?? "an unknown version";
      const changed = [];
      let count = 0;
      for (const line of sums.split("\n")) {
        const m = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(line.trim());
        if (!m) continue;
        count++;
        const path = join(ctx.root, "design", m[2]);
        // SHA256SUMS is repository text: never follow it out of design/.
        const inside = relative(join(ctx.root, "design"), path);
        if (inside === "" || inside.startsWith("..") || isAbsolute(inside)) {
          changed.push(`${m[2]} (outside design/)`);
          continue;
        }
        // Read once and classify the error, instead of checking first and
        // reading later: the file could change in between.
        let bytes;
        try {
          bytes = readFileSync(path);
        } catch (error) {
          const why = { ENOENT: "missing", ENOTDIR: "missing", EISDIR: "not a file" }[error.code] ?? "unreadable";
          changed.push(`${m[2]} (${why})`);
          continue;
        }
        const hash = createHash("sha256").update(bytes).digest("hex");
        if (hash !== m[1]) changed.push(m[2]);
      }
      if (changed.length > 0) {
        const shown = changed.slice(0, 5).join(", ");
        const more = changed.length > 5 ? ` and ${changed.length - 5} more` : "";
        return result(this, "fail", `The m3l-design ${version} copy differs from design/SHA256SUMS: ${shown}${more}.`, {
          file: "design/README.md",
          hint: "Never edit design/ by hand. Re-sync it with bin/sync-design.sh from an m3l-design checkout.",
        });
      }
      return result(this, "pass", `m3l-design ${version}, ${count} files match design/SHA256SUMS.`, {
        file: "design/README.md",
      });
    },
  },
];

/** Says in words why `execFile` reported `error` for `cmd`. */
function describeError(cmd, error, timeout) {
  if (error.code === "ENOENT") return `${cmd} was not found on PATH`;
  if (typeof error.code === "number") return `it exited with status ${error.code}`;
  if (error.killed && !error.code) return `it did not finish in ${timeout / 1000} seconds`;
  return firstLine(error.message);
}

/**
 * Runs a command and resolves `{ ok, stdout, stderr, error }`; never rejects.
 * `error` says why the command failed, even when it printed nothing, and is
 * null when it did not fail.
 */
function runCommand(cmd, args, options = {}) {
  const settings = { timeout: 15000, encoding: "utf8", ...options };
  return new Promise((resolve) => {
    execFile(cmd, args, settings, (error, stdout, stderr) => {
      resolve({
        ok: !error,
        stdout: stdout ?? "",
        stderr: stderr ?? "",
        error: error ? describeError(cmd, error, settings.timeout) : null,
      });
    });
  });
}

/**
 * Runs the checks named in `only` (all by default) minus those in `skip`,
 * in a fixed order, and resolves their results. A check that throws becomes
 * a `fail` result instead of stopping the run.
 */
async function runChecks(ctx, { only = null, skip = [] } = {}) {
  const known = new Set(CHECKS.map((c) => c.id));
  for (const id of [...(only ?? []), ...skip]) {
    if (!known.has(id)) throw new Error(`Unknown check "${id}". Known: ${[...known].join(", ")}.`);
  }
  let cached = null;
  const full = {
    run: runCommand,
    installedExtensions: async () => null,
    effectiveSettings: async () => null,
    ...ctx,
  };
  // Two checks ask for the installed extensions; ask once.
  const ask = full.installedExtensions;
  full.installedExtensions = () => (cached ??= Promise.resolve(ask()));
  const results = [];
  for (const check of CHECKS) {
    if (only && !only.includes(check.id)) continue;
    if (skip.includes(check.id)) continue;
    try {
      results.push(await check.run.call(check, full));
    } catch (error) {
      results.push(result(check, "fail", `The check itself failed: ${error.message}`));
    }
  }
  return results;
}

/** Counts results by status. */
function summarize(results) {
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const r of results) counts[r.status]++;
  return counts;
}

module.exports = {
  CHECKS,
  RECOMMENDATION_FILES,
  STARTER_SETTINGS,
  compareVersions,
  parseJsonc,
  parseMiseLock,
  parseMiseToml,
  runChecks,
  runCommand,
  settingsDrift,
  shown,
  summarize,
};
