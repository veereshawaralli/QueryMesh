"use client";
import { useState, useEffect, useRef } from "react";
import { suggest } from "./suggest";
import snapshot from "./snapshot.json";
const guides = snapshot.docs.flatMap((d) => [d.api, d.title]);
import CosmicOrbit from "./cosmic-orbit";
import NightSky from "./night-sky";
import Library, { useAccount } from "./library";
import ExampleAnswer from "./example-answer";
import Dashboard from "./performance";
import type { Sample } from "./stats";
import Answer, { usePassages } from "./answer";
import Icon from "./icons";
import { get, link, pieces } from "./client";
import type { Mode, Reply, Result, Info } from "./client";

const cloud = [
  ["S3 object", "s3 GetObject", "globe"],
  ["Lambda", "lambda Invoke", "layers"],
  ["DynamoDB", "dynamodb PutItem", "docs"],
  ["S3 buckets", "s3 ListBuckets", "globe"],
] as const;
const library = [
  ["React", "React useState", "layers"],
  ["Docker", "Docker compose", "docs"],
  ["Java", "Java streams", "globe"],
  ["Kubernetes", "Kubernetes deployment", "layers"],
  ["Python", "Python asyncio", "clock"],
] as const;
const examples = [
  ["Async timeout", "How do I time out a coroutine?", "clock"],
  ["Git reset", "Undo my last Git commit but keep my changes", "git"],
  [
    "Resume file",
    "How can I continue a file transfer after it was interrupted?",
    "globe",
  ],
  ["SQL joins", "SQL joins to keep unmatched rows", "layers"],
] as const;

function Explain({ item }: { item: Result }) {
  const terms = Object.entries(item.terms).sort((a, b) => b[1] - a[1]);
  return (
    <details className="explain">
      <summary>
        <Icon name="info" size={17} /> Why this result?{" "}
        <Icon name="down" size={15} />
      </summary>
      {item.fusion ? (
        <>
          <p>
            Each list contributes 1 ÷ (60 + rank). Higher is better. The
            contributions sum to <b>{item.score.toFixed(6)}</b>.
          </p>
          {Object.entries(item.fusion).map(([method, c]) => (
            <div key={method}>
              {method === "keyword" ? "BM25" : "Cosine similarity"}{" "}
              {c.score.toFixed(4)} · rank {c.rank} → +{c.points.toFixed(6)}
            </div>
          ))}
        </>
      ) : (
        <p>
          Ranking score <b>{item.score.toFixed(4)}</b>.{" "}
          {item.semantic != null
            ? "Vector agreement " +
              Math.round(item.semantic * 100) +
              "% · semantic and term match."
            : "Includes text relevance and name matches."}
        </p>
      )}
      {item.inferred && (
        <p>
          Matched the requested action and service to {item.api}. This added 40
          points.
        </p>
      )}
      {terms.length > 0 && (
        <>
          <p>“{terms[0][0]}” contributed the most to the keyword score.</p>
          <div className="terms">
            {terms.map(([t, v]) => (
              <code key={t}>
                {t} +{v.toFixed(4)}
              </code>
            ))}
          </div>
        </>
      )}
    </details>
  );
}

function Code({ text }: { text: string }) {
  return (
    <code>
      {text
        .split(
          /(\b(?:await|async|with|SELECT|FROM|WHERE|JOIN|LEFT|ON|AS|GROUP|BY|AND|HAVING|def|for|in)\b|\b\d+\b|[\w.]+(?=\())/g,
        )
        .map((v, i) =>
          i % 2 ? (
            <span
              key={i}
              className={
                /^\d/.test(v)
                  ? "constant"
                  : text.includes(v + "(")
                    ? "fn"
                    : "keyword"
              }
            >
              {v}
            </span>
          ) : (
            v
          ),
        )}
    </code>
  );
}

export default function Home() {
  const [samples, setSamples] = useState<Sample[]>([]);
  const [scope, setScope] = useState("guides");
  const aws = scope === "aws",
    docs = scope === "docs";
  const [draft, setDraft] = useState(""),
    [query, setQuery] = useState("");
  const placeholder = docs
    ? "Search official documentation"
    : aws
      ? "Find an AWS operation or field"
      : "Describe your coding problem";
  const [cloudNames, setCloudNames] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [active, activate] = useState(-1);
  useEffect(() => {
    if (aws && !cloudNames.length)
      fetch("/operations.json")
        .then((r) => r.json())
        .then(setCloudNames)
        .catch(() => {});
  }, [aws, cloudNames.length]);
  const suggestions = editing
    ? suggest(
        draft,
        docs ? library.map((t) => t[1]) : aws ? cloudNames : guides,
      )
    : [];
  const [reply, setReply] = useState<Reply>(),
    [info, setInfo] = useState<Info>();
  const [selected, choose] = useState(0),
    [mode, setMode] = useState<Mode>("hybrid");
  const [light, setLight] = useState(false),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [reader, setReader] = useState<{
    title: string;
    body: string;
    code?: string;
    source: string;
  } | null>(null);
  const request = useRef<AbortController | null>(null),
    input = useRef<HTMLInputElement>(null);
  const sourceRequest = useRef<AbortController | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const manualCopy = useRef<HTMLDialogElement>(null);
  const copyField = useRef<HTMLTextAreaElement>(null);
  const item = reply?.results[selected];
  const answerReply =
    !docs && reply?.mode === "hybrid" && reply.results.length
      ? reply
      : undefined;
  const lines = usePassages(answerReply);
  const snippet = item?.snippet
    .split(/(?<=[.!?])\s+/)
    .filter(
      (sentence) =>
        sentence !== item.code &&
        !lines?.some(
          (line) => line.index === selected && line.text === sentence,
        ),
    )
    .join(" ");
  const home = !query;
  const searchHref = link(query, mode, scope);
  const accountState = useAccount(reply?.query || "", searchHref);
  const { saved, bookmark, history: previous, track } = accountState.shelf;
  const showRecent = home && editing && !draft && track;
  const recent = showRecent
    ? previous
        .filter(
          (e) =>
            (new URLSearchParams(e.href.slice(2)).get("scope") || "guides") ===
            scope,
        )
        .slice(0, 4)
    : [];
  const shortcuts = docs ? library : aws ? cloud : examples;
  const showShortcuts = !home && editing && !draft;
  const options = showRecent
    ? recent.map((entry) => entry.q)
    : showShortcuts
      ? shortcuts.map((entry) => entry[1])
      : suggestions;
  function showChoices() {
    if (!draft) setEditing(true);
  }
  function chooseOption(index: number) {
    const entry = recent[index];
    if (!entry) {
      run(options[index], mode);
      return;
    }
    const params = new URLSearchParams(entry.href.slice(2));
    run(
      params.get("q") || entry.q,
      params.get("mode") === "hybrid" ? "hybrid" : "keyword",
      true,
      scope,
      params.get("result") || "",
    );
  }
  const resultHref = link(query, mode, scope, item?.id);
  const savedResult = saved.some((entry) => entry.href === resultHref);
  const [target, setTarget] = useState("");
  const missingResult = !!target && !!reply && item?.id !== target;

  // On a shared link, reveal the matching row even in the short mobile list.
  useEffect(() => {
    if (target && item?.id === target) {
      document
        .getElementById("hit-" + selected)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [item, selected, target]);

  function selectResult(i: number) {
    const result = reply?.results[i];
    if (!result) return;
    choose(i);
    setTarget(result.id);
    history.replaceState(null, "", link(query, mode, scope, result.id));
  }

  function step(e: React.KeyboardEvent, from: number) {
    if (!reply?.results.length || !["ArrowUp", "ArrowDown"].includes(e.key))
      return;
    e.preventDefault();
    const i =
      from < 0
        ? e.key === "ArrowDown"
          ? 0
          : reply.results.length - 1
        : Math.max(
            0,
            Math.min(
              reply.results.length - 1,
              from + (e.key === "ArrowDown" ? 1 : -1),
            ),
          );
    selectResult(i);
    document.getElementById("hit-" + i)?.focus();
  }
  function run(
    text: string,
    next: Mode,
    save = true,
    reference = scope,
    resultId = "",
  ) {
    setScope(reference);
    setEditing(false);
    activate(-1);
    const q = text.trim().slice(0, 180);
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setMode(next);
    setDraft(q);
    setQuery(q);
    setError("");
    setReply(undefined);
    choose(0);
    setTarget(resultId);
    const href = link(q, next, reference, resultId);
    if (save && location.search !== href.slice(1))
      history.pushState(null, "", href);
    dialog.current?.close();
    manualCopy.current?.close();
    setBusy(!!q);
    if (!q) return;
    input.current?.blur();
    const began = performance.now();
    function record(data?: Reply) {
      const sample = {
        kind:
          reference === "aws"
            ? "AWS"
            : reference === "docs"
              ? "Docs"
              : "Guides",
        ms: performance.now() - began,
        failed: !data,
        partial: data?.complete === false,
        workers: data?.shard_ms,
      };
      setSamples((old) => [...old.slice(-49), sample]);
    }
    get<Reply>(
      "/search?" +
        new URLSearchParams({
          q,
          scope: reference,
          mode: next,
          k: "8",
          explain: "true",
        }),
      signal,
    )
      .then((data) => {
        if (!signal.aborted) {
          record(data);
          choose(
            Math.max(
              0,
              data.results.findIndex((r) => r.id === resultId),
            ),
          );
          setReply(data);
        }
      })
      .catch((e) => {
        if (!signal.aborted) {
          record();
          setError(e.message);
        }
      })
      .finally(() => {
        if (!signal.aborted) setBusy(false);
      });
  }
  useEffect(() => {
    const restore = () => {
      const url = new URL(location.href);
      run(
        url.searchParams.get("q") || "",
        !url.searchParams.has("q") || url.searchParams.get("mode") === "hybrid"
          ? "hybrid"
          : "keyword",
        false,
        url.searchParams.get("scope") === "aws"
          ? "aws"
          : url.searchParams.get("scope") === "docs"
            ? "docs"
            : "guides",
        url.searchParams.get("result") || "",
      );
    };
    function key(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        !document.querySelector("dialog[open]") &&
        document.activeElement !== input.current &&
        !e.metaKey &&
        !e.ctrlKey
      ) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    }
    setLight(localStorage.getItem("qm-theme") === "light");
    get<Info>("/health")
      .then(setInfo)
      .catch(() => setInfo(undefined));
    if (location.search) restore();
    window.addEventListener("popstate", restore);
    window.addEventListener("keydown", key);
    return () => {
      request.current?.abort();
      sourceRequest.current?.abort();
      window.removeEventListener("popstate", restore);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(""), 2200);
      return () => clearTimeout(t);
    }
  }, [notice]);

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(what + " copied");
    } catch {
      if (!copyField.current || !manualCopy.current) return;
      setNotice("");
      copyField.current.value = text;
      manualCopy.current.showModal();
      copyField.current.select();
    }
  }
  async function openSource(doc: Result) {
    sourceRequest.current?.abort();
    const ctrl = new AbortController();
    sourceRequest.current = ctrl;
    if (aws || docs) {
      setReader({ title: doc.title, body: doc.snippet, source: doc.source });
      dialog.current?.showModal();
      return;
    }
    setReader({ title: doc.title, body: "Loading…", source: "" });
    dialog.current?.showModal();
    try {
      const article = await get<{
        title: string;
        body: string;
        source: string;
      }>(
        "/source?" +
          new URLSearchParams({ id: doc.id, version: reply!.version }),
        ctrl.signal,
      );
      if (!ctrl.signal.aborted) setReader({ ...article, code: doc.code });
    } catch (e) {
      if (!ctrl.signal.aborted)
        setReader({
          title: "Could not load article",
          body: String(e),
          source: "",
        });
    }
  }
  return (
    <div
      className={"app " + (home ? "home" : "results") + (light ? " light" : "")}
    >
      <header className="nav shell">
        <a
          className="brand"
          href="/"
          aria-label="QueryMesh home"
          onClick={(e) => {
            e.preventDefault();
            run("", "hybrid", true, "guides");
          }}
        >
          <img src="/querymesh.svg" alt="" width="62" height="54" />
          <span>QueryMesh</span>
        </a>
        <nav aria-label="Resources">
          <button
            onClick={() => {
              setReader(null);
              dialog.current?.showModal();
            }}
          >
            <Icon name="docs" />
            Docs
          </button>
          <Dashboard rows={samples} />
          <a
            href="https://github.com/veereshawaralli/QueryMesh"
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub"
          >
            <Icon name="github" />
            <span>GitHub</span>
            <Icon name="external" size={14} />
          </a>
          <button
            className="theme"
            aria-label={light ? "Use dark theme" : "Use light theme"}
            onClick={() => {
              setLight(!light);
              localStorage.setItem("qm-theme", light ? "dark" : "light");
            }}
          >
            <Icon name={light ? "moon" : "sun"} size={23} />
          </button>
          <Library
            accountState={accountState}
            query={reply?.query || ""}
            href={searchHref}
            result={item && { q: item.title, href: resultHref }}
          />
        </nav>
      </header>
      <main className="shell">
        {!light && <NightSky />}
        <CosmicOrbit light={light} />
        <section className="intro">
          {home ? (
            <h1>
              Find the code.
              <br />
              <span>See the source.</span>
            </h1>
          ) : (
            <h1 className="sr-only">Search results for {query}</h1>
          )}
          <div className="searchControls">
            <div className="scope" role="group" aria-label="Collection">
              {home && <span className="scopeLead">Search</span>}
              {["guides", "aws", "docs"].map((ref) => (
                <button
                  key={String(ref)}
                  aria-pressed={ref === scope}
                  onClick={() => {
                    if (ref !== scope) {
                      run("", mode, true, ref);
                      if (home) setDraft(draft);
                    }
                  }}
                >
                  {!home && (
                    <Icon
                      name={
                        ref === "docs"
                          ? "globe"
                          : ref === "aws"
                            ? "layers"
                            : "docs"
                      }
                      size={17}
                    />
                  )}
                  {ref === "docs"
                    ? "Tech docs"
                    : ref === "aws"
                      ? "AWS reference"
                      : "Coding guides"}
                </button>
              ))}
            </div>
            {!home &&
              (info?.hybrid ? (
                <div className="tabs" role="group" aria-label="Search mode">
                  {(["keyword", "hybrid"] as Mode[]).map((m) => {
                    const label =
                      m === "keyword"
                        ? "Keyword"
                        : docs
                          ? "Hybrid"
                          : aws
                            ? "AI answer"
                            : "AI search";
                    return (
                      <button
                        key={m}
                        aria-label={label}
                        title={label}
                        aria-pressed={(reply?.mode ?? mode) === m}
                        onClick={() => run(draft.trim() || query, m)}
                      >
                        <Icon
                          name={m === "hybrid" ? "sparkle" : "search"}
                          size={16}
                        />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <span className="small">Keyword</span>
              ))}
          </div>
          <form
            className="input"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              run(draft, mode);
            }}
          >
            {home ? (
              <button
                className="aiSwitch"
                aria-pressed={mode === "hybrid"}
                type="button"
                aria-label="AI search"
                title="Toggle AI search"
                onClick={() =>
                  setMode(mode === "hybrid" ? "keyword" : "hybrid")
                }
              >
                <Icon
                  name={mode === "hybrid" ? "sparkle" : "search"}
                  size={24}
                />
              </button>
            ) : (
              <Icon
                name={(reply?.mode ?? mode) === "hybrid" ? "sparkle" : "search"}
                size={24}
              />
            )}
            {home && !draft && mode === "hybrid" && !editing && (
              <span aria-hidden="true" className="typedHint" key={scope}>
                {placeholder}
              </span>
            )}
            {!home && draft && (
              <span aria-hidden="true" className="queryMirror">
                {draft}
              </span>
            )}
            <input
              ref={input}
              type="text"
              aria-label="Search developer documents"
              value={draft}
              placeholder={
                mode === "keyword"
                  ? "Search keywords or API names"
                  : placeholder
              }
              onFocus={showChoices}
              onClick={showChoices}
              maxLength={180}
              autoComplete="off"
              spellCheck={false}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={!!options.length}
              aria-controls="choices"
              aria-activedescendant={
                active >= 0 ? "choice-" + active : undefined
              }
              onBlur={() => {
                setEditing(false);
                activate(-1);
              }}
              onChange={(e) => {
                setDraft(e.target.value);
                setEditing(true);
                activate(-1);
              }}
              onKeyDown={(e) => {
                if (options.length) {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setEditing(false);
                    activate(-1);
                    return;
                  }
                  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    activate(
                      e.key === "ArrowDown"
                        ? (active + 1) % options.length
                        : active <= 0
                          ? options.length - 1
                          : active - 1,
                    );
                    return;
                  }
                  if (e.key === "Enter" && options[active]) {
                    e.preventDefault();
                    chooseOption(active);
                    return;
                  }
                }
                if (draft === query) step(e, -1);
                if (e.key === "Escape") {
                  setDraft("");
                  input.current?.focus();
                }
              }}
            />
            {draft ? (
              <button
                type="button"
                aria-label="Clear query"
                onClick={() => {
                  setDraft("");
                  setEditing(true);
                  activate(-1);
                  input.current?.focus();
                }}
              >
                <Icon name="close" />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
            <button className="submit" type="submit" aria-label="Search">
              <Icon name={draft ? "arrow" : "search"} size={24} />
            </button>
            <div
              id="choices"
              role="listbox"
              aria-label="Suggestions"
              hidden={!options.length}
            >
              {options.map((text, i) => (
                <button
                  key={recent[i]?.href || text}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => chooseOption(i)}
                  id={"choice-" + i}
                  aria-selected={i === active}
                >
                  {showRecent && <span className="recentTag">Recent · </span>}
                  {showShortcuts && <span className="recentTag">Try · </span>}
                  {text}
                </button>
              ))}
            </div>
          </form>
          {home && (
            <div className="examples" key={scope}>
              <span>Try</span>
              {(docs
                ? library
                : aws
                  ? cloud
                  : [
                      examples[1],
                      examples[0],
                      ["S3 GetObject", "s3 GetObject", "layers"] as const,
                    ]
              )
                .slice(0, 3)
                .map(([name, text, icon]) => (
                  <button
                    key={name}
                    onClick={() =>
                      run(
                        text,
                        mode,
                        true,
                        text === "s3 GetObject" ? "aws" : scope,
                      )
                    }
                  >
                    <Icon name={icon} />
                    {name}
                  </button>
                ))}
            </div>
          )}
        </section>
        {home && (
          <ExampleAnswer
            mode={mode}
            saved={saved}
            bookmark={bookmark}
            copy={copy}
            run={(question, id) => run(question, mode, true, "guides", id)}
          />
        )}
        {!home && (
          <section className="panel" aria-label="Results" aria-busy={busy}>
            {busy ? (
              <p role="status" className="empty">
                {docs ? (
                  "Searching official documentation…"
                ) : aws ? (
                  "Searching three AWS reference shards…"
                ) : mode === "hybrid" ? (
                  <>
                    Searching with MiniLM… The first search loads a 23 MB model.{" "}
                    <button onClick={() => run(query, "keyword")}>
                      Use keywords now
                    </button>
                  </>
                ) : (
                  "Searching the index…"
                )}
              </p>
            ) : error ? (
              <div className="empty" role="alert">
                {error}{" "}
                <button onClick={() => run(query, mode, true, scope, target)}>
                  Retry
                </button>
              </div>
            ) : (
              reply && (
                <>
                  {missingResult && (
                    <p role="status" className="warning">
                      The linked result is missing from this search. Showing the
                      current matches.
                    </p>
                  )}
                  {!reply.complete && (
                    <div className="warning" role="alert">
                      Partial results · Responded {reply.responded.join(", ")} ·
                      Missing {reply.missing.join(", ")}{" "}
                      <button
                        onClick={() => run(query, mode, true, scope, target)}
                      >
                        Retry
                      </button>
                    </div>
                  )}
                  {reply.requested_mode !== reply.mode && (
                    <p className="warning">
                      AI model unavailable. Showing keyword results. Select AI
                      search to retry.
                    </p>
                  )}

                  <div className="bench">
                    <div className="list">
                      <div className="listhead">
                        <strong aria-live="polite">
                          <Icon name="layers" />
                          {reply.results.length}{" "}
                          {reply.results.length === 1 ? "result" : "results"}
                        </strong>
                        <button
                          onClick={() =>
                            copy(location.origin + searchHref, "Search link")
                          }
                          aria-label="Copy search link"
                          title="Copy search link"
                        >
                          <Icon name="link" size={18} />
                        </button>
                      </div>
                      <ol>
                        {reply.results.map((r, i) => (
                          <li key={r.id}>
                            <button
                              title={r.title}
                              id={"hit-" + i}
                              aria-pressed={i === selected}
                              onClick={() => selectResult(i)}
                              onKeyDown={(e) => step(e, i)}
                            >
                              <span className="num" aria-hidden="true">
                                {String(i + 1).padStart(2, "0")}
                              </span>
                              <span className="truncate">
                                {docs || aws ? r.title : r.api || r.title}
                              </span>
                              <Icon name="right" size={16} />
                            </button>
                          </li>
                        ))}
                      </ol>
                    </div>
                    <div
                      className={
                        selected === 0
                          ? "resultDetail"
                          : "resultDetail alternate"
                      }
                    >
                      {answerReply && (
                        <Answer
                          reply={answerReply}
                          lines={lines}
                          open={openSource}
                        />
                      )}
                      {item ? (
                        <article className="reader" key={item.id + reply.mode}>
                          <div className="row">
                            <div className="flex min-w-0 items-center gap-2">
                              <Icon name="docs" />
                              <span className="truncate">
                                {item.source
                                  ? new URL(item.source).hostname
                                  : item.topic}{" "}
                                {item.topic.includes("·") &&
                                  " / " + item.topic.split("·")[1]}
                              </span>
                            </div>
                            <div className="sourceActions">
                              {docs ? (
                                <a
                                  href={item.source}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  Open docs ↗
                                </a>
                              ) : (
                                <button onClick={() => openSource(item)}>
                                  View source <Icon name="external" size={16} />
                                </button>
                              )}
                              <button
                                title="Copy result link"
                                aria-label="Copy result link"
                                onClick={() =>
                                  copy(
                                    location.origin + resultHref,
                                    "Result link",
                                  )
                                }
                              >
                                <Icon name="link" size={18} />
                              </button>
                              <button
                                aria-label={
                                  savedResult ? "Unsave source" : "Save source"
                                }
                                title={
                                  savedResult ? "Unsave source" : "Save source"
                                }
                                aria-pressed={savedResult}
                                onClick={() =>
                                  bookmark(
                                    { q: item.title, href: resultHref },
                                    savedResult,
                                  )
                                }
                              >
                                <Icon name="bookmark" size={19} />
                              </button>
                            </div>
                          </div>
                          <h2>{item.title}</h2>
                          {snippet && (
                            <p className="snippet">
                              {pieces(snippet, reply.tokens).map(
                                ({ text, hit }, i) =>
                                  hit ? <mark key={i}>{text}</mark> : text,
                              )}
                            </p>
                          )}
                          {item.code && (
                            <div className="codebox">
                              <Icon name="terminal" size={18} />
                              <Code text={item.code} />
                              <button
                                aria-label="Copy code"
                                onClick={() => copy(item.code, "Code")}
                              >
                                <Icon name="copy" />
                              </button>
                            </div>
                          )}
                          <Explain item={item} />
                        </article>
                      ) : (
                        <div className="empty">
                          {reply.semantic_check?.abstained ? (
                            <div role="status">
                              <b>
                                No strong match
                                {reply.complete
                                  ? "."
                                  : " on the available shards."}
                              </b>
                              <p>
                                Try a specific API name or search the words
                                directly.
                              </p>
                              <button onClick={() => run(query, "keyword")}>
                                Try keyword search
                              </button>
                            </div>
                          ) : (
                            <>
                              <b>No matches found.</b> Try an API name or
                              another example.
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div
                    className="meta"
                    title={"Index version " + reply.version.slice(0, 7)}
                  >
                    <Icon name="clock" size={14} />
                    <span>
                      {reply.elapsed_ms.toFixed(1)} ms ·{" "}
                      {reply.cache && reply.cache !== "miss"
                        ? reply.cache + " cache · "
                        : ""}
                      {reply.responded.length + reply.missing.length > 1
                        ? "Shards " + reply.responded.join(", ")
                        : docs
                          ? "Documentation index"
                          : "Browser index"}
                    </span>
                  </div>
                </>
              )
            )}
          </section>
        )}
      </main>
      <div role="status" className="toast">
        {notice}
      </div>
      <dialog
        ref={manualCopy}
        aria-labelledby="copyTitle"
        onClick={(e) => {
          if (e.target === manualCopy.current) manualCopy.current.close();
        }}
      >
        <section>
          <div className="row">
            <strong id="copyTitle">Copy manually</strong>
            <button
              aria-label="Close copy dialog"
              onClick={() => manualCopy.current?.close()}
            >
              <Icon name="close" />
            </button>
          </div>
          <p>
            Automatic copying is unavailable. Copy the selected text using your
            device’s copy command.
          </p>
          <textarea
            className="copyField"
            aria-label="Text to copy"
            readOnly
            ref={copyField}
            rows={4}
            onFocus={(e) => e.currentTarget.select()}
          />
        </section>
      </dialog>
      <dialog
        ref={dialog}
        aria-labelledby="dialogTitle"
        onClose={() => sourceRequest.current?.abort()}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <section>
          <div className="row">
            <span>{reader ? "Indexed article" : "QueryMesh"}</span>
            <button aria-label="Close" onClick={() => dialog.current?.close()}>
              <Icon name="close" />
            </button>
          </div>
          <h2 id="dialogTitle">{reader ? reader.title : "Search guide"}</h2>
          {reader ? (
            <>
              <p className="whitespace-pre-wrap">{reader.body}</p>
              {reader.code && (
                <div className="codebox">
                  <Code text={reader.code} />
                </div>
              )}
              {reader.source && (
                <a href={reader.source} target="_blank" rel="noreferrer">
                  Open reference
                </a>
              )}
            </>
          ) : (
            <>
              <p>
                Press / to focus search. Try an API name such as
                asyncio.wait_for, a short question or one of the examples. Press
                Enter to search and use the up and down arrow keys to move
                through results.
              </p>
              <p>
                Select a result to see a passage. Open “Why this result?” for
                the scoring breakdown or “View source” for the full article. Use
                “Copy result link” to share the selected entry, or “Copy search
                link” to share the entire search. Both links include your query.
              </p>
              <p>
                Coding guides searches {info?.documents || 60} original articles
                in this browser. AWS reference searches 102,000 operations,
                types and fields. Tech docs searches official page titles and
                API names. AWS and Tech docs send your query to QueryMesh for
                ranking. In hybrid mode they combine keyword matches and latent
                vectors.
              </p>
              <p>
                Follow-ups use the built-in browser model where available, with
                matching source sentences as a fallback. Sign in with Google to
                enable private Drive sync for bookmarks. History sync is
                optional. Guest data stays in this browser.
              </p>
              <p>
                {info?.hybrid
                  ? "Coding guide AI search combines keyword scores and meaning with MiniLM. The first AI search downloads about 23 MB. Inference runs on your device. Select the AI button to toggle it, or choose Keyword in the results."
                  : "Search runs in this browser."}
              </p>
              <p>
                <a href="/api-docs.html">Developer API &amp; status ↗</a>
              </p>
              <a href="/ai/NOTICE.txt" target="_blank" rel="noreferrer">
                Model credits
              </a>
            </>
          )}
        </section>
      </dialog>
    </div>
  );
}
