// SPDX-FileCopyrightText: 2026 Enrico Lionello (enri3l), Giulia Montevecchi (giulmonte), monte3l
// SPDX-License-Identifier: MIT

/**
 * Turns Doctor results into what the extension shows, without touching the
 * `vscode` API, so it can be tested with `node --test`:
 *
 * - `lines`: the output channel text, one line per check plus hints;
 * - `diagnostics`: one entry per failed or warned check, for the Problems
 *   view, with the repository file it belongs to (or none, for the folder);
 * - `status`: the status bar text.
 */
"use strict";

const { summarize } = require("./checks.cjs");

const MARK = { pass: "  ok", warn: "warn", fail: "fail", skip: "skip" };
const SEVERITY = { fail: "error", warn: "warning" };

function plan(results) {
  const lines = [];
  const diagnostics = [];
  for (const r of results) {
    lines.push(`${MARK[r.status]}  ${r.title}: ${r.message}`);
    if (r.hint && SEVERITY[r.status]) lines.push(`      ${r.hint}`);
    if (SEVERITY[r.status]) {
      diagnostics.push({
        file: r.file ?? null,
        severity: SEVERITY[r.status],
        code: r.id,
        message: r.hint ? `${r.title}: ${r.message} ${r.hint}` : `${r.title}: ${r.message}`,
      });
    }
  }
  const c = summarize(results);
  let text = "$(check) m3l";
  if (c.fail > 0) text = `$(error) m3l: ${c.fail}`;
  else if (c.warn > 0) text = `$(warning) m3l: ${c.warn}`;
  return { lines, diagnostics, status: { text, counts: c } };
}

module.exports = { plan };
