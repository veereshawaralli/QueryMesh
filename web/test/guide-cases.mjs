// Check the assistant's expected answers in the same Python version as the
// playground. Each case gets a fresh namespace and isolated temporary files.
import assert from "node:assert/strict";
import { loadPyodide } from "pyodide";
import { guideTests } from "../app/guide-review.ts";
import { pythonExample } from "../app/python-examples.ts";
import data from "../app/snapshot.json" with { type: "json" };

const py = await loadPyodide({ jsglobals: Object.create(null) });
let count = 0;
for (const { id, code } of data.docs) {
  const sample = pythonExample(id, code);
  if (!sample) continue;
  for (const t of guideTests(id, sample.code)) {
    const globals = py.runPython("dict()");
    try {
      globals.set("_input", t.input);
      py.runPython(
        `import io, os, sys, tempfile
_scratch = tempfile.TemporaryDirectory()
_cwd = os.getcwd()
os.chdir(_scratch.name)
sys.stdin = io.StringIO(_input)
sys.stdout = io.StringIO()`,
        { globals },
      );
      await py.runPythonAsync(t.code, { globals });
      const actual = py
        .runPython("sys.stdout.getvalue()", { globals })
        .trimEnd();
      assert.equal(actual, t.expected, id + " / " + t.label);
      count++;
    } finally {
      py.runPython(
        `sys.stdin, sys.stdout = sys.__stdin__, sys.__stdout__
os.chdir(_cwd)
_scratch.cleanup()`,
        { globals },
      );
      globals.destroy();
    }
  }
}
assert.equal(count, 55);
console.log("Verified all 55 assistant test cases in Pyodide");
