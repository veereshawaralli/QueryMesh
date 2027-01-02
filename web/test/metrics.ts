function dcg(grades: number[]) {
  return grades
    .slice(0, 8)
    .reduce((sum, g, i) => sum + (2 ** g - 1) / Math.log2(i + 2), 0);
}
export function metrics(results: string[], judgments: Record<string, number>) {
  const labels = new Map(Object.entries(judgments));
  const ideal = [...labels.values()].sort((a, b) => b - a);
  if (!ideal.length) return { falseMatch: Number(results.length > 0) };
  const actual = results.slice(0, 8).map((t) => {
    const score = labels.get(t) ?? 0;
    labels.delete(t);
    return score;
  });
  const i = actual.findIndex((g) => g > 0);
  return {
    ndcg: dcg(actual) / dcg(ideal),
    rr: i === -1 ? 0 : 1 / (1 + i),
    recall: actual.filter(Boolean).length / ideal.length,
  };
}
