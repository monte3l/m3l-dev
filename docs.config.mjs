// SPDX-FileCopyrightText: 2026 Enrico Lionello (enri3l), Giulia Montevecchi (giulmonte), monte3l
// SPDX-License-Identifier: MIT

// Docs kit config. The kit is design/source/docs-kit/ (vendored from m3l-design);
// its README documents every key. Every tracked *.md file must be a page or be
// excluded with a reason, or `node design/source/docs-kit/build.mjs --check` fails.

import { existsSync } from "node:fs";

// release-please writes CHANGELOG.md in the release pull request, so the file is
// missing on main until the first release merges. The check also fails on an
// exclude that matches no file, so this entry applies only once the file exists.
const changelogExclude = existsSync(new URL("./CHANGELOG.md", import.meta.url))
  ? [{ glob: "CHANGELOG.md", reason: "release notes live on the GitHub releases page" }]
  : [];

export default {
  title: "m3l-dev",
  repo: "https://github.com/monte3l/m3l-dev",
  siteUrl: "https://dev.monte3l.com",
  designDir: "design",
  // manifest: "package.json", // or ".claude-plugin/plugin.json": its homepage must equal siteUrl
  navGroups: ["Start", "Project", "Security"],
  pages: [
    { src: "README.md", out: "index.html", group: "Start", label: "Overview" },
    { src: "editor/README.md", out: "editor.html", group: "Start", label: "Editor setup" },
    { src: "extension/README.md", out: "doctor.html", group: "Start", label: "Doctor" },
    { src: "GOVERNANCE.md", out: "GOVERNANCE.html", group: "Project", label: "Governance" },
    { src: "SECURITY.md", out: "SECURITY.html", group: "Security", label: "Security policy" },
    { src: "docs/assurance-case.md", out: "assurance-case.html", group: "Security", label: "Assurance case" },
  ],
  exclude: [
    ...changelogExclude,
    { glob: "design/README.md", reason: "the marker of the m3l-design copy, not reader-facing" },
    { glob: "editor/extension-pack/README.md", reason: "the extension pack's Marketplace page; editor/README.md covers the pack on the site" },
    { glob: "extension/BRAND-LICENSE.md", reason: "a copy of design/source/brand/LICENSE.md that ships with the extension's icon" },
    { glob: "editor/extension-pack/BRAND-LICENSE.md", reason: "a copy of design/source/brand/LICENSE.md that ships with the pack's icon" },
    { glob: ".claude/**", reason: "instructions for coding agents, not reader-facing" },
    { glob: "ROADMAP.md", reason: "the maintainers' plan, tracked in the repository, not a page of the site" },
    { glob: "docs/decisions/**", reason: "decision records for maintainers, not reader-facing" },
    { glob: "docs/design.md", reason: "the project brief for maintainers and the groundwork bootstrap, not a page yet" },
    { glob: "knowledge/**", reason: "the maintainers' knowledge base: pages go in \"pages\" once the wiki is wired into the docs kit" },
    { glob: "docs/research/**", reason: "refresh trackers for the Claude Code harness guidance, for maintainers and coding agents" },
    { glob: ".groundwork/**", reason: "the groundwork adoption and customization reports, a record for maintainers" },
  ],
  // For agents (off by default): a .md copy of every page, llms.txt (llmstxt.org) and a sitemap.
  // A page may carry a one-line `summary`, which llms.txt prints after its link.
  // llms: { description: "One line on what the project is.", optionalGroups: ["Security"], full: true },
  // sitemap: true,
  // generators: ["scripts/site/example.mjs"], // pages that cannot come from Markdown
  // Docs-versus-code checks, see design/source/docs-kit/lib/parity.mjs (tracker: M3L-229).
  parity: ["bin/doc-parity.mjs"],
};
