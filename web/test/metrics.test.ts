import { metrics } from "./metrics.ts";
import test from "node:test";
import assert from "node:assert/strict";

test("graded ranking discounts late gains and ignores repeats and results beyond eight", () => {
  const labels = { a: 3, b: 1 };
  assert.deepEqual(metrics(["a", "b"], labels), { ndcg: 1, rr: 1, recall: 1 });
  const p = metrics(["x", "b", "b", ...Array(5).fill("x"), "a"], labels);
  assert.equal(p.rr, 0.5);
  assert.equal(p.recall, 0.5);
  assert.equal(p.ndcg, 1 / Math.log2(3) / (7 + 1 / Math.log2(3)));
  assert.deepEqual(metrics([], labels), { ndcg: 0, rr: 0, recall: 0 });
  assert.deepEqual(metrics([], {}), { falseMatch: 0 });
  assert.deepEqual(metrics(["x"], {}), { falseMatch: 1 });
});
