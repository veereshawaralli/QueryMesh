import test from "node:test";
import assert from "node:assert/strict";
import { suggest } from "../app/suggest.ts";
const names = [
  "git reset --soft",
  "git stash",
  "git log",
  "s3 GetObject",
  "asyncio.wait_for()",
];
test("prioritize completions", () =>
  assert.deepEqual(suggest("git", names), names.slice(0, 3)));
test("correct common mistakes", () => {
  for (const q of ["git stahs", "git stsh", "git stassh", "git stesh"])
    assert.equal(suggest(q, names)[0], "git stash");
  assert.equal(suggest("GetObejct", names)[0], "s3 GetObject");
  assert.equal(suggest("asyncio.wait_fo", names)[0], "asyncio.wait_for()");
});
test("no irrelevant matches", () =>
  assert.deepEqual(suggest("xyz", names), []));
