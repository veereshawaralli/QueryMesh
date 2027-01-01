import Icon from "./icons";
import { useEffect, useState } from "react";
import Chat from "./chat";
import type { Reply, Result } from "./client";
import { similarities } from "./semantic";

type Passage = { text: string; index: number };

// Extract only whole sentences. Each one retains a pointer to the search hit.
export function usePassages(reply?: Reply) {
  const [result, setResult] = useState<{ reply: Reply; lines: Passage[] }>();
  useEffect(() => {
    if (!reply) {
      setResult(undefined);
      return;
    }
    const setLines = (lines: Passage[]) => setResult({ reply, lines });
    const controller = new AbortController();
    const candidates = reply.results.slice(0, 1).flatMap((d, index) =>
      d.snippet
        .split(/(?<=[.!?])\s+/)
        .filter((s) => s.length >= 14 && s.length <= 380 && /[.!?]$/.test(s))
        .slice(0, 3)
        .map((text) => ({ text, index })),
    );
    if (!candidates.length) {
      setLines([]);
      return;
    }
    const passages = candidates.map(
      ({ text, index }) => reply.results[index].api + " " + text.slice(0, 128),
    );
    similarities(reply.query, controller.signal, passages)
      .then((scores) => {
        const ranked = candidates
          .map((p, i) => ({ ...p, order: i, score: scores[i] }))
          .filter((p) => p.score >= 0.22)
          .sort((a, b) => b.score - a.score || a.index - b.index);
        const best = ranked.find((p) => p.index === 0);
        if (!best) {
          setLines([]);
          return;
        }
        const second = ranked.find(
          (p) =>
            p.index === 0 &&
            p.text !== best.text &&
            p.score >= best.score - 0.16,
        );
        setLines(
          second ? [best, second].sort((a, b) => a.order - b.order) : [best],
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setLines([]);
      });
    return () => controller.abort();
  }, [reply]);
  return result && result.reply === reply ? result.lines : null;
}

export default function Answer({
  reply,
  lines,
  open,
}: {
  reply: Reply;
  lines: Passage[] | null;
  open: (doc: Result) => void;
}) {
  if (!lines)
    return (
      <p className="summary" role="status">
        Finding supporting sentences with MiniLM…
      </p>
    );
  if (!lines.length)
    return (
      <p className="summary">
        No supported AI answer. Check the sources below.
      </p>
    );
  const first = reply.results[lines[0].index];
  return (
    <aside className="summary" aria-label="AI answer">
      <div className="answerTitle">
        <strong>
          <Icon name="sparkle" size={21} /> AI answer
        </strong>
        <small>Extracted from {first.api || first.title}</small>
      </div>
      <p>
        {lines.map((p) => p.text).join(" ")}{" "}
        <button
          onClick={() => open(first)}
          aria-label={"Read citation for " + first.title}
        >
          [1]
        </button>
      </p>
      <Chat
        key={first.id + reply.query}
        doc={first}
        query={reply.query}
        open={open}
      />
    </aside>
  );
}
