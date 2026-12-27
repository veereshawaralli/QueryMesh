import test from "node:test";
import assert from "node:assert/strict";
import { generate, questionPrompt } from "../app/conversation.ts";
test("context is bounded and includes the latest follow-up", () => {
  const q = questionPrompt(
    "API contract",
    "Why?",
    Array.from({ length: 6 }, (_, i) => ({
      question: "turn " + i,
      answer: "x",
    })),
  );
  assert.match(q, /API contract/);
  assert.match(q, /turn 5/);
  assert.doesNotMatch(q, /turn 1/);
});
test("generator session is disposed even when cancelled", async () => {
  const ctrl = new AbortController();
  let closed = false;
  const model = {
    availability: async () => "available",
    create: async () => ({
      prompt: async () => {
        ctrl.abort();
        return "late";
      },
      destroy: () => (closed = true),
    }),
  };
  await assert.rejects(generate(model, "question", ctrl.signal));
  assert.equal(closed, true);
});
test("discard models which just echo the prompt", async () => {
  const model = {
    availability: async () => "available",
    create: async () => ({
      prompt: async (s: string) => "Echo " + s,
      destroy: () => {},
    }),
  };
  await assert.rejects(
    generate(model, "test prompt", new AbortController().signal),
  );
});
