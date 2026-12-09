#!/usr/bin/env node
/**
 * Keeps the editor files in `editor/` and this repository's own `.vscode/` in
 * step. The starters in `editor/vscode/` are the source; everything else is
 * derived from them. Fails when:
 *
 * - a starter is missing, is not valid JSON, or has the wrong shape;
 * - a recommendation is not a `publisher.name` extension id, or is listed twice;
 * - `.vscode/extensions.json` or `.vscode/settings.json` differs from its starter;
 * - the Doctor's copy of the settings starter, `extension/starter/settings.json`,
 *   differs from it;
 * - the `m3l` extension pack does not list exactly the recommended extensions,
 *   is not at the Doctor's version, or lacks the README or LICENSE it ships;
 * - `editor/m3l.code-profile` is not the profile built from the starters;
 * - the Doctor or the pack does not ship the MONTE3L icon and the brand
 *   licence copied from `design/`, or its gallery banner is not the dark
 *   surface colour of `design/tokens.css` (tracker: M3L-230).
 * - the Doctor or the pack has no "files" list, so vsce would package every
 *   file in its folder and warn that it found no allowlist.
 *
 * Run with `--write` to rebuild `editor/m3l.code-profile`, the `.vscode/`
 * copies, the Doctor's copy of the settings starter and the icon and brand
 * licence copies, then run it again without the flag.
 */
import process from "node:process";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseJsonFlag, createReporter, repoRoot } from "./lib/report.mjs";

const EXTENSIONS = "editor/vscode/extensions.json";
const SETTINGS = "editor/vscode/settings.json";
const PACK_DIR = "editor/extension-pack";
const PACK = `${PACK_DIR}/package.json`;
const PACK_FILES = ["README.md", "LICENSE"];
const DOCTOR = "extension/package.json";
const PROFILE = "editor/m3l.code-profile";
const PROFILE_NAME = "m3l";
const COPIES = [
  [EXTENSIONS, ".vscode/extensions.json"],
  [SETTINGS, ".vscode/settings.json"],
  // The Doctor ships this copy and compares a machine's settings with it.
  [SETTINGS, "extension/starter/settings.json"],
];
// The MONTE3L app icon and its licence notice, from the vendored m3l-design
// copy. A re-sync of `design/` that changes them makes the copies in each
// extension differ, and `--write` copies them again.
const ICON_SOURCE = "design/source/brand/favicon/icon-512.png";
const BRAND_LICENSE_SOURCE = "design/source/brand/LICENSE.md";
const ICON_NAME = "icon.png";
// vsce takes a file named LICENSE, LICENSE.md or LICENSE.txt as the
// extension's licence, so the brand notice needs a name outside that pattern.
const BRAND_LICENSE_NAME = "BRAND-LICENSE.md";
// The smallest icon side, in pixels, that the extension manifest reference accepts.
const MIN_ICON_SIZE = 128;
const TOKENS = "design/tokens.css";
const DARK_BLOCK = '[data-theme="dark"] {';
const BRANDED = [
  ["extension", DOCTOR],
  [PACK_DIR, PACK],
];
const EXTENSION_ID = /^[A-Za-z0-9][A-Za-z0-9-]*\.[A-Za-z0-9][A-Za-z0-9-]*$/;

/**
 * The VS Code profile for the given settings text and extension ids. The shape
 * is VS Code's `IUserDataProfileTemplate`: `settings` and `extensions` are
 * JSON strings, and `settings` wraps the settings file's text in another one.
 */
export function buildProfile(settingsText, ids) {
  const profile = {
    name: PROFILE_NAME,
    settings: JSON.stringify({ settings: settingsText }),
    extensions: JSON.stringify(ids.map((id) => ({ identifier: { id } }))),
  };
  return `${JSON.stringify(profile, null, 2)}\n`;
}

/**
 * Reads the width and height from a PNG file's IHDR chunk.
 *
 * @param {Uint8Array} bytes - the whole file.
 * @returns {{ width: number, height: number }}
 * @throws {TypeError} when the bytes do not start with a PNG signature and an IHDR chunk.
 */
export function pngSize(bytes) {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || signature.some((byte, i) => bytes[i] !== byte)) {
    throw new TypeError("not a PNG file: the signature is missing");
  }
  if (String.fromCharCode(...bytes.subarray(12, 16)) !== "IHDR") {
    throw new TypeError("not a PNG file: the first chunk is not IHDR");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** The `--color-surface-default` declared directly in the dark theme's block, or undefined. */
export function darkSurface(css) {
  const lines = css.split("\n");
  const start = lines.indexOf(DARK_BLOCK);
  if (start === -1) return undefined;
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("}")) break;
    const match = /^\s*--color-surface-default:\s*([^;]+);/.exec(line);
    if (match) return match[1].trim();
  }
  return undefined;
}

/** Parses a file as JSON, reporting a failure and returning null if it cannot. */
function readJson(root, path, reporter) {
  const full = join(root, path);
  if (!existsSync(full)) {
    reporter.fail(`${path} is missing`);
    return null;
  }
  const text = readFileSync(full, "utf8");
  try {
    return { text, value: JSON.parse(text) };
  } catch (error) {
    reporter.fail(`${path} is not valid JSON: ${error.message}`);
    return null;
  }
}

/** The recommended extension ids, or null when the starter is unusable. */
function readRecommendations(root, reporter) {
  const file = readJson(root, EXTENSIONS, reporter);
  if (!file) return null;
  const ids = file.value?.recommendations;
  if (!Array.isArray(ids) || ids.length === 0) {
    reporter.fail(`${EXTENSIONS} has no "recommendations" list`);
    return null;
  }
  let usable = true;
  const seen = new Set();
  for (const id of ids) {
    if (typeof id !== "string" || !EXTENSION_ID.test(id)) {
      reporter.fail(`${EXTENSIONS} lists ${JSON.stringify(id)}, which is not a publisher.name id`);
      usable = false;
    } else if (seen.has(id.toLowerCase())) {
      reporter.fail(`${EXTENSIONS} lists ${id} twice`);
      usable = false;
    }
    seen.add(String(id).toLowerCase());
  }
  if (usable) reporter.ok(`${EXTENSIONS} recommends ${ids.length} extensions`);
  return usable ? ids : null;
}

/** Runs the check, or with `write` rebuilds the derived files first. */
export function check(root, reporter, { write = false } = {}) {
  const ids = readRecommendations(root, reporter);
  const settings = readJson(root, SETTINGS, reporter);
  if (settings) {
    const value = settings.value;
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      reporter.fail(`${SETTINGS} is not a JSON object`);
    } else {
      reporter.ok(`${SETTINGS} is a JSON object with ${Object.keys(value).length} settings`);
    }
  }

  for (const [source, copy] of COPIES) {
    const sourcePath = join(root, source);
    if (!existsSync(sourcePath)) continue;
    const sourceText = readFileSync(sourcePath, "utf8");
    const copyPath = join(root, copy);
    if (write) {
      mkdirSync(dirname(copyPath), { recursive: true });
      writeFileSync(copyPath, sourceText);
    }
    if (!existsSync(copyPath)) {
      reporter.fail(`${copy} is missing; run \`node bin/check-editor-files.mjs --write\``);
    } else if (readFileSync(copyPath, "utf8") !== sourceText) {
      reporter.fail(`${copy} differs from ${source}; run \`node bin/check-editor-files.mjs --write\``);
    } else {
      reporter.ok(`${copy} matches ${source}`);
    }
  }

  const pack = readJson(root, PACK, reporter);
  if (pack && ids) {
    const listed = pack.value?.extensionPack;
    const want = ids.map((id) => id.toLowerCase()).sort();
    const got = Array.isArray(listed) ? listed.map((id) => String(id).toLowerCase()).sort() : null;
    if (!got) {
      reporter.fail(`${PACK} has no "extensionPack" list`);
    } else if (JSON.stringify(got) !== JSON.stringify(want)) {
      reporter.fail(`${PACK} "extensionPack" must list exactly the extensions in ${EXTENSIONS}`);
    } else {
      reporter.ok(`${PACK} packs the ${ids.length} recommended extensions`);
    }
    for (const key of ["name", "publisher", "version"]) {
      if (typeof pack.value?.[key] !== "string" || pack.value[key] === "") {
        reporter.fail(`${PACK} has no "${key}"`);
      }
    }
    const engine = pack.value?.engines?.vscode;
    if (typeof engine !== "string" || engine === "" || engine === "*") {
      reporter.fail(`${PACK} needs an "engines.vscode" range other than "*"`);
    }
    // The pack is released with the Doctor, at the same version, and
    // release-please bumps both (release-please-config.json).
    const doctor = readJson(root, DOCTOR, reporter);
    if (doctor && pack.value?.version !== doctor.value?.version) {
      reporter.fail(`${PACK} version ${pack.value?.version} differs from ${DOCTOR} version ${doctor.value?.version}`);
    }
    // vsce packages these into the .vsix: the Marketplace page and the licence.
    for (const file of PACK_FILES) {
      if (!existsSync(join(root, PACK_DIR, file))) {
        reporter.fail(`${PACK_DIR}/${file} is missing; the packaged pack needs it`);
      }
    }
  }

  if (ids && settings) {
    const expected = buildProfile(settings.text, ids);
    const profilePath = join(root, PROFILE);
    if (write) writeFileSync(profilePath, expected);
    if (!existsSync(profilePath)) {
      reporter.fail(`${PROFILE} is missing; run \`node bin/check-editor-files.mjs --write\``);
    } else if (readFileSync(profilePath, "utf8") !== expected) {
      reporter.fail(`${PROFILE} is not built from the starters; run \`node bin/check-editor-files.mjs --write\``);
    } else {
      reporter.ok(`${PROFILE} is built from the starters`);
    }
  }

  checkBrand(root, reporter, write);
}

/** Checks that each extension ships the icon, the brand licence and a dark banner. */
function checkBrand(root, reporter, write) {
  const missing = [ICON_SOURCE, BRAND_LICENSE_SOURCE].filter((path) => !existsSync(join(root, path)));
  if (missing.length > 0) {
    for (const path of missing) reporter.fail(`${path} is missing; re-sync design/ from m3l-design`);
    return;
  }
  const icon = readFileSync(join(root, ICON_SOURCE));
  try {
    const { width, height } = pngSize(icon);
    if (width !== height || width < MIN_ICON_SIZE) {
      reporter.fail(`${ICON_SOURCE} is ${width} x ${height}; the icon must be square and at least ${MIN_ICON_SIZE} pixels`);
    }
  } catch (error) {
    reporter.fail(`${ICON_SOURCE}: ${error.message}`);
  }
  const notice = readFileSync(join(root, BRAND_LICENSE_SOURCE));
  const tokens = join(root, TOKENS);
  const surface = existsSync(tokens) ? darkSurface(readFileSync(tokens, "utf8")) : undefined;
  if (!surface) reporter.fail(`${TOKENS} has no --color-surface-default in its ${DARK_BLOCK} block`);

  for (const [dir, manifestPath] of BRANDED) {
    for (const [source, name, bytes] of [
      [ICON_SOURCE, ICON_NAME, icon],
      [BRAND_LICENSE_SOURCE, BRAND_LICENSE_NAME, notice],
    ]) {
      const copy = `${dir}/${name}`;
      if (write) writeFileSync(join(root, copy), bytes);
      if (!existsSync(join(root, copy))) {
        reporter.fail(`${copy} is missing; run \`node bin/check-editor-files.mjs --write\``);
      } else if (!readFileSync(join(root, copy)).equals(bytes)) {
        reporter.fail(`${copy} differs from ${source}; run \`node bin/check-editor-files.mjs --write\``);
      } else {
        reporter.ok(`${copy} matches ${source}`);
      }
    }
    const manifest = readJson(root, manifestPath, reporter)?.value;
    if (!manifest) continue;
    if (manifest.icon !== ICON_NAME) reporter.fail(`${manifestPath} must name "${ICON_NAME}" as its "icon"`);
    // With a "files" list, vsce packages only what it names. Without one it
    // packages the whole folder and warns, so each extension must have one.
    if (Array.isArray(manifest.files)) {
      for (const name of [ICON_NAME, BRAND_LICENSE_NAME]) {
        if (!manifest.files.includes(name)) reporter.fail(`${manifestPath} "files" must list ${name}`);
      }
    } else {
      reporter.fail(`${manifestPath} needs a "files" list so the .vsix holds only what it names`);
    }
    const banner = manifest.galleryBanner;
    if (banner?.theme !== "dark" || (surface && String(banner?.color).toLowerCase() !== surface.toLowerCase())) {
      reporter.fail(`${manifestPath} needs a dark "galleryBanner" in the dark surface colour ${surface}`);
    } else {
      reporter.ok(`${manifestPath} names the icon and a dark gallery banner`);
    }
  }
}

// Run only when executed directly, so buildProfile can be imported.
// pathToFileURL encodes spaces and other characters the same way import.meta.url does.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  const reporter = createReporter(parseJsonFlag(argv));
  check(repoRoot(), reporter, { write: argv.includes("--write") });
  reporter.finish();
}
