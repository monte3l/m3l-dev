// SPDX-FileCopyrightText: 2026 Enrico Lionello (enri3l), Giulia Montevecchi (giulmonte), monte3l
// SPDX-License-Identifier: MIT

/**
 * Plans the extension's "m3l: Apply Recommended Settings" step without the
 * `vscode` API, so `node --test` covers it. The checks stay read-only: this
 * module only decides what to offer and how to word the outcome, and the
 * extension writes a setting only after a person picks it and a target.
 *
 * A target is where a value is written:
 *
 * - `user`: the person's user settings in the active profile, for every
 *   folder they open;
 * - `folder`: the workspace folder's `.vscode/settings.json`, which a
 *   repository usually commits.
 *
 * VS Code uses the most specific value: folder over workspace over user. A
 * value written to user settings has no effect where a workspace or folder
 * setting names the same key, so the plan says so instead of writing it
 * silently.
 */
"use strict";

const { shown } = require("./checks.cjs");

const TARGETS = {
  user: {
    id: "user",
    label: "User settings",
    description: "every folder you open, in the active profile",
    // The scopes of `WorkspaceConfiguration.inspect()` that win over it.
    overriddenBy: [
      ["workspaceFolderValue", "folder"],
      ["workspaceValue", "workspace"],
    ],
  },
  folder: {
    id: "folder",
    label: "This folder's settings",
    description: ".vscode/settings.json, which the repository may commit",
    overriddenBy: [],
  },
};

/**
 * The scope that overrides `target` for one key, as "folder" or "workspace",
 * or null. `inspection` is what `WorkspaceConfiguration.inspect(key)` returns,
 * or undefined when VS Code does not know the key.
 */
function overridingScope(inspection, target) {
  if (!inspection) return null;
  for (const [field, name] of TARGETS[target].overriddenBy) {
    if (inspection[field] !== undefined) return name;
  }
  return null;
}

/**
 * The quick pick entries for the settings that differ, in the starter's
 * order. A key that a more specific scope overrides is listed, not picked,
 * and says why. `inspect(key)` returns the key's inspection.
 */
function choices(drift, inspect, target) {
  return drift.map(({ key, want, got }) => {
    const overridden = overridingScope(inspect(key), target);
    return {
      key,
      want,
      label: key,
      description: `${shown(got)} to ${shown(want)}`,
      detail: overridden
        ? `A ${overridden} setting overrides this key, so a user value would not take effect here.`
        : undefined,
      picked: overridden === null,
      overridden,
    };
  });
}

/** The entries for the target quick pick, user settings first. */
function targetChoices(folderName) {
  return [TARGETS.user, TARGETS.folder].map((t) => ({
    id: t.id,
    label: t.label,
    description: t.id === "folder" ? `${folderName}: ${t.description}` : t.description,
  }));
}

/**
 * The message after applying. `applied` and `overridden` are lists of keys,
 * `failed` a list of `{ key, error }`. Resolves `{ severity, text }`, where
 * severity is "information", "warning" or "error".
 */
function outcome({ applied, overridden, failed }, target) {
  const where = TARGETS[target].label.toLowerCase();
  const parts = [];
  if (applied.length > 0) {
    parts.push(`Applied ${applied.length} starter ${applied.length === 1 ? "setting" : "settings"} to ${where}.`);
  } else {
    parts.push("Applied no setting.");
  }
  if (overridden.length > 0) {
    parts.push(
      `A workspace or folder setting still overrides ${overridden.join(", ")}: apply ${overridden.length === 1 ? "it" : "them"} to this folder's settings instead.`,
    );
  }
  if (failed.length > 0) {
    parts.push(`Could not write ${failed.map((f) => `${f.key} (${f.error})`).join(", ")}.`);
  }
  const severity = failed.length > 0 ? "error" : overridden.length > 0 ? "warning" : "information";
  return { severity, text: `M3L Dev Doctor: ${parts.join(" ")}` };
}

/** The settings drift of a folder's results, or an empty list. */
function driftOf(results) {
  const settings = results.find((r) => r.id === "settings");
  return settings?.status === "warn" && Array.isArray(settings.drift) ? settings.drift : [];
}

module.exports = { TARGETS, choices, driftOf, outcome, overridingScope, targetChoices };
