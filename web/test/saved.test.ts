import assert from "node:assert/strict";
import test from "node:test";
import { recent, safe } from "../app/saved.ts";
test("bookmarks deduplicate and discard unsafe links", () => {
  const item = { q: "a", href: "/?q=a" };
  assert.deepEqual(recent([item], item, 2), [item]);
  assert.deepEqual(safe('[{"q":"x","href":"javascript:x"}]'), []);
  assert.deepEqual(safe("oops"), []);
  assert.equal(recent([item], { q: "z", href: "/?q=z" }, 1)[0].q, "z");
});
