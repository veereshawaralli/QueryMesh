import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { sameOutput, type TestCase } from "./test-suite";
import { useSuite } from "./use-suite";
import type { Action } from "./python-review";
import Icon from "./icons";
import PanelHeader from "./panel-header";
import { pythonExample } from "./python-examples";
import { runPython, type RunState } from "./python-runner";

const CodeAssistant = dynamic(() => import("./code-assistant"), {
  loading: () => <div className="coach">Opening assistant…</div>,
});
const initial: RunState = { state: "idle", output: "" };
const messages = {
  idle: "Run the code to see its output.",
  loading: "Starting Python…",
  running: "Running…",
  stopped: "Run stopped.",
  done: "Finished with no output.",
  error: "Run failed.",
};

export default function Playground({
  id,
  snippet,
  title,
}: {
  id: string;
  snippet: string;
  title: string;
}) {
  const sample = pythonExample(id, snippet);
  return sample ? <Editor id={id} sample={sample} title={title} /> : null;
}

function Editor({
  id,
  sample,
  title,
}: {
  id: string;
  sample: { code: string; input: string };
  title: string;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) modal.current?.showModal();
  }, [open]);
  const stop = useRef<() => void>(undefined);
  const [code, setCode] = useState(sample.code);
  const [input, setInput] = useState(sample.input);
  const [result, setResult] = useState(initial);
  const [assistant, showAssistant] = useState<Action | null>(null);
  const suite = useSuite();
  const [test, setTest] = useState<TestCase>();
  const editor = useRef<HTMLTextAreaElement>(null);
  function select(line: number) {
    const area = editor.current;
    if (!area) return;
    const lines = code.split("\n");
    if (!lines[line - 1]) return;
    const pos = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0);
    area.focus();
    area.setSelectionRange(pos, pos + lines[line - 1].length);
    area.scrollTop = Math.max(
      0,
      (line - 3) * parseFloat(getComputedStyle(area).lineHeight),
    );
  }
  function load(t: TestCase) {
    suite.clear();
    setTest(t);
    setCode(t.code);
    setInput(t.input);
    setResult(initial);
    showAssistant(null);
  }
  const busy =
    suite.busy || result.state === "loading" || result.state === "running";
  useEffect(() => () => stop.current?.(), []);
  function cancel() {
    if (suite.busy) {
      suite.stop();
      return;
    }
    stop.current?.();
    stop.current = undefined;
    if (busy) setResult({ state: "stopped", output: "" });
  }
  function run() {
    if (!busy && code.trim()) {
      showAssistant(null);
      stop.current = runPython(code, input, (r) => {
        setResult(r);
        if (r.state === "done" || r.state === "error") stop.current = undefined;
      });
    }
  }
  return (
    <>
      <button
        className="openPython"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <Icon name="play" size={15} />
        Try in Python
      </button>
      {open && (
        <dialog
          ref={modal}
          className="workspacePanel pythonLab"
          aria-labelledby="pythonTitle"
          onClose={() => {
            cancel();
            setOpen(false);
          }}
          onKeyDown={(e) => {
            if (
              (e.metaKey || e.ctrlKey) &&
              e.key === "Enter" &&
              !(e.target as HTMLElement).closest("form")
            ) {
              e.preventDefault();
              run();
            }
          }}
        >
          <PanelHeader
            icon="terminal"
            label="Python playground"
            title={title}
            id="pythonTitle"
            closeLabel="Close playground"
            close={() => modal.current?.close()}
          />
          <div className="labSwitch" role="group" aria-label="Playground view">
            <button
              disabled={suite.busy}
              aria-pressed={!assistant}
              onClick={() => showAssistant(null)}
            >
              <Icon name="terminal" size={16} />
              Input &amp; output
            </button>
            <button
              disabled={busy}
              aria-pressed={!!assistant}
              onClick={() =>
                showAssistant(
                  assistant ??
                    (result.state === "error" ? "Errors" : "Explain"),
                )
              }
            >
              <Icon name="sparkle" size={16} />
              Code assistant
            </button>
          </div>
          <div className={"labGrid" + (assistant ? " reviewing" : "")}>
            <label className="labCode">
              Python code
              <textarea
                ref={editor}
                value={code}
                readOnly={busy}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                wrap="off"
                onChange={(e) => {
                  setCode(e.target.value);
                  setResult(initial);
                  setTest(undefined);
                  suite.clear();
                }}
              />
            </label>
            {assistant ? (
              <CodeAssistant
                suite={suite}
                id={id}
                title={title}
                initial={assistant}
                select={select}
                load={load}
                code={code}
                input={input}
                sample={sample.code}
                result={result}
              />
            ) : (
              <>
                <label>
                  Input <span>One line per input()</span>
                  <textarea
                    value={input}
                    readOnly={busy}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    placeholder="Optional"
                    onChange={(e) => {
                      setInput(e.target.value);
                      setResult(initial);
                      setTest(undefined);
                      suite.clear();
                    }}
                  />
                </label>
                <div className="labOutput">
                  <div className="labOutputTitle">
                    Output
                    {result.state === "error" ? (
                      <button
                        className="labLink"
                        onClick={() => showAssistant("Errors")}
                      >
                        Explain error
                      </button>
                    ) : test?.expected != null ? (
                      <span>
                        {result.state === "done"
                          ? sameOutput(result.output, test.expected)
                            ? "Test passed"
                            : "Test failed"
                          : test.label}
                      </span>
                    ) : null}
                  </div>
                  <pre role="status" data-state={result.state}>
                    {test?.expected != null &&
                    (result.state === "idle" ||
                      (result.state === "done" &&
                        !sameOutput(result.output, test.expected)))
                      ? "Expected " + test.expected + "\n\n"
                      : ""}
                    {result.output || messages[result.state]}
                  </pre>
                </div>
              </>
            )}
          </div>
          <div className="labBar">
            <span>Runs locally · 5s limit</span>
            <button
              disabled={busy}
              onClick={() => {
                showAssistant(null);
                setCode(sample.code);
                setInput(sample.input);
                setResult(initial);
                setTest(undefined);
                suite.clear();
              }}
            >
              Reset
            </button>
            <button
              className="labRun"
              disabled={!busy && !code.trim()}
              onClick={busy ? cancel : run}
              title={busy ? "Stop" : "Ctrl / ⌘ + Enter"}
            >
              {busy ? (
                <>
                  <span aria-hidden="true">■</span> Stop
                </>
              ) : (
                <>
                  <Icon name="play" size={16} />
                  Run
                </>
              )}
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
