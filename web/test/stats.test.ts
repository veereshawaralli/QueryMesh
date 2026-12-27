import test from "node:test";
import assert from "node:assert/strict";
import { stats } from "../app/stats.ts";
test("stats use nearest ranks and exclude errors", () => {
  const rows = Array.from({ length: 21 }, (_, i) => ({
    ms: i + 1,
    failed: i === 20,
    partial: i === 0,
    kind: "AWS",
  }));
  assert.deepEqual(stats(rows.reverse()), {
    p50: 10,
    p95: 19,
    errors: 1,
    partial: 1,
  });
  assert.equal(stats([]).p50, null);
});
