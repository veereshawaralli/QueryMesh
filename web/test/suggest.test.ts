import test from "node:test";
import assert from "node:assert/strict";
import {
  complete,
  guideIndex,
  awsIndex,
  docsIndex,
  hintSource,
} from "../app/suggest.ts";
import snapshot from "../app/snapshot.json" with { type: "json" };
import names from "../public/doc-names.json" with { type: "json" };
import operations from "../public/operations.json" with { type: "json" };

const guides = guideIndex(snapshot.docs);
const aws = awsIndex(operations);
const docs = docsIndex(names);
test("prioritize prefixes and cap unique guides", () => {
  assert.equal(complete("git re", guides)[0].text, "git reset --soft");
  const matches = complete("git", guides);
  assert.equal(matches.length, 5);
  assert.equal(new Set(matches.map((m) => m.text)).size, 5);
  assert.equal(
    complete("asyncio.wait_fo", guides)[0].text,
    "asyncio.wait_for()",
  );
});
test("correct common mistakes, including transposed letters", () => {
  for (const q of ["git stahs", "git stsh", "git stassh", "git stesh"]) {
    const [match] = complete(q, guides);
    assert.equal(match.text, "git stash");
    assert.ok(match.corrected);
  }
  assert.equal(complete("GetObejct", aws)[0].text, "s3 GetObject");
  assert.equal(complete("binary serach", guides)[0].text, "binary_search()");
  assert.equal(complete("ReAct useSttae", docs)[0].text, "React useState");
});
test("respect language and match words out of order", () => {
  for (const [input, expected, label] of [
    ["js dup", "Remove duplicates from a JavaScript array", "JavaScript"],
    ["py dup", "Remove duplicates while preserving input order", "Python"],
    ["dsa two", "two_sum()", "DSA"],
    ["how do I reset git", "git reset --soft", "Git"],
    [
      "SQL second salary",
      "Find the second highest distinct salary in SQL",
      "SQL",
    ],
  ]) {
    const [top] = complete(input, guides);
    assert.equal(top.text, expected, input);
    assert.equal(top.label, label);
    assert.equal(top.corrected, false);
  }
});
test("use the real reference dictionaries and keep manual collections separate", () => {
  assert.equal(complete("s3 get obj", aws)[0].text, "s3 GetObject");
  assert.equal(complete("s3 upload file", aws)[0].text, "s3 PutObject");
  assert.equal(complete("useSta", docs)[0].text, "React useState");
  assert.equal(complete("React useEff", docs)[0].text, "React useEffect");
  assert.match(complete("k8s depl", docs)[0].text, /^Kubernetes .*deployment/);
  assert.equal(hintSource("auto", "guides", "useSta"), "docs");
  assert.equal(hintSource("guides", "guides", "useSta"), "guides");
  assert.equal(hintSource("auto", "guides", "getObejct"), "aws");
  assert.deepEqual(complete("React useEff", guides), []);
});
test("no unrelated, empty or excessive suggestions", () => {
  for (const q of ["xyz", " ", "a", "how do i", "!?", "z".repeat(180)])
    assert.deepEqual(complete(q, guides), []);
});
