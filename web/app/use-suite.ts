import { useEffect, useRef, useState } from "react";
import {
  runCases,
  type CaseResult,
  type CustomCase,
  type TestCase,
} from "./test-suite";

export function useSuite() {
  const [custom, setCustom] = useState<CustomCase[]>([]);
  const [rows, setRows] = useState<CaseResult[]>([]);
  const active = useRef<() => void>(undefined);
  const counter = useRef(0);
  const busy = rows.some((r) =>
    ["loading", "running", "queued"].includes(r.state),
  );
  useEffect(() => () => active.current?.(), []);
  function stop() {
    active.current?.();
    active.current = undefined;
    setRows((old) =>
      old.map((r) =>
        ["loading", "running", "queued"].includes(r.state)
          ? { state: "stopped", output: "" }
          : r,
      ),
    );
  }
  function clear() {
    active.current?.();
    active.current = undefined;
    setRows([]);
  }
  function start(tests: TestCase[]) {
    if (!tests.length || busy) return;
    active.current = runCases(tests, setRows);
  }
  function add(input: string, expected: string) {
    clear();
    const label = "Custom " + ++counter.current;
    setCustom((items) => [...items, { label, input, expected }]);
  }
  function remove(label: string) {
    clear();
    setCustom((items) => items.filter((t) => t.label !== label));
  }
  return { custom, rows, busy, stop, clear, start, add, remove };
}
export type Suite = ReturnType<typeof useSuite>;
