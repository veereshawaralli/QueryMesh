// Loaded as a blob inside an opaque sandbox. The worker only sees verified files.
self.onmessage = async ({ data: { files, code, input } }) => {
  const send = self.postMessage.bind(self);
  self.onmessage = null;
  const limit = 16000;
  let output = "";
  function write(line) {
    if (output.length <= limit) output += line.slice(0, limit + 1) + "\n";
  }
  function asset(url) {
    const name = new URL(url).pathname.split("/").pop();
    if (!Object.hasOwn(files, name)) throw new Error("Unavailable asset");
    return files[name];
  }
  const load = self.importScripts.bind(self);
  self.importScripts = (url) => load(URL.createObjectURL(asset(url)));
  self.fetch = async (url) => new Response(asset(url));
  let started = false;
  try {
    const indexURL = "https://runtime.invalid/";
    importScripts(indexURL + "pyodide.js");
    const py = await loadPyodide({
      indexURL,
      stdout: write,
      stderr: write,
      jsglobals: Object.create(null),
    });
    py.globals.set("_qm_input", input);
    py.runPython(
      "import io, sys\nsys.stdin = io.StringIO(_qm_input)\ndel _qm_input",
    );
    started = true;
    send({ state: "running" });
    const value = await py.runPythonAsync(code);
    value?.destroy?.();
    py.runPython("import sys\nsys.stdout.flush()\nsys.stderr.flush()");
    send({
      state: "done",
      output:
        output.length > limit
          ? output.slice(0, limit) + "\n… Output truncated"
          : output,
    });
  } catch (error) {
    const detail = String(error).replace(/^[\s\S]*?(?=  File "<exec>")/, "");
    send({
      state: "error",
      output: started
        ? (output + detail).slice(0, limit)
        : "Python could not start. Reload and try again.",
    });
  }
};
