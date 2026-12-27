import Monitor from "./monitor";
import { useState, useRef } from "react";
import { stats, type Sample } from "./stats";
const ms = (n: number | null) => (n == null ? "—" : n.toFixed(1) + " ms");
export default function Performance({ rows }: { rows: Sample[] }) {
  const [live, setLive] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const { p50, p95, errors, partial } = stats(rows);
  const maximum = Math.max(1, ...rows.map((s) => s.ms));
  const latest = rows.at(-1);
  const lastCloud = rows.findLast((s) => s.kind === "AWS");
  return (
    <>
      <button
        aria-label="Search performance"
        onClick={() => {
          setLive(true);
          modal.current?.showModal();
        }}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="1.8"
          fill="none"
          strokeLinejoin="round"
        >
          <path d="M2 13h5l3-9 4 16 3-9h5" />
        </svg>
        <span className="perfLabel">Performance</span>
      </button>
      <dialog
        ref={modal}
        onClose={() => setLive(false)}
        aria-labelledby="perfTitle"
        onClick={(e) => {
          if (e.target === modal.current) modal.current.close();
        }}
      >
        <section>
          <div className="row">
            <h2 id="perfTitle">Search performance</h2>
            <button
              onClick={() => modal.current?.close()}
              aria-label="Close performance"
            >
              ✕
            </button>
          </div>
          {live && <Monitor />}
          <p>Last {rows.length} searches in this tab · 50 maximum</p>
          {latest ? (
            <>
              <p>
                {latest.kind} · {ms(latest.ms)}{" "}
                {latest.failed ? "· Failed" : latest.partial ? "· Partial" : ""}
              </p>
              <div className="chart" aria-label="Retrieval time by search">
                {rows.map((s, i) => (
                  <i
                    key={i}
                    title={s.kind + " · " + ms(s.ms)}
                    style={{
                      height: Math.max(3, (100 * s.ms) / maximum) + "%",
                      background: s.failed
                        ? "#e08c88"
                        : s.partial
                          ? "#c0873a"
                          : "var(--spark)",
                    }}
                  />
                ))}
              </div>
              <div className="stats">
                {Object.entries({
                  Median: ms(p50),
                  "95th percentile": ms(p95),
                  Errors: errors,
                  Partial: partial,
                }).map(([k, v]) => (
                  <div key={k}>
                    {k}
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
              {lastCloud && (
                <p>
                  Last AWS request · worker time
                  <br />
                  {["0", "1", "2"]
                    .map(
                      (i) => "S" + i + " " + ms(lastCloud.workers?.[i] ?? null),
                    )
                    .join(" · ")}
                </p>
              )}
              <p>
                Times include network and model loading through retrieval.
                Answer extraction runs afterward. Failed requests are excluded
                from percentiles.
              </p>
            </>
          ) : (
            <p>Run a search to see measured response times.</p>
          )}
          <button className="reset" onClick={() => modal.current?.close()}>
            Back to search
          </button>
        </section>
      </dialog>
    </>
  );
}
