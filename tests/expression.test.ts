import test from "node:test";
import assert from "node:assert/strict";
import { classifyLicense, isDenied, splitExpression } from "../src/licenses.ts";

test("splits compound spdx expressions", () => {
  assert.deepEqual(splitExpression("(MIT OR GPL-3.0)"), ["MIT", "GPL-3.0"]);
});

test("a mixed expression counts as copyleft", () => {
  assert.equal(classifyLicense("MIT OR GPL-3.0"), "copyleft");
  assert.equal(classifyLicense("MIT OR Apache-2.0"), "permissive");
});

test("deny hits one branch of an expression", () => {
  assert.equal(isDenied("MIT OR GPL-3.0", ["gpl-3.0"]), true);
  assert.equal(isDenied("MIT OR Apache-2.0", ["GPL-3.0"]), false);
});

test("free text stays unknown", () => {
  assert.equal(classifyLicense("SEE LICENSE IN LICENSE.txt"), "unknown");
});
