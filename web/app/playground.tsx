import { useEffect, useRef, useState } from "react";
import Icon from "./icons";
import PanelHeader from "./panel-header";
import { pythonExample } from "./python-examples";
import { runPython, type RunState } from "./python-runner";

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
  return sample ? <Editor sample={sample} title={title} /> : null;
}

function Editor({
  sample,
  title,
}: {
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
  const busy = result.state === "loading" || result.state === "running";
  useEffect(() => () => stop.current?.(), []);
  function cancel() {
    stop.current?.();
    stop.current = undefined;
    if (busy) setResult({ state: "stopped", output: "" });
  }
  function run() {
    if (!busy && code.trim())
      stop.current = runPython(code, input, (r) => {
        setResult(r);
        if (r.state === "done" || r.state === "error") stop.current = undefined;
      });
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
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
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
          <div className="labGrid">
            <label className="labCode">
              Python code
              <textarea
                value={code}
                readOnly={busy}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                wrap="off"
                onChange={(e) => {
                  setCode(e.target.value);
                  setResult(initial);
                }}
              />
            </label>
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
                }}
              />
            </label>
            <div className="labOutput">
              Output
              <pre role="status" data-state={result.state}>
                {result.output || messages[result.state]}
              </pre>
            </div>
          </div>
          <div className="labBar">
            <span>Runs locally · 5s limit</span>
            <button
              disabled={busy}
              onClick={() => {
                setCode(sample.code);
                setInput(sample.input);
                setResult(initial);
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
