#!/usr/bin/env node
/**
 * Installs Atkinson Hyperlegible Mono, the editor font the starters in
 * `editor/vscode/settings.json` name, for the current user. Run it with
 * `mise run fonts`.
 *
 * The files come from the upstream repository at a pinned commit, and each is
 * checked against its SHA-256 below before anything is written. A file that is
 * already installed with the right checksum is left alone, so a second run
 * changes nothing.
 *
 *   --check    Report what is installed and what is missing, and change nothing.
 *              Exits 1 when a font is missing or differs.
 *   --dir DIR  Install into DIR instead of the user font folder.
 *   --json     Print one JSON report instead of lines.
 *
 * macOS installs into ~/Library/Fonts. Linux installs into
 * $XDG_DATA_HOME/fonts (default ~/.local/share/fonts) and refreshes fontconfig
 * when `fc-cache` exists. Windows is not supported yet: per-user fonts there
 * also need a registry entry.
 */
import process from "node:process";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseJsonFlag, createReporter } from "./lib/report.mjs";

// googlefonts/atkinson-hyperlegible-next-mono, the source m3l-design's font
// licence names. Bump the commit and both checksums together.
const COMMIT = "154d50362016cc3e873eb21d242cd0772384c8f9";
const BASE = `https://raw.githubusercontent.com/googlefonts/atkinson-hyperlegible-next-mono/${COMMIT}/fonts/variable`;

export const FONTS = [
  {
    file: "AtkinsonHyperlegibleMono[wght].ttf",
    sha256: "5ce8b1698d1ded7dff2178c1a3ad159470085a58ea239e8b2cb88f4fb4a6f646",
  },
  {
    file: "AtkinsonHyperlegibleMono-Italic[wght].ttf",
    sha256: "e18f523877530e4abe229df6a36d394326254da488a7f5abb9b7b5ea8f780cd4",
  },
];

// Each pinned file is about 55 KB. Anything far larger is not the font, so stop
// reading instead of holding it in memory.
const MAX_BYTES = 1024 * 1024;

/** The user font folder for a platform, or null where none is supported. */
export function fontDir(platform = process.platform, env = process.env, home = homedir()) {
  if (platform === "darwin") return join(home, "Library", "Fonts");
  if (platform === "linux") return join(env.XDG_DATA_HOME || join(home, ".local", "share"), "fonts");
  return null;
}

/** The URL of a font file at the pinned commit. */
export function fontUrl(file) {
  return `${BASE}/${encodeURIComponent(file)}`;
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

/** "installed", "missing" or "differs" for one font in a folder. */
export function fontState(dir, font) {
  const path = join(dir, font.file);
  if (!existsSync(path)) return "missing";
  return sha256(readFileSync(path)) === font.sha256 ? "installed" : "differs";
}

async function download(font) {
  const url = fontUrl(font.file);
  // The pinned URL never redirects, so a redirect means something changed.
  const response = await fetch(url, { redirect: "error" });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  if (Number(response.headers.get("content-length")) > MAX_BYTES) {
    throw new Error(`${font.file} is larger than ${MAX_BYTES} bytes`);
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error(`${font.file} is larger than ${MAX_BYTES} bytes`);
    chunks.push(chunk);
  }
  const buffer = Buffer.concat(chunks);
  const actual = sha256(buffer);
  if (actual !== font.sha256) {
    throw new Error(`checksum mismatch for ${font.file}: expected ${font.sha256}, got ${actual}`);
  }
  return buffer;
}

/** Writes verified bytes next to the target, then renames, so no half file is left. */
function writeVerified(path, buffer) {
  const partial = `${path}.${process.pid}.partial`;
  // "wx" refuses an existing file or link at the temporary name, so only a
  // file this run created is ever removed below.
  const fd = openSync(partial, "wx");
  try {
    try {
      writeFileSync(fd, buffer);
    } finally {
      closeSync(fd);
    }
    renameSync(partial, path);
  } catch (error) {
    rmSync(partial, { force: true });
    throw error;
  }
}

/** Checks, or installs, every font into `dir`. */
export async function run(dir, reporter, { checkOnly = false } = {}) {
  let wrote = false;
  for (const font of FONTS) {
    const state = fontState(dir, font);
    if (state === "installed") {
      reporter.ok(`${font.file} is installed in ${dir}`);
      continue;
    }
    if (checkOnly) {
      reporter.fail(`${font.file} is ${state === "missing" ? "missing from" : "different in"} ${dir}; run \`mise run fonts\``);
      continue;
    }
    try {
      const buffer = await download(font);
      mkdirSync(dir, { recursive: true });
      writeVerified(join(dir, font.file), buffer);
      wrote = true;
      reporter.ok(`${font.file} ${state === "missing" ? "installed" : "replaced"} in ${dir}`);
    } catch (error) {
      reporter.fail(`${font.file} was not installed: ${error.message}`);
    }
  }
  return wrote;
}

/** Refreshes the fontconfig cache on Linux when `fc-cache` is present. */
function refreshFontCache(dir, reporter) {
  try {
    execFileSync("fc-cache", ["-f", dir], { stdio: "ignore" });
    reporter.ok("fontconfig cache refreshed");
  } catch (error) {
    if (error.code === "ENOENT") {
      reporter.warn("fc-cache not found; the font may not show until the next login");
    } else {
      reporter.warn(`fc-cache failed: ${error.message}`);
    }
  }
}

// Run only when executed directly, so the helpers can be imported.
// pathToFileURL encodes spaces and other characters the same way import.meta.url does.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  const reporter = createReporter(parseJsonFlag(argv));
  const dirFlag = argv.indexOf("--dir");
  const custom = dirFlag === -1 ? null : argv[dirFlag + 1];
  const dir = custom ?? fontDir();
  if (dirFlag !== -1 && !custom) {
    reporter.fail("--dir needs a folder");
  } else if (!dir) {
    reporter.fail(
      `${process.platform} is not supported yet. Install the fonts by hand from ${BASE}/ or pass --dir`,
    );
  } else {
    const wrote = await run(dir, reporter, { checkOnly: argv.includes("--check") });
    if (wrote && !custom && process.platform === "linux") refreshFontCache(dir, reporter);
  }
  reporter.finish();
}
