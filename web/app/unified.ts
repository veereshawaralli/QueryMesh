import { collection, missingTopic } from "./routing.ts";
import type { Mode, Reply, Result } from "./client.ts";

export const indexes = ["guides", "aws", "docs"] as const;
export type IndexName = (typeof indexes)[number];
export type Placement = {
  index: IndexName;
  rank: number;
  matched: string[];
  exact: boolean;
  preferred: boolean;
};
export type Coverage = {
  unavailable: IndexName[];
  fallback: IndexName[];
};

const words = (s: string) => [
  ...new Set(
    s
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) || [],
  ),
];
const noise = new Set(
  "a an and are as at be by can do does for from how i in is it my of on or the this to using what when where which with you your use was after docs documentation api".split(
    " ",
  ),
);
const context = new Set([
  "python",
  "aws",
  "java",
  "react",
  "docker",
  "kubernetes",
  "javascript",
]);
const canonical = (s: string) => words(s).join(" ");

// Each ranker has a different unit (BM25, local rank fusion, vector similarity).
// Use positions, not raw scores. Only reward evidence from the actual result.
export function mergeResults(
  query: string,
  responses: Partial<Record<IndexName, Reply>>,
  limit = 8,
) {
  const preferred = collection("auto", query);
  const tokens = words(query).filter((t) => !noise.has(t));
  const specific = tokens.filter((t) => !context.has(t));
  const keys = specific.length ? specific : tokens;
  const phrase = canonical(query);
  const candidates: {
    hit: Result & { placement: Placement };
    weight: number;
  }[] = [];
  for (const index of indexes) {
    const reply = responses[index];
    if (!reply || (index === "guides" && missingTopic(query))) continue;
    reply.results.forEach((item, i) => {
      const rank = i + 1;
      const api = canonical(item.api || "");
      const title = canonical(item.title);
      const exact = !!phrase && (api === phrase || title === phrase);
      const named = !!api && (" " + phrase + " ").includes(" " + api + " ");
      const names = new Set(words(item.title + " " + item.api));
      const matched = keys.filter((t) => names.has(t));
      const topical = words(item.topic).some(
        (t) => tokens.includes(t) && context.has(t),
      );
      const body = new Set(words(item.snippet));
      const overlap = keys.filter((t) => body.has(t)).length;
      const inferred = index === "aws" && !!item.inferred;
      const semantic =
        index === "guides" &&
        reply.mode === "hybrid" &&
        i === 0 &&
        (reply.semantic_check?.best_cosine ?? 0) >= 0.31;
      // Drop incidental mentions and context-only hits (e.g. "Python" in
      // an unrelated SDK description). Keep strong paraphrases and AWS intent.
      if (
        !exact &&
        !inferred &&
        !semantic &&
        !matched.length &&
        !(index === "guides" && overlap && (preferred === index || topical)) &&
        !(index === "aws" && preferred === index && overlap >= 2)
      )
        return;
      if (
        index !== preferred &&
        !exact &&
        !named &&
        !topical &&
        !inferred &&
        !semantic &&
        keys.length > 1 &&
        matched.length < 2 &&
        overlap < 2
      )
        return;
      // A generic SDK field such as "Logging" is not evidence for an
      // explicitly Python question. Still allow qualified AWS requests.
      if (
        index === "aws" &&
        preferred !== "aws" &&
        specific.length &&
        tokens.length !== specific.length &&
        !exact &&
        matched.length < 2 &&
        !inferred &&
        !tokens.includes("aws")
      )
        return;
      const coverage = matched.length / Math.max(1, keys.length);
      const weight =
        (exact ? 10 : 0) +
        (inferred ? 5 : 0) +
        (named ? 2 : 0) +
        3 * coverage +
        4 / (rank + 1) +
        (index === preferred ? 1 : 0) +
        (topical ? 0.6 : 0) +
        (semantic ? 1 : 0) +
        Math.min(1, overlap * 0.35);
      candidates.push({
        hit: {
          ...item,
          placement: {
            index,
            rank,
            matched,
            exact,
            preferred: index === preferred,
          },
        },
        weight,
      });
    });
  }
  // A small diminishing bonus lets a close match from another index surface,
  // without a quota that would force irrelevant sources into the list.
  const seen = new Set<string>();
  const counts = { guides: 0, aws: 0, docs: 0 };
  const ranked: Result[] = [];
  const score = (x: (typeof candidates)[number]) =>
    x.weight + 1.5 / (1 + counts[x.hit.placement.index]);
  while (candidates.length && ranked.length < limit) {
    candidates.sort(
      (a, b) =>
        score(b) - score(a) ||
        a.hit.placement.rank - b.hit.placement.rank ||
        a.hit.id.localeCompare(b.hit.id),
    );
    const { hit } = candidates.shift()!;
    if (seen.has(hit.id)) continue;
    seen.add(hit.id);
    counts[hit.placement.index]++;
    ranked.push(hit);
  }
  return ranked;
}

type Lookup = (
  index: IndexName,
  mode: Mode,
  signal: AbortSignal,
) => Promise<Reply>;

export async function unified(
  query: string,
  mode: Mode,
  lookup: Lookup,
  signal?: AbortSignal,
  timeout = 8000,
): Promise<Reply> {
  signal?.throwIfAborted();
  const start = performance.now();
  const replies: Partial<Record<IndexName, Reply>> = {};
  const lookupOne = async (index: IndexName) => {
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), timeout);
    const child = signal
      ? AbortSignal.any([deadline.signal, signal])
      : deadline.signal;
    try {
      const reply = await lookup(index, mode, child);
      if (
        !Array.isArray(reply.results) ||
        !reply.results.every(
          (hit) =>
            typeof hit?.id === "string" &&
            typeof hit.api === "string" &&
            typeof hit.title === "string" &&
            typeof hit.snippet === "string" &&
            typeof hit.topic === "string",
        )
      )
        throw Error("Incomplete search response");
      replies[index] = reply;
    } catch (error) {
      signal?.throwIfAborted();
      if (index !== "guides" || mode !== "hybrid") throw error;
      // A cold MiniLM download must not hold up usable reference results.
      replies[index] = await lookup(
        index,
        "keyword",
        signal ?? new AbortController().signal,
      );
    } finally {
      clearTimeout(timer);
    }
  };
  await Promise.allSettled(indexes.map(lookupOne));
  signal?.throwIfAborted();
  const unavailable = indexes.filter((k) => !replies[k]);
  if (unavailable.length === indexes.length)
    throw Error(
      "No collection could complete this search. Check your query and try again.",
    );
  const fallback = indexes.filter(
    (k) => replies[k] && replies[k]?.mode !== mode,
  );
  const aws = replies.aws;
  const results = mergeResults(query, replies);
  return {
    query,
    mode,
    requested_mode: mode,
    results,
    coverage: { unavailable, fallback },
    version: indexes.map((k) => replies[k]?.version ?? "-").join("/"),
    complete: !unavailable.length && indexes.every((k) => replies[k]?.complete),
    responded: aws?.responded ?? [],
    missing: aws?.missing ?? [],
    shard_ms: aws?.shard_ms,
    semantic_check: null,
    tokens: [...new Set(indexes.flatMap((k) => replies[k]?.tokens ?? []))],
    elapsed_ms: performance.now() - start,
  };
}
