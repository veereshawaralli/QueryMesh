import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import snapshot from "../app/snapshot.json" with { type: "json" };
import { get, type Reply } from "../app/client.ts";

test("All source guides are indexed, retrievable by title and readable by ID", async () => {
  const entries = [
    "../guides.jsonl",
    "../../local/data/articles.jsonl",
  ].flatMap((path) =>
    readFileSync(new URL(path, import.meta.url), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line)),
  );
  assert.equal(snapshot.docs.length, entries.length);
  for (const entry of entries) {
    const params = new URLSearchParams({
      q: entry.title,
      scope: "guides",
      mode: "keyword",
    });
    const result = await get<Reply>("/search?" + params);
    assert.equal(result.results[0]?.id, entry.id, entry.title);
    const source = await get<{ body: string; code: string }>(
      "/source?id=" + encodeURIComponent(entry.id),
    );
    assert.equal(source.body, entry.body);
    assert.equal(source.code, entry.code);
  }
});
test("Stale or unavailable models retain useful local keyword results", async () => {
  const result = await get<Reply>(
    "/search?scope=auto&mode=hybrid&q=JavaScript+debounce",
  );
  assert.equal(result.mode, "keyword");
  assert.equal(result.requested_mode, "hybrid");
  assert.equal(result.results[0]?.id, "js-debounce");
});

test("Distinguish GraphQL cursors from SQL keyset pagination", async () => {
  for (const [q, id] of [
    ["GraphQL cursor pagination", "sys-graphql"],
    ["How do I paginate a GraphQL query using cursors?", "sys-graphql"],
    ["SQL cursor pagination", "sql-keyset"],
  ]) {
    const params = new URLSearchParams({ q, scope: "auto", mode: "keyword" });
    const result = await get<Reply>("/search?" + params);
    assert.equal(result.results[0]?.id, id, q);
  }
});
