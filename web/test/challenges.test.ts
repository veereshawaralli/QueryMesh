import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  challenges,
  practiceTests,
  parseScores,
  clock,
} from "../app/challenges.ts";

test("all practice cases agree with independent Python solutions", () => {
  const answers: Record<string, string> = {
    unique: "len(set(nums))",
    profit: "max([0]+[b-a for i,a in enumerate(prices) for b in prices[i+1:]])",
    window:
      "max(len(t) for i in range(len(text)+1) for j in range(i,len(text)+1) if len(set(t:=text[i:j]))==len(t))",
    target:
      "sum(sum(nums[i:j])==target for i in range(len(nums)) for j in range(i+1,len(nums)+1))",
    water:
      "sum(min(max(heights[:i+1]),max(heights[i:]))-x for i,x in enumerate(heights))",
    cover:
      "min((j-i for i in range(len(text)+1) for j in range(i,len(text)+1) if all(text[i:j].count(k)>=need.count(k) for k in need)),default=0)",
  };
  assert.deepEqual(
    challenges.map((c) => c.id),
    Object.keys(answers),
  );
  for (const c of challenges) {
    const cases = practiceTests(
      c,
      "def solve(" + c.params + "):\n    return " + answers[c.id],
    );
    assert.equal(cases.length, 5);
    const actual = execFileSync(
      "python",
      ["-c", cases.map((t) => t.code).join("\n")],
      { encoding: "utf8" },
    )
      .trim()
      .split(/\r?\n/);
    assert.deepEqual(
      actual,
      cases.map((t) => t.expected),
      c.id,
    );
  }
});
test("ignore invalid progress and format long times", () => {
  assert.deepEqual(parseScores("broken"), {});
  assert.deepEqual(
    parseScores('{"other":0,"profit":-100,"water":"10","unique":3100}'),
    { unique: 3100 },
  );
  assert.equal(clock(1000), "00:01");
  assert.equal(clock(3601000), "60:01");
});
