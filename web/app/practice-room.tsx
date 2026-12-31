import { useCallback, useEffect, useRef, useState } from "react";
import {
  challenges,
  levels,
  practiceTests,
  clock,
  parseScores,
  type Challenge,
  type Scores,
} from "./challenges";
import Icon from "./icons";
import PanelHeader from "./panel-header";
import { useSuite } from "./use-suite";

type Draft = { code: string; elapsed: number };
export type Drafts = Record<string, Draft>;
const storageKey = "qm-practice-v1";
function readScores() {
  try {
    return parseScores(localStorage.getItem(storageKey));
  } catch {
    return {};
  }
}

export default function Room({
  drafts,
  close,
}: {
  drafts: Drafts;
  close: () => void;
}) {
  const [challenge, select] = useState<Challenge>();
  const [filter, setFilter] = useState("All");
  const [scores, setScores] = useState<Scores>(readScores);
  const [temporary, setTemporary] = useState(false);
  const count = Object.keys(scores).length;
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.closest("dialog")?.scrollTo(0, 0);
    root.current?.focus({ preventScroll: true });
  }, [challenge]);
  const record = useCallback(
    (id: string, time: number) => {
      const next = { ...scores, ...readScores() };
      next[id] = Math.min(time, next[id] ?? Infinity, scores[id] ?? Infinity);
      setScores(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        setTemporary(true);
      }
    },
    [scores],
  );
  return (
    <div ref={root} tabIndex={-1} className="practiceRoom">
      <PanelHeader
        id="practiceTitle"
        icon="terminal"
        label={challenge ? "Interview practice" : "Python · Interview prep"}
        title={challenge?.title ?? "Interview practice"}
        close={close}
        closeLabel="Close practice"
      />
      {challenge ? (
        <Attempt
          key={challenge.id}
          challenge={challenge}
          drafts={drafts}
          record={record}
          back={() => select(undefined)}
        />
      ) : (
        <div className="practiceList">
          <div className="practiceProgress">
            <strong>
              {count} of {challenges.length} solved
            </strong>
            <div aria-hidden="true">
              {challenges.map((c) => (
                <span key={c.id} data-done={scores[c.id] != null} />
              ))}
            </div>
          </div>
          <div role="group" aria-label="Difficulty" className="practiceFilters">
            {["All", ...levels].map((level) => (
              <button
                key={level}
                aria-pressed={level === filter}
                onClick={() => setFilter(level)}
              >
                {level}
              </button>
            ))}
          </div>
          {challenges.map((c, i) => {
            if (filter !== "All" && filter !== c.level) return null;
            const solved = scores[c.id] != null;
            return (
              <button
                className="challengeRow"
                key={c.id}
                onClick={() => select(c)}
              >
                <span className="practiceIndex" data-done={solved}>
                  {solved ? (
                    <Icon name="check" size={17} />
                  ) : (
                    String(i + 1).padStart(2, "0")
                  )}
                </span>
                <span>
                  <strong>{c.title}</strong>
                  <small>
                    <span data-level={c.level}>{c.level}</span> · {c.minutes}{" "}
                    min{drafts[c.id] ? " · Resume" : ""}
                  </small>
                </span>
                {solved && (
                  <small className="bestTime">Best {clock(scores[c.id])}</small>
                )}
                <Icon name="right" size={17} />
              </button>
            );
          })}
          <p>
            {temporary
              ? "Storage unavailable. Scores last until you close practice."
              : "Best times are saved in this browser. Drafts last until you reload."}
          </p>
        </div>
      )}
    </div>
  );
}

function Attempt({
  challenge: c,
  drafts,
  record,
  back,
}: {
  challenge: Challenge;
  drafts: Drafts;
  record: (id: string, time: number) => void;
  back: () => void;
}) {
  const [code, setCode] = useState(
    () => drafts[c.id]?.code ?? "def solve(" + c.params + "):\n    pass",
  );
  const { rows, busy, clear, start, stop } = useSuite();
  const passed = rows.filter((row) => row.state === "passed").length;
  const solved = passed === c.cases.length;
  const stopped = rows.some((row) => row.state === "stopped");
  const failure = rows.findIndex(
    (row) => row.state === "failed" || row.state === "error",
  );
  const [elapsed, setElapsed] = useState(() => drafts[c.id]?.elapsed ?? 0);
  const elapsedRef = useRef(elapsed);
  const recorded = useRef(false);
  useEffect(() => {
    drafts[c.id] = { code, elapsed: elapsedRef.current };
  }, [c.id, drafts, code]);
  // Freeze while Python starts and runs. Only time in the open editor counts.
  useEffect(() => {
    if (busy || solved) return;
    const base = performance.now() - elapsedRef.current;
    const timer = setInterval(
      () => setElapsed(Math.floor(performance.now() - base)),
      250,
    );
    return () => {
      clearInterval(timer);
      elapsedRef.current = Math.floor(performance.now() - base);
      if (drafts[c.id]) drafts[c.id].elapsed = elapsedRef.current;
    };
  }, [busy, solved, c.id, drafts]);
  useEffect(() => {
    if (busy) setElapsed(elapsedRef.current);
    if (solved && !recorded.current) {
      recorded.current = true;
      delete drafts[c.id];
      record(c.id, elapsedRef.current);
    }
  }, [busy, solved, c.id, drafts, record]);
  function check() {
    if (!code.trim() || busy || solved) return;
    start(practiceTests(c, code));
  }
  const [args, expected] = c.cases[0];
  return (
    <div className="attempt">
      <div className="practiceBar">
        <button className="labLink" onClick={back}>
          ‹ Challenges
        </button>
        <span role="timer" aria-label="Elapsed time">
          <Icon name="clock" size={16} />
          {clock(elapsed)} <small>/ {c.minutes} min</small>
        </span>
      </div>
      <div className="practiceGrid">
        <div className="practicePrompt">
          <strong data-level={c.level}>{c.level}</strong>
          <p>{c.task}</p>
          <small>Example</small>
          <code>
            solve({args}) → {expected}
          </code>
          <details>
            <summary>Show hint</summary>
            <p>{c.hint}</p>
          </details>
        </div>
        <div className="practiceEditor">
          <label htmlFor="practiceCode">Python 3</label>
          <textarea
            id="practiceCode"
            autoCapitalize="off"
            spellCheck={false}
            value={code}
            readOnly={busy || solved}
            onChange={(e) => {
              const value = e.target.value;
              setCode(value);
              clear();
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                check();
              }
              if (
                e.key === "Enter" &&
                !e.ctrlKey &&
                !e.metaKey &&
                !e.shiftKey &&
                !busy &&
                !solved
              ) {
                const area = e.currentTarget;
                const line =
                  area.value.slice(0, area.selectionStart).split("\n").pop() ||
                  "";
                const indent =
                  (line.match(/^\s*/)?.[0] || "") +
                  (line.trimEnd().endsWith(":") ? "    " : "");
                if (indent) {
                  e.preventDefault();
                  area.setRangeText(
                    "\n" + indent,
                    area.selectionStart,
                    area.selectionEnd,
                    "end",
                  );
                  area.dispatchEvent(new Event("input", { bubbles: true }));
                }
              }
            }}
          />
          <small>Return an integer. QueryMesh calls solve for you.</small>
        </div>
      </div>
      <div className="practiceBar practiceCheck">
        <strong role="status">
          {busy
            ? "Checking case " +
              (rows.findIndex(
                (r) =>
                  r.state === "running" ||
                  r.state === "loading" ||
                  r.state === "queued",
              ) +
                1) +
              " of " +
              c.cases.length
            : solved
              ? "Solved · " + passed + " of " + c.cases.length + " passed"
              : stopped
                ? "Stopped · " + passed + " passed"
                : rows.length
                  ? passed + " of " + c.cases.length + " passed"
                  : c.cases.length + " tests · 5s each"}
        </strong>
        {solved ? (
          <button className="practiceRun" onClick={back}>
            View challenges <Icon name="arrow" size={16} />
          </button>
        ) : (
          <button
            className="practiceRun"
            disabled={!busy && !code.trim()}
            onClick={busy ? stop : check}
          >
            <Icon name={busy ? "pause" : "play"} size={14} />
            {busy ? "Stop" : "Check solution"}
          </button>
        )}
      </div>
      {!busy && failure >= 0 && (
        <div className="practiceFailure">
          <strong>
            Case {failure + 1} ·{" "}
            {rows[failure].state === "error"
              ? "Execution error"
              : "Wrong answer"}
          </strong>
          <code>solve({c.cases[failure][0]})</code>
          <pre>
            Expected {c.cases[failure][1]}
            {"\n"}
            {rows[failure].state === "error" ? "" : "Received "}
            {rows[failure].output || "(empty)"}
          </pre>
        </div>
      )}
    </div>
  );
}
