---
paths:
  - "mise.toml"
  - "mise.lock"
  - ".devcontainer/**"
  - "bin/check-toolchain-pin.mjs"
---

# Toolchain pins and the dev container

> Loads when you read or edit `mise.toml`, `mise.lock`, `.devcontainer/` or the pin check.

- `mise.toml` is the only pin (decision 0001). It holds exact versions, `mise.lock` holds
  their checksums, and nothing else pins a Node or pnpm version: no `.node-version`,
  `.nvmrc` or `.tool-versions`, and no `node-version:` in a workflow.
  `node bin/check-toolchain-pin.mjs` fails on any of those.
- After changing `mise.toml`, refresh the lock with
  `mise lock --platform linux-x64,linux-arm64,macos-x64,macos-arm64` and commit both files.
- The dev container is one per repository (decision 0003, proposed). It adds only the mise
  feature, so a container gets the same tools from `mise.lock` as any other machine.
  `.devcontainer/devcontainer-lock.json` records the feature's digest, and Dependabot updates
  both files.
- Write container instructions for Podman, not Docker Desktop. monte3l uses Podman, and on
  an Intel Mac it runs inside a Lima VM; VS Code Dev Containers reaches it through the
  `dev.containers.dockerPath` setting.
