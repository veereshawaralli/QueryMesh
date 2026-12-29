import Icon from "./icons";
import PanelHeader from "./panel-header";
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
        <Icon name="pulse" size={20} />
        <span className="perfLabel">Performance</span>
      </button>
      <dialog
        className="workspacePanel perfPanel"
        ref={modal}
        onClose={() => setLive(false)}
        aria-labelledby="perfTitle"
        onClick={(e) => {
          if (e.target === modal.current) modal.current.close();
        }}
      >
        <section>
          <PanelHeader
            id="perfTitle"
            icon="pulse"
            label="Performance"
            title="Search performance"
            closeLabel="Close performance"
            close={() => modal.current?.close()}
          />
          <div className="panelContent">
            {live && <Monitor />}
            <div className="sectionTitle">
              <h3>Retrieval time</h3>
              <small>
                {rows.length === 0
                  ? "Up to 50 searches in this tab"
                  : rows.length === 1
                    ? "1 search in this tab"
                    : "Last " + rows.length + " searches in this tab"}
              </small>
            </div>
            {latest ? (
              <>
                <div className="timing">
                  <div className="sectionTitle">
                    <span>
                      Latest · {latest.kind}{" "}
                      {latest.failed
                        ? "· Failed"
                        : latest.partial
                          ? "· Partial"
                          : ""}
                    </span>
                    <strong>{ms(latest.ms)}</strong>
                  </div>
                  <div className="chart" aria-label="Retrieval time by search">
                    {rows.map((s, i) => (
                      <i
                        key={i}
                        title={s.kind + " · " + ms(s.ms)}
                        style={{
                          height: Math.max(3, (100 * s.ms) / maximum) + "%",
                        }}
                        data-state={
                          s.failed ? "error" : s.partial ? "partial" : "ok"
                        }
                      />
                    ))}
                  </div>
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
                  <p className="panelNote">
                    Last AWS request ·{" "}
                    {["0", "1", "2"]
                      .map(
                        (i) =>
                          "Worker " +
                          (Number(i) + 1) +
                          " " +
                          ms(lastCloud.workers?.[i] ?? null),
                      )
                      .join(" · ")}
                  </p>
                )}
                <p className="panelNote">
                  Times include network and model loading through retrieval.
                  Answer extraction runs afterward. Percentiles exclude failed
                  requests.
                </p>
              </>
            ) : (
              <div className="panelEmpty">
                <Icon name="pulse" size={25} />
                <div>
                  <strong>No searches yet</strong>
                  <p>
                    Run a search to see response times and percentiles here.
                  </p>
                </div>
              </div>
            )}
            <footer className="panelFooter">
              <a href="/api-docs.html#health">
                Health API <Icon name="external" size={16} />
              </a>
              <button
                className="actionPrimary"
                onClick={() => modal.current?.close()}
              >
                Back to search
                <Icon name="arrow" size={16} />
              </button>
            </footer>
          </div>
        </section>
      </dialog>
    </>
  );
}
