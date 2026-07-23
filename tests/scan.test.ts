import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { classifyLicense, isDenied, splitExpression } from "../src/licenses.ts";
import { readManifest, scanDir } from "../src/scan.ts";
import { UsageError, formatText, parseArgs, summarize } from "../src/cli.ts";

function makeTree(): string {
  const root = mkdtempSync(join(tmpdir(), "licscan-"));
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "demo", license: "MIT" }));
  mkdirSync(join(root, "packages", "legacy"), { recursive: true });
  writeFileSync(
    join(root, "packages", "legacy", "composer.json"),
    JSON.stringify({ name: "old", license: "GPL-3.0" }),
  );
  mkdirSync(join(root, "service"), { recursive: true });
  writeFileSync(join(root, "service", "Cargo.toml"), '[package]\nname = "inner"\nlicense = "Apache-2.0"\n');
  mkdirSync(join(root, "node_modules", "dep"), { recursive: true });
  writeFileSync(join(root, "node_modules", "dep", "package.json"), JSON.stringify({ license: "AGPL-3.0" }));
  return root;
}

test("classifies known licenses", () => {
  assert.equal(classifyLicense("MIT"), "permissive");
  assert.equal(classifyLicense("GPL-3.0-only"), "copyleft");
  assert.equal(classifyLicense(null), "unknown");
  assert.equal(classifyLicense("SEE LICENSE IN LICENSE.txt"), "unknown");
});

test("splits compound expressions", () => {
  assert.deepEqual(splitExpression("MIT OR Apache-2.0"), ["MIT", "APACHE-2.0"]);
  assert.deepEqual(splitExpression("(MIT OR GPL-3.0)"), ["MIT", "GPL-3.0"]);
});

test("deny matching ignores case", () => {
  assert.equal(isDenied("GPL-3.0", ["gpl-3.0"]), true);
  assert.equal(isDenied("MIT", ["GPL-3.0"]), false);
  assert.equal(isDenied(null, ["GPL-3.0"]), false);
});

test("reads a json license object", () => {
  const fields = readManifest("package.json", JSON.stringify({ name: "x", license: { type: "ISC" } }));
  assert.equal(fields.name, "x");
  assert.equal(fields.license, "ISC");
});

test("reads a toml license line", () => {
  const fields = readManifest("pyproject.toml", '[project]\nname = "y"\nlicense = "BSD-3-Clause"\n');
  assert.equal(fields.name, "y");
  assert.equal(fields.license, "BSD-3-Clause");
});

test("scan skips node_modules and flags denied ids", () => {
  const root = makeTree();
  try {
    const findings = scanDir(root, { deny: ["GPL-3.0"], maxDepth: 4 });
    assert.equal(findings.length, 3);
    assert.equal(findings.filter((finding) => finding.denied).length, 1);
    assert.equal(findings.filter((finding) => finding.kind === "copyleft").length, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("max depth cuts the walk short", () => {
  const root = makeTree();
  try {
    const findings = scanDir(root, { deny: [], maxDepth: 0 });
    assert.equal(findings.length, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("parses deny flags and repeats", () => {
  const options = parseArgs(["--deny", "GPL-3.0,AGPL-3.0", "--deny", "LGPL-3.0", "."]);
  assert.deepEqual(options.deny, ["GPL-3.0", "AGPL-3.0", "LGPL-3.0"]);
  assert.equal(options.maxDepth, 4);
});

test("rejects unknown flags", () => {
  assert.throws(() => parseArgs(["--nope"]), UsageError);
});

test("text output ends with a summary line", () => {
  const root = makeTree();
  try {
    const findings = scanDir(root, { deny: ["GPL-3.0"], maxDepth: 4 });
    const text = formatText(findings);
    assert.match(text, /DENY/);
    assert.match(text, /3 manifests, 1 denied, 0 unknown/);
    assert.equal(summarize(findings).total, 3);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
