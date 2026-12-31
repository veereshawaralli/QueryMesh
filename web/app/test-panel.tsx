import { useRef, useState } from "react";
import type { TestCase } from "./test-suite";
import type { Suite } from "./use-suite";
import Icon from "./icons";

function display(s: string) {
  if (!s) return "(empty)";
  if (!s.trim()) return JSON.stringify(s);
  return s;
}
export default function TestPanel({
  suite,
  tests,
  code,
  load,
}: {
  suite: Suite;
  tests: TestCase[];
  code: string;
  load: (t: TestCase) => void;
}) {
  const [draft, setDraft] = useState(false);
  const { rows, busy, custom } = suite;
  const passed = rows.filter((r) => r.state === "passed").length;
  const failed = rows.filter(
    (r) => r.state === "failed" || r.state === "error",
  ).length;
  const firstFailure = useRef<HTMLDivElement>(null);
  const firstFailedIndex = rows.findIndex(
    (r) => r.state === "failed" || r.state === "error",
  );
  const done = rows.filter((r) => r.state === "finished").length;
  const active = rows.findIndex(
    (r) => r.state === "loading" || r.state === "running",
  );
  const stopped = rows.some((r) => r.state === "stopped");
  const counts = [
    passed + " passed",
    failed + " failed",
    done ? done + " ungraded" : "",
    stopped ? "Stopped" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="testPanel">
      <div className="suiteTools">
        <div role="status" aria-live="polite">
          {busy
            ? "Testing " + (active + 1) + " of " + tests.length
            : rows.length
              ? counts
              : tests.length === 1
                ? "1 test case"
                : tests.length + " test cases"}
        </div>
        <button
          disabled={!tests.length || draft}
          className="suiteRun"
          onClick={() => (busy ? suite.stop() : suite.start(tests))}
        >
          <Icon name={busy ? "pause" : "play"} size={14} />
          {busy ? "Stop tests" : "Run all"}
        </button>
      </div>
      {busy && (
        <progress
          aria-label="Test progress"
          max={tests.length}
          value={passed + failed + done}
        />
      )}
      {!busy && (
        <button
          className="labLink addTest"
          aria-expanded={draft}
          onClick={() => setDraft(!draft)}
        >
          {draft ? "Cancel new test" : "+ Add test"}
        </button>
      )}
      {!busy && failed > 0 && (
        <button
          className="labLink failureLink"
          onClick={() => {
            firstFailure.current?.focus({ preventScroll: true });
            firstFailure.current?.scrollIntoView({ block: "start" });
          }}
        >
          First failure <Icon name="arrow" size={14} />
        </button>
      )}
      {draft && !busy && (
        <form
          className="newTest"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            suite.add(String(form.get("input")), String(form.get("expected")));
            setDraft(false);
          }}
        >
          <label>
            Test input
            <textarea
              rows={2}
              name="input"
              maxLength={4000}
              placeholder="Optional"
              spellCheck={false}
            />
          </label>
          <label>
            Expected output
            <textarea
              rows={2}
              name="expected"
              maxLength={4000}
              placeholder="Leave blank for no output"
              spellCheck={false}
            />
          </label>
          <button className="labLink" type="submit">
            Add to tests
          </button>
        </form>
      )}
      {!tests.length && (
        <small>
          Add an input and expected output to check the code in your editor.
        </small>
      )}
      {tests.map((t, i) => {
        const row = rows[i];
        const own = custom.some((c) => c.label === t.label);
        const variant = t.code !== code;
        return (
          <div
            key={t.label}
            className="coachTest"
            ref={i === firstFailedIndex ? firstFailure : undefined}
            tabIndex={i === firstFailedIndex ? -1 : undefined}
          >
            <div className="caseHeading">
              <strong>{t.label}</strong>
              {row && <span data-verdict={row.state}>{row.state}</span>}
            </div>
            {variant ? (
              <small>Runs a modified copy of the guide.</small>
            ) : (
              <pre>{display(t.input)}</pre>
            )}
            {t.expected != null ? (
              <div>
                Expected <code>{display(t.expected)}</code>
              </div>
            ) : (
              <small>Exploratory input · no expected output</small>
            )}
            {row && ["failed", "finished", "error"].includes(row.state) && (
              <>
                <small>
                  {row.state === "error" ? "Python error" : "Actual output"}
                </small>
                <pre className="actualOutput">
                  {row.state === "failed" &&
                  row.output.trim() === t.expected?.trim()
                    ? JSON.stringify(row.output)
                    : display(row.output)}
                </pre>
              </>
            )}
            <div className="testLinks">
              <button
                disabled={busy}
                className="labLink"
                onClick={() => load(t)}
              >
                {variant ? "Load code variant" : "Use input"}{" "}
                <Icon name="arrow" size={14} />
              </button>
              {own && (
                <button
                  disabled={busy}
                  aria-label={"Remove " + t.label}
                  onClick={() => suite.remove(t.label)}
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        );
      })}
      <small>
        Cases run separately on this device. Custom tests last until you leave
        this result.
      </small>
    </div>
  );
}
