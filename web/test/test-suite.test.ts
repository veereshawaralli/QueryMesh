import test from "node:test";
import assert from "node:assert/strict";
import {
  runCases,
  testCases,
  sameOutput,
  type CaseResult,
  type TestCase,
} from "../app/test-suite.ts";
import type { RunState } from "../app/python-runner.ts";

const original = {
  code: "original",
  input: "abc",
  label: "One",
  expected: "abc",
};
const variant = { ...original, code: "variant", label: "Variant" };
const custom = { label: "Mine", input: "other", expected: "xyz" };
test("preserves guide inputs on edits, excludes source variants and uses custom inputs", () => {
  assert.deepEqual(testCases([original, variant], "original", "original", []), [
    original,
    variant,
  ]);
  assert.deepEqual(
    testCases([original, variant], "original", "edit", [custom]),
    [
      { ...original, code: "edit" },
      { ...custom, code: "edit" },
    ],
  );
  assert.equal(original.code, "original");
});
test("output comparison tolerates a single final newline without dropping meaningful spaces", () => {
  assert.ok(sameOutput("hello\r\nworld\n", "hello\nworld"));
  assert.ok(sameOutput("", ""));
  assert.ok(!sameOutput("abc \n", "abc"));
  assert.ok(!sameOutput("abc\n\n", "abc"));
  assert.ok(!sameOutput("abc", "ABC"));
});
test("each case uses its own input and execution continues after failures", async () => {
  const tests: TestCase[] = [
    original,
    variant,
    { ...original, input: "oops" },
    { ...original, expected: undefined },
  ];
  const seen: string[] = [];
  const snapshots: CaseResult[][] = [];
  runCases(
    tests,
    (r) => snapshots.push(r),
    (code, input, update) => {
      seen.push(code + "/" + input);
      update({ state: "loading", output: "" });
      queueMicrotask(() =>
        update(
          input === "oops"
            ? { state: "error", output: "ValueError" }
            : { state: "done", output: code === "variant" ? "x" : input },
        ),
      );
      return () => {};
    },
  );
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(seen, [
    "original/abc",
    "variant/abc",
    "original/oops",
    "original/abc",
  ]);
  assert.deepEqual(
    snapshots[0].map((r) => r.state),
    ["loading", "queued", "queued", "queued"],
  );
  assert.deepEqual(
    snapshots.at(-1)?.map((r) => r.state),
    ["passed", "failed", "error", "finished"],
  );
});
test("stopping discards delayed callbacks and never launches another case", async () => {
  let calls = 0,
    cancelled = false;
  let finish: (r: RunState) => void = () => {};
  const states: CaseResult[][] = [];
  const stop = runCases(
    [original, variant],
    (r) => states.push(r),
    (_, __, update) => {
      calls++;
      finish = update;
      update({ state: "running", output: "" });
      return () => {
        cancelled = true;
      };
    },
  );
  stop();
  finish({ state: "done", output: "abc" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(cancelled);
  assert.equal(states.length, 1);
  assert.equal(calls, 1);
});
