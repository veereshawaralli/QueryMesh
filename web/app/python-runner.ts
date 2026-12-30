const base = "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/";
const hashes = {
  "pyodide.js":
    "90so5tCKvl0xs9agU29IMKlAVzhfzFX7QO//YxQkRhJG58bBZrFN+2ZTRB026X5X",
  "pyodide.asm.js":
    "J3SxzZJh4tkb2bgoUc72zArF45FJ+ngsbiqNsmxqkkecNVpZ/bUHAM0JMp+YPVpx",
  "pyodide.asm.wasm":
    "wDap6JvXxf3C8g5beY3kd1xMIjAtw/oTKjTqGltdxc+B9VXnYyYBoM7hveNKilxM",
  "pyodide-lock.json":
    "1cFE0bj3+mm1a83kcqiWxoaBhrf6jPPJJORlx1TComnZ0WaHwE4znlohwPXL5tUL",
  "python_stdlib.zip":
    "VLeJs79hxVEBNt1hRU5Wo7VmBcyb4sdW564EJAvEWDin3Aa3QXLHm3E5mOg2GiFH",
};

let cached: Record<string, Blob> | undefined;
async function runtime(signal: AbortSignal) {
  if (cached) return cached;
  const entries = await Promise.all(
    Object.entries(hashes).map(async ([name, hash]) => {
      const response = await fetch(base + name, {
        signal,
        integrity: "sha384-" + hash,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!response.ok) throw Error();
      const type = name.endsWith(".js")
        ? "text/javascript"
        : name.endsWith(".wasm")
          ? "application/wasm"
          : response.headers.get("Content-Type") || "";
      return [name, new Blob([await response.blob()], { type })] as const;
    }),
  );
  cached = Object.fromEntries(entries);
  return cached;
}

// A constant document, never interpolated with the user's program or input.
// The worker inherits the frame's opaque origin and network restrictions.
const sandbox = `<!doctype html>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; connect-src 'none'">
<script>
addEventListener("message", event => {
  if(event.source !== parent || !event.ports[0]) return;
  const port = event.ports[0];
  const worker = new Worker(URL.createObjectURL(event.data.worker));
  worker.onmessage = e => port.postMessage(e.data);
  worker.onerror = () => port.postMessage({state:"error",output:"Python failed to start. Try reloading."});
  worker.postMessage(event.data.request);
  port.onmessage = () => worker.terminate();
}, {once:true});
</script>`;
export type RunState = {
  state: "idle" | "loading" | "running" | "done" | "error" | "stopped";
  output: string;
};

export function runPython(
  code: string,
  input: string,
  update: (result: RunState) => void,
) {
  const frame = document.createElement("iframe");
  const { port1, port2 } = new MessageChannel();
  const controller = new AbortController();
  const { signal } = controller;
  let timer = window.setTimeout(
    () => finish("error", "Python took too long to load. Please retry."),
    60000,
  );
  function stop() {
    controller.abort();
    clearTimeout(timer);
    port1.postMessage("stop");
    port1.close();
    frame.remove();
  }
  function finish(state: RunState["state"], output: string) {
    if (signal.aborted) return;
    stop();
    update({ state, output });
  }
  port1.onmessage = ({ data }) => {
    if (signal.aborted) return;
    if (data?.state === "running") {
      clearTimeout(timer);
      timer = window.setTimeout(
        () =>
          finish(
            "error",
            "Stopped after 5 seconds. Check your loops or try a smaller input.",
          ),
        5000,
      );
      update({ state: "running", output: "" });
    } else if (
      (data?.state === "done" || data?.state === "error") &&
      typeof data.output === "string"
    ) {
      finish(data.state, data.output.slice(0, 16100));
    }
  };
  update({
    state: "loading",
    output: cached ? "Starting Python…" : "Loading Python for the first run…",
  });
  const script = fetch("/python-worker.js", { signal }).then(async (r) => {
    if (!r.ok) throw Error();
    return new Blob([await r.text()], { type: "text/javascript" });
  });
  Promise.all([runtime(signal), script])
    .then(([files, worker]) => {
      if (signal.aborted) return;
      frame.hidden = true;
      frame.title = "Python sandbox";
      frame.sandbox.add("allow-scripts");
      frame.srcdoc = sandbox;
      frame.onload = () => {
        if (!signal.aborted)
          frame.contentWindow?.postMessage(
            { worker, request: { files, code, input } },
            "*",
            [port2],
          );
      };
      document.body.append(frame);
    })
    .catch(() =>
      finish(
        "error",
        "Couldn’t load Python. Check your connection to cdn.jsdelivr.net and try again.",
      ),
    );
  return stop;
}
