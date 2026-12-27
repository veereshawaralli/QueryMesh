import { useEffect, useState, useRef } from "react";
import {
  generate,
  questionPrompt,
  type Turn,
  type LanguageAPI,
} from "./conversation";
import type { Result } from "./client";
import { similarities } from "./semantic";

export default function Chat({
  doc,
  query,
  open,
}: {
  doc: Result;
  query: string;
  open: (doc: Result) => void;
}) {
  const [history, update] = useState<Turn[]>([]);
  const [mode, setMode] = useState("unavailable");
  const [busy, setBusy] = useState(false);
  const [error, report] = useState("");
  const active = useRef<AbortController | null>(null);
  const engine = () =>
    (window as Window & { LanguageModel?: LanguageAPI }).LanguageModel;
  const native =
    mode === "available" || mode === "downloadable" || mode === "downloading";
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
      active.current?.abort();
    };
  }, []);
  async function ask(q: string) {
    if (!q.trim() || busy) return;
    const ctrl = new AbortController();
    active.current = ctrl;
    report("");
    setBusy(true);
    try {
      let answer = "";
      const model = engine();
      if (native && model) {
        try {
          answer = await generate(
            model,
            questionPrompt(
              doc.title + "\n" + doc.snippet + "\n" + doc.code,
              q,
              history,
            ),
            ctrl.signal,
          );
          setMode("available");
        } catch {
          ctrl.signal.throwIfAborted();
          setMode("unavailable");
        }
      }
      if (!answer) {
        const spans = doc.snippet
          .split(/(?<=[.!?])\s+/)
          .filter(Boolean)
          .slice(0, 6);
        const scores = await similarities(
          q,
          ctrl.signal,
          spans.map((s) => doc.api + " " + s.slice(0, 120)),
        );
        const best = Math.max(...scores);
        answer =
          best >= 0.23
            ? spans[scores.indexOf(best)]
            : "No matching passage in this source.";
      }
      if (!ctrl.signal.aborted)
        update((old) => [...old.slice(-4), { question: q, answer }]);
    } catch {
      if (!ctrl.signal.aborted) {
        report(
          "Could not complete the answer. Try matching a passage instead.",
        );
        setMode("unavailable");
      }
    } finally {
      if (active.current === ctrl) setBusy(false);
    }
  }
  return (
    <details className="chat">
      <summary>{native ? "Ask on this device" : "Ask a follow-up"}</summary>
      <p>
        {native
          ? "Uses your browser’s AI model. Verify answers against the reference."
          : "Passage mode · This browser has no active local generator. Follow-ups show matching source sentences."}
      </p>
      {mode === "downloadable" && (
        <p>
          Submitting will start the browser’s model download, which can take
          several GB.
        </p>
      )}
      {history.map((t, i) => (
        <div key={i}>
          <b>{t.question}</b>
          <p>
            {t.answer}{" "}
            <button aria-label="Inspect reference" onClick={() => open(doc)}>
              [1]
            </button>
          </p>
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const box = e.currentTarget;
          const q = String(new FormData(box).get("q"));
          if (q.trim()) {
            ask(q);
            box.reset();
          }
        }}
      >
        <input
          name="q"
          maxLength={300}
          disabled={busy}
          aria-label="Follow-up question"
          required
          placeholder={"Ask about " + (doc.api || doc.title)}
        />
        <button disabled={busy}>{busy ? "Working…" : "Ask"}</button>
      </form>
      {busy ? (
        <button onClick={() => active.current?.abort()}>Cancel</button>
      ) : native && !history.length ? (
        <button onClick={() => ask(query)}>
          Generate answer to original question
        </button>
      ) : null}
      {history.length > 0 && (
        <button onClick={() => update([])}>Clear conversation</button>
      )}
    </details>
  );
}
