import { runPython } from "./python-runner.ts";

export type TestCase = {
  label: string;
  code: string;
  input: string;
  expected?: string;
};
export type CaseResult = {
  state:
    | "queued"
    | "loading"
    | "running"
    | "passed"
    | "failed"
    | "error"
    | "stopped"
    | "finished";
  output: string;
};
export type CustomCase = Pick<TestCase, "label" | "input"> & {
  expected: string;
};

// Only ignore the final line ending that print() normally adds. Spaces,
// extra blank lines and internal line breaks still matter.
export function sameOutput(actual: string, expected: string) {
  const normalize = (s: string) =>
    s.replaceAll("\r\n", "\n").replace(/\n$/, "");
  return normalize(actual) === normalize(expected);
}

export function testCases(
  original: TestCase[],
  sample: string,
  code: string,
  custom: CustomCase[],
) {
  // Standard-input cases can exercise an edited solution. A source variant
  // belongs only to the unmodified example that it was written for.
  const guide = original.flatMap((test) => {
    if (test.code === sample) return [{ ...test, code }];
    return code === sample ? [test] : [];
  });
  return [...guide, ...custom.map((t) => ({ ...t, code }))];
}

export function runCases(
  tests: TestCase[],
  update: (rows: CaseResult[]) => void,
  run = runPython,
) {
  const rows: CaseResult[] = tests.map(() => ({ state: "queued", output: "" }));
  let cancelled = false;
  let cancelCurrent: (() => void) | undefined;
  function next(i: number) {
    if (cancelled || i >= tests.length) return;
    const t = tests[i];
    cancelCurrent = run(t.code, t.input, ({ state, output }) => {
      if (cancelled || state === "idle") return;
      const status =
        state === "done"
          ? t.expected == null
            ? "finished"
            : sameOutput(output, t.expected)
              ? "passed"
              : "failed"
          : state;
      rows[i] = { state: status, output };
      update(rows.slice());
      if (state === "done" || state === "error") {
        cancelCurrent = undefined;
        // Avoid starting the next sandbox inside the preceding callback.
        queueMicrotask(() => next(i + 1));
      }
    });
  }
  next(0);
  return () => {
    cancelled = true;
    cancelCurrent?.();
  };
}
