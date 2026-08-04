# licscan

Walks a tree, reads every package manifest it finds, and pulls out the license
field. Anything on your deny list gets flagged, exit code 1.

## Quick start

```sh
node --experimental-strip-types src/cli.ts . --deny GPL-3.0 --deny AGPL-3.0
```

```text
DENY  GPL-3.0     ./packages/legacy/composer.json
ok    MIT         ./package.json
ok    Apache-2.0  ./service/Cargo.toml

3 manifests, 1 denied, 0 unknown
```

Three manifests, one denied. Nothing is uploaded anywhere, it is a plain walk
over the local tree.

## Flags

| flag | default | effect |
| --- | --- | --- |
| `--deny <id>` | empty | license id that fails the run; repeat the flag or comma-separate |
| `--json` | off | dump findings and a summary as JSON |
| `--max-depth <n>` | `4` | directory depth limit |
| `-h`, `--help` | | usage text |

`--deny` compares normalized ids, so `GPL-3.0` and `GPL-3.0-only` are different
keys on purpose: the second one is what modern manifests tend to use.

## Manifests

- `package.json`, `composer.json`, `bower.json` read `license`, `license.type`, or `licenses[].type`
- `Cargo.toml`, `pyproject.toml` read the first `license = "..."` line
- `node_modules`, `dist`, `build`, `target`, `vendor` and dot dirs are skipped

## Exit codes

| code | meaning |
| --- | --- |
| `0` | nothing denied |
| `1` | at least one denied license |
| `2` | bad flags |

## JSON output

```sh
node --experimental-strip-types src/cli.ts . --deny GPL-3.0 --json
```

```json
{"findings":[{"path":"./package.json","package":"demo","license":"MIT","kind":"permissive","denied":false}],"summary":{"total":1,"denied":0,"unknown":0}}
```

## Tests

```sh
node --test --experimental-strip-types tests/
```

## Limits

Only fields named `license` are read. SPDX headers in source files are out of
scope, and a manifest with no license field is reported as `unknown` rather
than guessed.
