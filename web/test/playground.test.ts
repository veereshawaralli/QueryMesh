import test from "node:test";
import assert from "node:assert/strict";
import { pythonExample } from "../app/python-examples.ts";
import snapshot from "../app/snapshot.json" with { type: "json" };
test("only supported Python guides get a runnable example", () => {
  let count = 0;
  for (const { id, topic, code } of snapshot.docs) {
    const runnable =
      topic.includes("Python") && !["socket", "thread", "venv"].includes(id);
    const sample = pythonExample(id, code);
    assert.equal(!!sample, runnable, id);
    if (sample) count++;
  }
  assert.equal(count, 42);
  assert.equal(pythonExample("constructor", "print(0)"), undefined);
});
