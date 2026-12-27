import test from "node:test";
import assert from "node:assert/strict";
import { link, pieces } from "../app/client.ts";
test("share search preserving identifiers", () => {
  const u = new URL(link("C++ & C#", "hybrid"), "http://localhost");
  assert.equal(u.searchParams.get("q"), "C++ & C#");
  assert.equal(u.searchParams.get("mode"), "hybrid");
  assert.equal(link(" ", "keyword"), "/");
});
test("highlights keep code and punctuation intact", () => {
  const s = "C++, <script> asyncio.wait_for() café";
  const parts = pieces(s, ["c++", "asyncio.wait_for", "café"]);
  assert.deepEqual(
    parts.filter((p) => p.hit).map((p) => p.text),
    ["C++", "asyncio.wait_for", "café"],
  );
  assert.equal(parts.map((p) => p.text).join(""), s);
});
