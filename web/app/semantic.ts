import snapshot from "./snapshot.json" with { type: "json" };

// Run the model once per tab. Ignore superseded requests and fall back on failure.
let worker: Worker | undefined;
let sequence = 0;
export function similarities(
  text: string,
  signal?: AbortSignal,
  passages?: string[],
): Promise<number[]> {
  signal?.throwIfAborted();
  const target = (worker ??= new Worker(
    "/ai/run.js?v=" + snapshot.meta.vectorHash,
  ));
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(fail, 60000);
    function clear() {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      target.removeEventListener("message", message);
      target.removeEventListener("error", fail);
    }
    function abort() {
      clear();
      reject(signal?.reason);
    }
    function fail() {
      clear();
      if (worker === target) {
        target.terminate();
        worker = undefined;
      }
      reject(new Error("Local model unavailable"));
    }
    function message(e: MessageEvent) {
      if (e.data.id !== id) return;
      const scores = e.data.scores;
      if (!scores || !scores.every(Number.isFinite)) return fail();
      clear();
      resolve(scores);
    }
    signal?.addEventListener("abort", abort);
    target.addEventListener("message", message);
    target.addEventListener("error", fail);
    target.postMessage({ id, text, passages });
  });
}

type Candidate = { num: number; score: number };
type Fused = Candidate & {
  fusion: Record<string, { rank: number; score: number; points: number }>;
};
export function combine(keyword: Candidate[], vector: Candidate[]) {
  const merged = new Map<number, Fused>();
  for (const [source, hits] of Object.entries({ keyword, vector })) {
    hits.slice(0, 40).forEach(({ num, score }, i) => {
      const item: Fused = merged.get(num) ?? { num, score: 0, fusion: {} };
      const points = 1 / (61 + i);
      item.score += points;
      item.fusion[source] = { rank: i + 1, score, points };
      merged.set(num, item);
    });
  }
  return [...merged.values()].sort(order);
}
export const order = (a: Candidate, b: Candidate) =>
  b.score - a.score || a.num - b.num;
