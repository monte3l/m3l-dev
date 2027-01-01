# Governance

**In short:** this repository follows the [`monte3l` organization's governance document](https://github.com/monte3l/.github/blob/main/GOVERNANCE.md). It adds nothing that loosens it. This page says only what is particular to `m3l-dev`.

## What applies here

Everything in the organization document: who decides what, how an emergency change is made and recorded, who may get access, how access continues if an owner is unavailable, and where to take a concern. The two owners are [Enrico Lionello](https://github.com/enri3l) and [Giulia Montevecchi](https://github.com/giulmonte). Both hold admin here, and both are code owners for every path.

## What is particular to this repository

| Topic | Here |
| ----- | ---- |
| **Maintainer** | [Enrico Lionello](https://github.com/enri3l) (`enri3l`) triages issues and makes decisions that concern only this repository |
| **Merging** | The `main` ruleset requires one approval from someone with write access who is not the author, and its bypass list is empty. A patch or minor Dependabot update is approved by the organization's Dependabot App instead, except one to a [sensitive tool or folder](https://github.com/monte3l/.github/blob/main/blueprint/README.md#dependabot-auto-merge), which waits for a person |
| **Emergency changes** | Only in the cases the [organization document](https://github.com/monte3l/.github/blob/main/GOVERNANCE.md#emergency-changes) lists, and recorded as it says |
| **Releases** | As the organization document says. A code owner other than the author approves the release pull request |
| **Decision records** | Kept in the owners' private Confluence space, not in this repository. The owners edit them there directly, without a pull request, and the page history records each change. A pull request that a decision shapes says so in its description |

## Where to take a concern

| Concern | Go to |
| ------- | ----- |
| A suspected vulnerability | [`SECURITY.md`](SECURITY.md), through private vulnerability reporting. Never a public issue |
| Behaviour that breaks the Code of Conduct | The [Code of Conduct](https://github.com/monte3l/.github/blob/main/CODE_OF_CONDUCT.md#enforcement) |
| A bug, a gap or a request | An issue or a Discussion, as in the [contributing guide](https://github.com/monte3l/.github/blob/main/CONTRIBUTING.md) |

## Changes to this page

A change goes through a pull request like any other, and the other owner approves it.
