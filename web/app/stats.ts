export type Sample = {
  kind: string;
  ms: number;
  failed: boolean;
  partial: boolean;
  workers?: Record<string, number>;
};
export function stats(rows: Sample[]) {
  const success = rows.filter((r) => !r.failed);
  const sorted = success.map((s) => s.ms).sort((a, b) => a - b);
  const percentile = (p: number) =>
    sorted[Math.ceil(p * sorted.length) - 1] ?? null;
  return {
    p50: percentile(0.5),
    p95: percentile(0.95),
    errors: rows.length - success.length,
    partial: success.filter((r) => r.partial).length,
  };
}
