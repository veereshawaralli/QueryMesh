import { useEffect, useState } from "react";
type Health = {
  status: string;
  documents: number;
  missing: number[];
  version: string;
  shard_ms: Record<string, number>;
  elapsed_ms: number;
};
export default function Monitor() {
  const [data, set] = useState<Health | null>(null);
  const [stamp, mark] = useState("");
  const [error, report] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function poll() {
      if (document.hidden) return;
      try {
        const response = await fetch("/api/health", {
          cache: "no-store",
          signal: controller.signal,
        });
        const h = await response.json();
        if (!h.status || !h.shard_ms) throw Error();
        set(h);
        report(false);
      } catch {
        if (!controller.signal.aborted) {
          report(true);
          set(null);
        }
      }
      if (!controller.signal.aborted) mark(new Date().toLocaleTimeString());
    }
    poll();
    const id = setInterval(poll, 30000);
    return () => {
      controller.abort();
      clearInterval(id);
    };
  }, []);
  return (
    <div className="monitor" role="status">
      <div className="sectionTitle">
        <h3>Live infrastructure</h3>
        <span
          className="probe"
          data-state={error ? "offline" : (data?.status ?? "pending")}
        >
          {error
            ? "Probe unavailable"
            : data
              ? data.status === "ok"
                ? "All three workers online"
                : "Service degraded"
              : "Checking workers…"}
        </span>
      </div>
      {data && (
        <>
          <div className="nodes">
            {[0, 1, 2].map((i) => (
              <div key={i} data-down={data.missing.includes(i)}>
                Worker {i + 1}
                <b>
                  {data.missing.includes(i)
                    ? "Offline"
                    : data.shard_ms[i] + " ms"}
                </b>
              </div>
            ))}
          </div>
          <p className="panelNote" title={"Index version " + data.version}>
            {data.documents.toLocaleString("en-US")} AWS entries ·{" "}
            {data.elapsed_ms} ms end to end
          </p>
        </>
      )}
      <p className="panelNote">
        Uncached S3 lookup every 30 seconds while visible.
        {stamp && " Last check at " + stamp + "."}
      </p>
    </div>
  );
}
