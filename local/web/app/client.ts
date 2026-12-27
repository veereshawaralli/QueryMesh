export type Mode = "keyword" | "hybrid";
export type Contribution = { rank: number; score: number; points: number };
export type Result = {
  id: string;
  title: string;
  api: string;
  code: string;
  source: string;
  topic: string;
  snippet: string;
  score: number;
  terms: Record<string, number>;
  fusion?: Record<string, Contribution>;
};
export type Reply = {
  mode: Mode;
  requested_mode: Mode;
  version: string;
  query: string;
  elapsed_ms: number;
  results: Result[];
  semantic_check: {abstained: boolean; exact_api: boolean; best_cosine: number | null; threshold: number} | null;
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

export function link(q: string, mode: Mode) {
  if (!q.trim()) return "/";
  const params = new URLSearchParams({ q: q.trim() });
  if (mode === "hybrid") params.set("mode", mode);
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
export async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal, cache: "no-store" });
  if (!response.ok) {
    const detail = (await response.json().catch(() => ({}))).detail;
    throw new Error(
      typeof detail === "string"
        ? detail
        : "Request failed. Check the local QueryMesh server.",
    );
  }
  return response.json();
}
