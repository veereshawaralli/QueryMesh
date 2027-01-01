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

test("intent separates guide examples from official reference requests", () => {
  const groups = { guides: reply(guide), docs: reply(doc) };
  const first = (s: string) => mergeResults(s, groups)[0];
  const ref = first("Python csv.DictReader docs");
  assert.equal(ref.id, doc.id);
  assert.match(ref.placement!.reasons.join(" "), /documentation/);
  const tutorial = first("Python csv.DictReader examples");
  assert.equal(tutorial.id, guide.id);
  assert.match(tutorial.placement!.reasons.join(" "), /example/);
});

test("identifier boundaries, order and repeated components survive normalization", () => {
  const hooks = {
    docs: reply(
      hit("layout", "useLayoutEffect", "React"),
      hit("effect", "useEffect", "React"),
    ),
  };
  for (const query of [
    "React use effect",
    "React use_effect",
    "react useEffect",
    "react useeffect",
  ]) {
    const best = mergeResults(query, hooks)[0];
    assert.equal(best.id, "effect");
    assert.ok(best.placement?.exact);
  }
  const copies = {
    docs: reply(
      hit("module", "copy", "Python"),
      hit("method", "copy.copy", "Python"),
    ),
  };
  assert.equal(mergeResults("copy.copy", copies)[0].id, "method");
  assert.equal(mergeResults("copy", copies)[0].id, "module");
});

test("a qualified SDK operation wins across services even at a lower source rank", () => {
  const groups = {
    aws: reply(hit("other", "GetObject", "mediastore-data", 1e6), aws),
  };
  const best = mergeResults("boto3 s3 get_object", groups)[0];
  assert.equal(best.id, aws.id);
  assert.equal(best.placement?.rank, 2);
  assert.match(best.placement!.reasons.join(" "), /AWS service/);
});

test("split SDK terms alone do not displace a language-specific match", () => {
  const groups = {
    aws: reply(hit("logs", "ParseJSON", "logs")),
    guides: reply(hit("json", "json.loads", "Python")),
  };
  assert.deepEqual(
    mergeResults("Python parse JSON string", groups).map((r) => r.id),
    ["json"],
  );
  assert.equal(mergeResults("AWS logs parse JSON", groups)[0].id, "logs");
});

test("only the guide with actual semantic evidence gets the model bonus", () => {
  const weak = hit("weak", "a", "other");
  const strong = {
    ...hit("strong", "b", "other"),
    fusion: { vector: { score: 0.7, rank: 1, points: 1 / 61 } },
  };
  const guides: Reply = {
    ...reply(weak, strong),
    mode: "hybrid",
    semantic_check: {
      threshold: 0.31,
      abstained: false,
      best_cosine: 0.7,
      exact_api: false,
    },
  };
  const hits = mergeResults("restart interrupted transfer", { guides });
  assert.deepEqual(
    hits.map((h) => h.id),
    ["strong"],
  );
  assert.match(hits[0].placement!.reasons.join(" "), /local model/);
});
