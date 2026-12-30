import test from "node:test";
import assert from "node:assert/strict";
import { pythonExample } from "../app/python-examples.ts";
import { guideTests, reviews } from "../app/guide-review.ts";
import snapshot from "../app/snapshot.json" with { type: "json" };

test("Every runnable guide has a cost note, advice and an additional case", () => {
  let n = 0;
  for (const { id, code } of snapshot.docs) {
    const sample = pythonExample(id, code);
    if (!sample) continue;
    assert.ok(reviews[id]?.every(Boolean), id);
    const tests = guideTests(id, sample.code);
    assert.ok(tests.length, id);
    for (const c of tests) {
      n++;
      assert.ok(c.input !== sample.input || c.code !== sample.code, id);
      assert.ok(c.expected, id);
    }
  }
  assert.equal(n, 55);
});
