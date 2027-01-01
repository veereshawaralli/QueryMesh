import { unified, type Placement, type Coverage } from "./unified.ts";
import { missingTopic, collection } from "./routing.ts";
import { similarities, combine, order } from "./semantic.ts";
export type Mode = "keyword" | "hybrid";
export type Contribution = { rank: number; score: number; points: number };
export type Result = {
  placement?: Placement;
  id: string;
  title: string;
  api: string;
  code: string;
  source: string;
  topic: string;
  snippet: string;
  score: number;
  semantic?: number;
  inferred?: boolean;
  terms: Record<string, number>;
  fusion?: Record<string, Contribution>;
};
export type Reply = {
  coverage?: Coverage;
  mode: Mode;
  requested_mode: Mode;
  version: string;
  query: string;
  elapsed_ms: number;
  cache?: string;
  unsupported?: string;
  shard_ms?: Record<string, number>;
  results: Result[];
  semantic_check: {
    abstained: boolean;
    exact_api: boolean;
    best_cosine: number | null;
    threshold: number;
  } | null;
  complete: boolean;
  responded: number[];
  missing: number[];
  tokens: string[];
};
export type Info = {
  documents: number;
  version: string;
  hybrid: boolean;
  workers: number[];
};

export function link(q: string, mode: Mode, scope = "guides", result?: string) {
  if (!q.trim()) return scope === "auto" ? "/" : "/?scope=" + scope;
  const params = new URLSearchParams({ q: q.trim() });
  if (scope !== "guides") params.set("scope", scope);
  if (mode === "hybrid") params.set("mode", mode);
  if (result) params.set("result", result);
  return "/?" + params.toString();
}
export function pieces(s: string, words: string[]) {
  const set = new Set(words);
  return s
    .split(/([\p{L}\p{N}_]+(?:\.[\p{L}\p{N}_]+)*(?:\+\+|#)?)/gu)
    .map((text) => ({
      text,
      hit: set.has(text.normalize("NFKC").toLowerCase()),
    }));
}

import snapshot from "./snapshot.json" with { type: "json" };
const stop = new Set(snapshot.stop);
const postings: Record<string, number[][]> = snapshot.postings;
const info = {
  ...snapshot.meta,
  hybrid: true,
  workers: [0],
};
export async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  signal?.throwIfAborted();
  const start = performance.now();
  const { pathname, searchParams: params } = new URL(
    path,
    "https://querymesh.invalid",
  );
  if (pathname === "/health") return info as T;
  if (pathname === "/source") {
    const doc = snapshot.docs.find((d) => d.id === params.get("id"));
    if (!doc) throw new Error("Article unavailable.");
    return doc as T;
  }
  const query = params.get("q")?.trim() || "";
  const scope = params.get("scope") || "guides";
  if (scope === "all") {
    if (!/[\p{L}\p{N}]/u.test(query))
      throw Error("Enter a searchable word or API name.");
    return (await unified(
      query,
      params.get("mode") === "hybrid" ? "hybrid" : "keyword",
      (index, mode, child) =>
        get<Reply>(
          "/search?" + new URLSearchParams({ q: query, scope: index, mode }),
          child,
        ),
      signal,
    )) as T;
  }
  const resolved = collection(scope, query);
  const docs = resolved === "docs";
  if (docs || resolved === "aws") {
    const res = await fetch(
      (docs ? "/api/docs?" : "/api/search?") +
        new URLSearchParams({
          q: query,
          k: "8",
          mode: params.get("mode") || "keyword",
        }),
      { signal },
    );
    if (!res.headers.get("content-type")?.includes("application/json"))
      throw Error("The reference service is unavailable. Try again shortly.");
    const payload = await res.json();
    if (!res.ok) throw Error(payload.detail || "Reference search failed.");
    const mode = params.get("mode") === "hybrid" ? "hybrid" : "keyword";
    return {
      ...payload,
      mode,
      requested_mode: mode,
      semantic_check: null,
      results: payload.results.map((d: { service: string; kind: string }) => ({
        ...d,
        terms: {},
        code: "",
        topic: d.service + " · " + d.kind,
      })),
    } as T;
  }
  const tokens = [
    ...new Set(
      (
        query
          .normalize("NFKC")
          .toLowerCase()
          .replace(/\btime[ -]+out\b/g, "timeout")
          .match(/[\p{L}\p{N}_]+(?:\.[\p{L}\p{N}_]+)*(?:\+\+|#)?/gu) || []
      ).filter((t) => !stop.has(t)),
    ),
  ];
  if (!tokens.length) throw new Error("Enter a searchable word or API name.");
  const unsupported = scope === "auto" ? missingTopic(query) : "";
  if (unsupported) {
    const mode = params.get("mode") === "hybrid" ? "hybrid" : "keyword";
    return {
      mode,
      requested_mode: mode,
      version: info.version,
      query,
      tokens,
      unsupported,
      elapsed_ms: performance.now() - start,
      results: [],
      semantic_check: null,
      complete: true,
      responded: [0],
      missing: [],
    } as T;
  }
  const hits = new Map<
    number,
    { score: number; terms: Record<string, number> }
  >();
  for (const term of tokens) {
    if (!Object.hasOwn(postings, term)) continue;
    for (const [num, points] of postings[term]) {
      const hit = hits.get(num) ?? { score: 0, terms: Object.create(null) };
      hit.score += points;
      hit.terms[term] = points;
      hits.set(num, hit);
    }
  }
  const keyword = [...hits]
    .map(([num, hit]) => ({ num, score: hit.score }))
    .sort(order);
  const requested_mode = params.get("mode") === "hybrid" ? "hybrid" : "keyword";
  let mode = "keyword";
  let semantic_check: Reply["semantic_check"] = null;
  let ranked: Array<{ num: number; score: number; fusion?: Result["fusion"] }> =
    keyword;
  if (requested_mode === "hybrid") {
    try {
      const scores = await similarities(query, signal);
      signal?.throwIfAborted();
      if (scores.length !== snapshot.docs.length) throw Error("Stale index");
      const vector = scores.map((score, num) => ({ score, num })).sort(order);
      const canonical = (s: string) => s.toLowerCase().replace(/\(\)$/, "");
      const exact = keyword
        .slice(0, 40)
        .filter(
          ({ num }) => canonical(snapshot.docs[num].api) === canonical(query),
        );
      const best = vector[0].score;
      const abstained = !exact.length && best < 0.31;
      semantic_check = {
        best_cosine: best,
        threshold: 0.31,
        abstained,
        exact_api: !!exact.length,
      };
      ranked = exact.length
        ? combine(exact, [])
        : abstained
          ? []
          : combine(keyword, vector);
      mode = "hybrid";
    } catch {
      signal?.throwIfAborted();
    }
  }
  const results = ranked
    .slice(0, Math.min(20, Number(params.get("k") || 8)))
    .map(({ num, score, fusion }) => {
      const d = snapshot.docs[num];
      return {
        ...d,
        score,
        fusion,
        terms: fusion && !fusion.keyword ? {} : (hits.get(num)?.terms ?? {}),
        snippet: d.body,
      };
    });
  return {
    query,
    tokens,
    results,
    requested_mode,
    mode,
    version: info.version,
    complete: true,
    responded: [0],
    missing: [],
    semantic_check,
    elapsed_ms: performance.now() - start,
  } as T;
}
