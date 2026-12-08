// SPDX-FileCopyrightText: 2026 Enrico Lionello (enri3l), Giulia Montevecchi (giulmonte), monte3l
// SPDX-License-Identifier: MIT
//
// Fails when the documentation and the code disagree:
// - the Doctor checks table in extension/README.md against the ids in CHECKS
//   (extension/lib/checks.cjs),
// - the Node.js and pnpm majors the README Requirements section names against
//   the versions mise.toml pins.
//
// The docs kit runs this as a parity module (docs.config.mjs `parity`), so
// `node design/source/docs-kit/build.mjs --check` covers it. Standalone:
// `node bin/doc-parity.mjs` prints ok or the drift and exits 1.
// tracker: M3L-229
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { assertSameSet, codeSpans, section, tableColumn } from "../design/source/docs-kit/lib/parity.mjs";

const require = createRequire(import.meta.url);
const { CHECKS, parseMiseToml } = require("../extension/lib/checks.cjs");

const read = (root, path) => readFileSync(join(root, path), "utf8");

/** The major of a version string such as "26.14.0". */
export const major = (version) => String(version).split(".")[0];

/** Returns one message per drift; empty when the documentation matches the code. */
export default function check({ root }) {
  const problems = [];

  const doctor = section(read(root, "extension/README.md"), "What it checks");
  if (doctor === null) problems.push("extension/README.md has no What it checks section");
  else {
    problems.push(
      ...assertSameSet(
        "extension/README.md checks table",
        tableColumn(doctor, "Check").flatMap(codeSpans),
        CHECKS.map((c) => c.id),
      ),
    );
  }

  const { tools } = parseMiseToml(read(root, "mise.toml"));
  const requirements = section(read(root, "README.md"), "Requirements");
  if (requirements === null) problems.push("README has no Requirements section");
  else {
    for (const [tool, label] of [
      ["node", "Node.js"],
      ["pnpm", "pnpm"],
    ]) {
      if (!(tool in tools)) {
        problems.push(`mise.toml pins no ${tool}`);
        continue;
      }
      const wanted = `${label} ${major(tools[tool])}`;
      if (!new RegExp(`\\b${wanted.replace(".", "\\.")}\\b`).test(requirements)) {
        problems.push(`README Requirements does not name ${wanted}, the major mise.toml pins`);
      }
    }
  }
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const problems = check({ root });
  if (problems.length === 0) console.log("doc-parity: ok");
  else {
    for (const problem of problems) console.error(`doc-parity: ${problem}`);
    process.exit(1);
  }
}
