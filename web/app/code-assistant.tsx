import { useEffect, useMemo, useRef, useState } from "react";
import { generate, type LanguageAPI } from "./conversation";
import { similarities } from "./semantic";
import snapshot from "./snapshot.json";
import {
  actions,
  analyze,
  diagnose,
  extraInputs,
  reviewPrompt,
  type Action,
} from "./python-review";
import { guideTests, reviews } from "./guide-review";
import type { RunState } from "./python-runner";
import Icon from "./icons";

export type TestCase = {
  label: string;
  code: string;
  input: string;
  expected?: string;
};
const engine = () =>
  (window as Window & { LanguageModel?: LanguageAPI }).LanguageModel;
function ReviewAI({
  code,
  input,
  error,
  action,
  title,
}: {
  code: string;
  input: string;
  error: string;
  action: Action;
  title: string;
}) {
  const [mode, setMode] = useState("unavailable");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  const native = ["available", "downloadable", "downloading"].includes(mode);
  useEffect(() => {
    let mounted = true;
    engine()
      ?.availability()
      .then((m) => {
        if (mounted) setMode(m);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);
  useEffect(() => {
    setAnswer("");
    setBusy(false);
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [code, input, error, action]);
  async function ask() {
    if (busy) return;
    const ctrl = new AbortController();
    active.current = ctrl;
    setBusy(true);
    setAnswer("");
    try {
      const model = engine();
      if (native && model) {
        const response = await generate(
          model,
          reviewPrompt(action, code, input, error, question),
          ctrl.signal,
        );
        ctrl.signal.throwIfAborted();
        setMode("available");
        setAnswer(response.slice(0, 5500));
      } else {
        const query = question.trim() || [title, code.slice(0, 400)].join(" ");
        const scores = await similarities(query, ctrl.signal);
        ctrl.signal.throwIfAborted();
        let best = 0.26,
          answer =
            "No strong Python match. Try a function name or a short description.";
        snapshot.docs.forEach((d, i) => {
          if (d.topic.includes("Python") && scores[i] > best) {
            best = scores[i];
            answer = d.title + "\n" + d.body;
          }
        });
        setAnswer(answer);
      }
    } catch {
      if (!ctrl.signal.aborted) {
        setAnswer(
          native
            ? "Your browser couldn’t generate a review. You can search the guides instead."
            : "Guide matching is unavailable. The local checks below still work.",
        );
        setMode("unavailable");
      }
    } finally {
      if (active.current === ctrl) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <div className="reviewAI">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) ask();
        }}
      >
        <input
          aria-label={native ? "Ask about this code" : "Search Python guides"}
          placeholder={native ? "Ask about code…" : "Find a guide…"}
          value={question}
          maxLength={300}
          disabled={busy}
          onChange={(e) => {
            setQuestion(e.target.value);
            setAnswer("");
          }}
        />
        {busy ? (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              active.current?.abort();
              setBusy(false);
            }}
          >
            Cancel
          </button>
        ) : (
          <button disabled={native && code.length > 5500} type="submit">
            <Icon name="sparkle" size={15} />
            {native ? "Ask AI" : "Match"}
          </button>
        )}
      </form>
      <small>
        {busy
          ? "Working on this device…"
          : native
            ? code.length > 5500
              ? "Shorten the code to 5,500 characters to use AI."
              : mode === "downloadable"
                ? "Ask AI starts a browser model download of several GB."
                : "On-device AI · Check suggestions before use"
            : "MiniLM guide search · Local checks below"}
      </small>
      {answer && (
        <div className="reviewAnswer" role="status">
          {answer}
        </div>
      )}
    </div>
  );
}

export default function CodeAssistant({
  id,
  title,
  code,
  input,
  sample,
  result,
  select,
  load,
  initial,
}: {
  id: string;
  title: string;
  code: string;
  input: string;
  sample: string;
  result: RunState;
  select: (line: number) => void;
  load: (test: TestCase) => void;
  initial: Action;
}) {
  const [action, setAction] = useState<Action>(initial);
  const analysis = useMemo(() => analyze(code), [code]);
  const unchanged = code === sample;
  const review = unchanged ? reviews[id] : undefined;
  const tests: TestCase[] = unchanged
    ? guideTests(id, code)
    : analysis.reads && input.length < 2000
      ? extraInputs(input).map((t) => ({ ...t, code }))
      : [];
  const error = result.state === "error" ? result.output : "";
  const issue = diagnose(error);
  const panel = useRef<HTMLDivElement>(null);
  return (
    <div className="coach">
      <div
        className="coachActions"
        role="group"
        aria-label="Code assistant tools"
      >
        {actions.map((a) => (
          <button
            key={a}
            aria-pressed={a === action}
            onClick={() => {
              setAction(a);
              panel.current?.scrollTo(0, 0);
            }}
          >
            {a}
          </button>
        ))}
      </div>
      <div
        className="coachBody"
        ref={panel}
        tabIndex={0}
        aria-label="Review details"
      >
        <ReviewAI
          action={action}
          code={code}
          input={input}
          error={error}
          title={unchanged ? title : "Python"}
        />
        {analysis.limited ? (
          <div>
            Shorten the program to 500 lines and 20,000 characters for local
            checks.
          </div>
        ) : !code.trim() ? (
          <div>Enter Python code to review.</div>
        ) : (
          <>
            {action === "Explain" && (
              <div>
                {analysis.steps.map((s) => (
                  <button
                    className="lineHint"
                    key={s.line}
                    onClick={() => select(s.line)}
                  >
                    <b>L{s.line}</b>
                    <span>
                      <code>{s.text}</code>
                      {s.explanation}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {action === "Errors" && (
              <div>
                {error ? (
                  <>
                    <strong>{issue.message}</strong>
                    <p>{issue.hint}</p>
                    {!!issue.line && (
                      <button
                        className="labLink"
                        onClick={() => select(issue.line)}
                      >
                        Go to line {issue.line}
                      </button>
                    )}
                  </>
                ) : analysis.syntax ? (
                  <>
                    <strong>Possible syntax error</strong>
                    <p>
                      Check parentheses, indentation and missing colons near
                      this line. Run the code for Python’s exact message.
                    </p>
                    <button
                      className="labLink"
                      onClick={() => select(analysis.syntax)}
                    >
                      Go to line {analysis.syntax}
                    </button>
                  </>
                ) : result.state === "done" ? (
                  "The last run finished without an exception. Try edge cases to check the logic."
                ) : (
                  "No obvious syntax issue. Run the program to check for runtime errors."
                )}
              </div>
            )}
            {action === "Optimize" && (
              <div>
                <strong>{review ? "For this example" : "What to check"}</strong>
                <p>{review?.[2] ?? analysis.tip}</p>
              </div>
            )}
            {action === "Complexity" &&
              (review ? (
                <div>
                  <div className="costTiles">
                    <div>
                      Time<b>{review[0]}</b>
                    </div>
                    <div>
                      Space<b>{review[1]}</b>
                    </div>
                  </div>
                  <p>{review[2]}</p>
                  <small>
                    For the guide operation, excluding sample setup and
                    printing.
                  </small>
                </div>
              ) : (
                <div>
                  <strong>Estimate for edited code</strong>
                  <p>{analysis.cost}</p>
                  <p>
                    Count peak live storage separately. A copy of n items uses
                    O(n) space. A fixed number of counters uses O(1).
                  </p>
                </div>
              ))}
            {action === "Tests" && (
              <div>
                {!unchanged && (
                  <small>
                    {tests.length
                      ? "Suggested inputs for your edit. Check that they fit the input format."
                      : "Try a smallest valid value, a repeated value and an empty collection in the code. Run each separately."}
                  </small>
                )}
                {tests.map((t) => (
                  <div className="coachTest" key={t.label}>
                    <strong>{t.label}</strong>
                    {t.code === code && <pre>{t.input}</pre>}
                    {t.expected != null && (
                      <div>
                        Expected <code>{t.expected}</code>
                      </div>
                    )}
                    <button className="labLink" onClick={() => load(t)}>
                      {t.code === code ? "Use input" : "Load code variant"}{" "}
                      <Icon name="arrow" size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
