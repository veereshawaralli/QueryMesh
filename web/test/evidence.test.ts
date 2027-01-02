import test from "node:test";
import assert from "node:assert/strict";
import { selectEvidence, sentences, sources } from "../app/evidence.ts";
import type { Reply, Result } from "../app/client.ts";

const a = {
  id: "a",
  snippet:
    "Read the table one row at a time. Do not assume ordering. Truncated",
  placement: { index: "guides", matched: ["table"] },
} as Result;
const b = {
  id: "b",
  snippet: "Fetch an object from the bucket.",
  inferred: true,
  placement: { index: "aws", matched: [] },
} as Result;
const d = { id: "d", placement: { index: "docs", matched: ["csv"] } } as Result;
test("two verbatim extracts preserve the selected source and citation indices", () => {
  const reply = { results: [a, d, b] } as Reply;
  for (const item of [a, b]) {
    const docs = sources(reply, item);
    assert.equal(docs.length, 2);
    assert.equal(docs[0], item);
    const chunks = sentences(docs);
    assert.equal(chunks.length, 3);
    const selected = selectEvidence(chunks, [0.5, 0.4, 0.32]);
    assert.deepEqual(
      selected.map((p) => p.index),
      [0, 1],
    );
    for (const p of selected) assert.ok(docs[p.index].snippet.includes(p.text));
  }
});
test("abstain on weak or invalid evidence, exclude link-only docs and fallback sources", () => {
  const chunks = sentences([a, b]);
  for (const scores of [[0.1, 0.14, 0.9], [0.6], [0.6, 0.4, NaN]])
    assert.deepEqual(selectEvidence(chunks, scores), []);
  assert.equal(selectEvidence(chunks, [0.7, 0.1, 0.29]).length, 1);
  assert.deepEqual(
    sources(
      {
        results: [a, d, b],
        coverage: { fallback: ["aws"], unavailable: [] },
      } as unknown as Reply,
      a,
    ),
    [a],
  );
  assert.equal(
    selectEvidence([chunks[0], { ...chunks[0], index: 1 }], [0.7, 0.9]).length,
    1,
  );
});
