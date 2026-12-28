import assert from "node:assert/strict";
import test from "node:test";
import {
  add,
  drop,
  clearHistory,
  decode,
  empty,
  plan,
  syncShelf,
} from "../app/drive.ts";
const entry = (q: string) => ({ q, href: "/?q=" + q });
const a = add(empty(), entry("one"), "saved", 10);
const row = { id: "file1", data: a.items[0] };

test("an offline device keeps its new entry without reviving a remote deletion", () => {
  const previous = { ...a, pending: [] };
  const edited = add(previous, entry("two"), "saved", 20);
  const result = plan(edited, [], "saved");
  assert.deepEqual(
    result.create.map((x) => x.q),
    ["two"],
  );
  assert.deepEqual(result.items, result.create);
  assert.deepEqual(plan(drop(previous, row.data.href), [row], "saved").remove, [
    "file1",
  ]);
});
test("a retried write and duplicate Drive files converge to one entry", () => {
  const result = plan(a, [row, { ...row, id: "file2" }], "saved");
  assert.deepEqual(result.create, []);
  assert.deepEqual(result.items, a.items);
  assert.deepEqual(result.remove, ["file2"]);
});
test("clearing history preserves newer entries and caps distinct searches", () => {
  const s = clearHistory();
  const newer = add(s, entry("two"), "history", s.clearBefore + 1);
  assert.deepEqual(plan(newer, [row], "history").items, newer.items);
  const remote = Array.from({ length: 110 }, (_, i) => ({
    id: String(i),
    data: add(empty(), entry(String(i)), "history", i + 1).items[0],
  }));
  assert.equal(plan(empty(), remote, "history").items.length, 25);
  assert.equal(plan(empty(), remote, "saved").items.length, 100);
  assert.equal(plan(empty(), remote, "history").items[0].q, "109");
});
test("unsafe local links and partial remote listings do not trigger writes", async () => {
  assert.throws(() =>
    decode(
      JSON.stringify({
        ...a,
        items: [{ ...row.data, href: "https://other.example/" }],
      }),
    ),
  );
  const original = globalThis.fetch;
  const calls: string[] = [];
  try {
    globalThis.fetch = async (url, options) => {
      calls.push(options?.method || "");
      const next = new URL(String(url)).searchParams.get("pageToken");
      return Response.json(
        next
          ? { incompleteSearch: true, files: [] }
          : { nextPageToken: "next", files: [] },
      );
    };
    await assert.rejects(
      syncShelf("fake", "saved", a, new AbortController().signal),
      /Incomplete/,
    );
    assert.deepEqual(calls, ["GET", "GET"]);
  } finally {
    globalThis.fetch = original;
  }
});
