import Icon from "./icons";
import { useEffect, useState } from "react";
import Chat from "./chat";
import type { Reply, Result } from "./client";
import { similarities } from "./semantic";

import { type Passage, sentences, selectEvidence } from "./evidence";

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
    // A single-collection answer stays anchored to its original top hit.
    const candidates = sentences(
      reply.coverage ? reply.results : reply.results.slice(0, 1),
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
        if (!controller.signal.aborted)
          setLines(selectEvidence(candidates, scores));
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
  const citations = [...new Set(lines.map((p) => p.index))];
  return (
    <aside className="summary" aria-label="AI answer">
      <div className="answerTitle">
        <strong>
          <Icon name="sparkle" size={21} /> AI answer
        </strong>
        <small>
          {citations.length > 1
            ? "From 2 sources"
            : "Extracted from " + (first.api || first.title)}
        </small>
      </div>
      {citations.map((index, n) => {
        const source = reply.results[index];
        return (
          <p key={source.id}>
            {lines
              .filter((p) => p.index === index)
              .map((p) => p.text)
              .join(" ")}{" "}
            <button
              onClick={() => open(source)}
              aria-label={"Read citation for " + source.title}
            >
              [{n + 1}]{citations.length > 1 ? " " + source.api : ""}
            </button>
          </p>
        );
      })}
      <Chat
        key={first.id + reply.query}
        doc={first}
        query={reply.query}
        open={open}
      />
    </aside>
  );
}
