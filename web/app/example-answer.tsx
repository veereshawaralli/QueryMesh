import { useEffect, useState, useRef } from "react";
import Icon from "./icons";
import { link, type Mode } from "./client";
import type { Entry } from "./saved";
import snapshot from "./snapshot.json";

const examples = [
  {
    id: "git-reset",
    question: "How do I undo my last Git commit and keep my changes?",
    explanation:
      "Move back one commit and keep edits staged. Use before pushing.",
  },
  {
    id: "csv",
    question: "How do I read CSV rows as dictionaries in Python?",
    explanation:
      "Import csv. DictReader uses the first row as keys for each row that follows.",
  },
  {
    id: "git-diff",
    question: "How do I review staged changes before a Git commit?",
    explanation:
      "Compare staged changes with your last commit. Unstaged edits stay hidden.",
  },
].map((example) => ({
  ...example,
  guide: snapshot.docs.find((d) => d.id === example.id)!,
}));

type Props = {
  scope: string;
  mode: Mode;
  run: (question: string, id: string) => void;
  copy: (code: string, label: string) => void;
  saved: Entry[];
  bookmark: (entry: Entry, exists: boolean) => void;
};

export default function ExampleAnswer({
  scope,
  mode,
  run,
  copy,
  saved,
  bookmark,
}: Props) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (paused) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const interval = setInterval(() => {
      if (
        document.hidden ||
        reduce.matches ||
        document.querySelector("dialog[open]") ||
        card.current?.matches(
          ":hover, :has(:focus-visible:not(.rotateToggle))",
        ) ||
        document.activeElement?.matches("input")
      )
        return;
      setIndex((i) => (i + 1) % examples.length);
    }, 10000);
    return () => clearInterval(interval);
  }, [paused]);

  const { id, question, guide, explanation } = examples[index];
  const entry = { q: question, href: link(question, mode, scope, id) };
  const marked = saved.some((item) => item.href === entry.href);
  const git = guide.topic.startsWith("Git");
  return (
    <aside ref={card} className="answerPreview" aria-label="Example answer">
      <div className="previewBar">
        <strong>
          <Icon name="sparkle" />
          Example answer
        </strong>
        <div
          role="group"
          aria-label="Choose an example"
          className="previewSteps"
        >
          {examples.map((example, i) => (
            <button
              key={example.id}
              aria-label={"Show example " + (i + 1)}
              title={example.question}
              aria-pressed={i === index}
              onClick={() => {
                setIndex(i);
                setPaused(true);
              }}
            />
          ))}
          <button
            className="rotateToggle"
            onClick={() => {
              setPaused(!paused);
            }}
            aria-label={paused ? "Play examples" : "Pause examples"}
          >
            <Icon name={paused ? "play" : "pause"} size={15} />
          </button>
        </div>
        <button
          className="savePreview"
          aria-pressed={marked}
          aria-label={marked ? "Remove saved example" : "Save example"}
          onClick={() => bookmark(entry, marked)}
        >
          <Icon name="bookmark" size={21} />
        </button>
      </div>
      <div key={id} className="previewBody">
        <h2>{question}</h2>
        <div className="previewCode">
          <div className="previewBar">
            <span>
              <Icon name="terminal" size={17} />
              {git ? "Terminal" : "Python"}
            </span>
            <button
              aria-label="Copy example code"
              title="Copy code"
              onClick={() => copy(guide.code, "Code")}
            >
              <Icon name="copy" size={18} />
            </button>
          </div>
          <code>
            {guide.code
              .split(/(\bgit\b|--\w+|\bcsv\.DictReader\b)/g)
              .map((part, i) => (i % 2 ? <span key={i}>{part}</span> : part))}
          </code>
        </div>
        <p>{explanation}</p>
      </div>
      <div className="previewBar previewBottom">
        <a href={guide.source} target="_blank" rel="noreferrer">
          <Icon name={git ? "git" : "docs"} size={17} />
          {git ? "Git" : "Python"} documentation{" "}
          <Icon name="external" size={15} />
        </a>
        <button onClick={() => run(question, id)}>
          Try this search <Icon name="arrow" size={18} />
        </button>
      </div>
    </aside>
  );
}
