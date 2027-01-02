import type { Reply, Result } from "./client.ts";
export type Passage = { text: string; index: number };

// Keep the selected result as the anchor. Link-only docs have no passages.
export function sources(reply: Reply, item: Result): Result[] {
  const primary = item.placement;
  if (!primary) return [item];
  const other = reply.results.find((hit) => {
    const p = hit.placement;
    if (
      !p ||
      p.index === primary.index ||
      p.index === "docs" ||
      reply.coverage?.fallback.includes(p.index) ||
      hit.id === item.id
    )
      return false;
    if (p.index === "aws")
      return (
        hit.inferred ||
        p.exact ||
        (hit.topic.endsWith(" · operation") && p.matched.length >= 2)
      );
    return p.exact || p.matched.length > 0;
  });
  return other ? [item, other] : [item];
}

export function sentences(results: Result[]): Passage[] {
  return results.flatMap((d, index) =>
    d.snippet
      .split(/(?<=[.!?])\s+/)
      .filter((t) => t.length >= 14 && t.length <= 380 && /[.!?]$/.test(t))
      .slice(0, index === 0 ? 3 : 2)
      .map((text) => ({ text, index })),
  );
}

// Missing or weak evidence should never create a second claim. If the
// selected result itself has no support, leave the answer empty.
export function selectEvidence(
  candidates: Passage[],
  scores: number[],
): Passage[] {
  if (scores.length !== candidates.length || !scores.every(Number.isFinite))
    return [];
  const ranked = candidates
    .map((p, i) => ({ ...p, score: scores[i], order: i }))
    .filter((p) => p.score >= 0.22)
    .sort((a, b) => b.score - a.score);
  const anchor = ranked.find((p) => p.index === 0);
  if (!anchor) return [];
  const distinct = ranked.filter(
    (p) => p.text.toLowerCase() !== anchor.text.toLowerCase(),
  );
  const other = distinct.find((p) => p.index !== 0 && p.score >= 0.3);
  if (other) return [anchor, other];
  const next = distinct.find(
    (p) => p.index === 0 && p.score >= anchor.score - 0.16,
  );
  return next ? [anchor, next].sort((a, b) => a.order - b.order) : [anchor];
}
