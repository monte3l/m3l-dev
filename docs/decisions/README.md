# Decisions

Decisions that shaped this project, one file each, in the order they were made.
A record says what was decided, what was considered and why, so the question
does not return without new facts. The format is the minimal MADR
([adr.github.io/madr](https://adr.github.io/madr/)): copy `0000-template.md`,
number it and fill it in.

A record is not edited once it is accepted. A later decision that replaces it
says so, and the old one is marked superseded with a link forward.

| Record | Status | Decision |
| ------ | ------ | -------- |
| [0001](0001-mise-is-the-only-tool-pin.md) | accepted | `mise.toml` and `mise.lock` are the only tool pin, and `.node-version` is deleted |
| [0002](0002-doctor-checks-live-in-one-module.md) | proposed | The Doctor checks live in one dependency-free module that the extension and the CLI both load |
| [0003](0003-dev-container-per-repository.md) | proposed | The optional dev container is per repository, adds only the mise feature and locks it, so `mise.lock` stays the only tool pin |
| [0004](0004-doctor-applies-settings-on-request.md) | proposed | The Doctor extension writes starter settings only when a person picks them and a target; the checks and the CLI stay read-only |
