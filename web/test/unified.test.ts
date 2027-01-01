import test from "node:test";
import assert from "node:assert/strict";
import { link, type Reply, type Result } from "../app/client.ts";
import { savedScope } from "../app/routing.ts";
import { unified, mergeResults } from "../app/unified.ts";

function hit(id: string, api: string, topic: string, score = 1): Result {
  return {
    id,
    api,
    topic,
    title: topic + " · " + api,
    source: "",
    code: "",
    score,
    terms: {},
    snippet: api,
  };
}
function reply(...results: Result[]): Reply {
  return {
    results,
    mode: "keyword",
    requested_mode: "keyword",
    query: "",
    tokens: [],
    elapsed_ms: 1,
    responded: [0],
    missing: [],
    complete: true,
    version: "v1",
    semantic_check: null,
  };
}
const guide = {
  ...hit("csv", "csv.DictReader", "Python", 0.015),
  title: "Read CSV columns by header name",
};
const doc = hit(
  "https://docs.python.org/3/library/csv.html#csv.DictReader",
  "csv.DictReader",
  "Python",
);
const aws = hit("s3/operation/GetObject", "GetObject", "s3", 7000);
const q = "Python S3 GetObject csv.DictReader";

test("All uses rank and query evidence, not incompatible raw score scales", () => {
  const groups = { docs: reply(doc), guides: reply(guide), aws: reply(aws) };
  const hits = mergeResults(q, groups);
  assert.deepEqual(hits.map((h) => h.placement?.index).sort(), [
    "aws",
    "docs",
    "guides",
  ]);
  assert.equal(hits[0].id, aws.id);
  assert.equal(hits[0].placement?.rank, 1);
  assert.equal(mergeResults("csv.DictReader", groups)[0].id, "csv");
  assert.equal(mergeResults("Python csv.DictReader", groups)[0].id, doc.id);
  assert.equal(mergeResults("s3 GetObject", groups)[0].id, aws.id);
  assert.equal(mergeResults("unrelated", groups).length, 0);
  assert.equal(
    mergeResults("Python logging", { aws: reply(hit("x", "Logging", "eks")) })
      .length,
    0,
  );
  assert.equal(
    mergeResults("GraphQL subscriptions", {
      guides: reply(hit("graphql", "GraphQL pageInfo", "APIs")),
    }).length,
    0,
  );
  assert.equal(guide.placement, undefined);
});
test("duplicate IDs collapse but SDK entries sharing one source file survive", () => {
  const second = { ...aws, id: "s3/type/GetObject", score: 2 };
  assert.deepEqual(
    mergeResults("S3 GetObject", { aws: reply(aws, aws, second) }).map(
      (r) => r.id,
    ),
    [aws.id, second.id],
  );
  assert.equal(
    mergeResults(
      q,
      { guides: reply(guide), docs: reply(doc), aws: reply(aws) },
      2,
    ).length,
    2,
  );
  const params = new URL(
    link(q, "hybrid", "all", doc.id),
    "https://querymesh.tech",
  ).searchParams;
  assert.equal(savedScope(params), "all");
  assert.equal(params.get("result"), doc.id);
});
test("sources start in parallel and aggregate missing shards and outages", async () => {
  const calls: string[] = [];
  const pending = unified(q, "keyword", async (index) => {
    calls.push(index);
    if (index === "docs") throw Error("down");
    return index === "aws"
      ? { ...reply(aws), complete: false, responded: [0, 2], missing: [1] }
      : reply(guide);
  });
  assert.deepEqual(calls, ["guides", "aws", "docs"]);
  const result = await pending;
  assert.equal(result.complete, false);
  assert.deepEqual(result.missing, [1]);
  assert.deepEqual(result.coverage?.unavailable, ["docs"]);
  assert.equal(result.results.length, 2);
  await assert.rejects(
    unified(q, "keyword", async () => {
      throw Error("down");
    }),
    /No collection/,
  );
});
test("slow sources time out, cold local models fall back to keyword, and cancellation propagates", async () => {
  const wait = (signal: AbortSignal) =>
    new Promise<Reply>((_, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      }),
    );
  const result = await unified(
    q,
    "hybrid",
    async (index, mode, signal) => {
      if (index === "guides" && mode === "keyword") return reply(guide);
      if (index === "aws") return { ...reply(aws), mode: "hybrid" };
      return wait(signal);
    },
    undefined,
    10,
  );
  assert.deepEqual(result.coverage, {
    unavailable: ["docs"],
    fallback: ["guides"],
  });
  assert.equal(result.results.length, 2);
  const ctrl = new AbortController();
  const search = unified(
    q,
    "keyword",
    (_, __, signal) => wait(signal),
    ctrl.signal,
  );
  ctrl.abort();
  await assert.rejects(search, { name: "AbortError" });
});
