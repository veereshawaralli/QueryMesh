import test from "node:test";
import assert from "node:assert/strict";
import { collection, missingTopic, savedScope } from "../app/routing.ts";
import { quickGuides } from "../app/quick-guides.ts";

test("Auto chooses one collection without sending a probe query", () => {
  for (const [expected, queries] of Object.entries({
    guides: [
      "Python async timeout",
      "Reverse linked list",
      "git reset",
      "Python sort by lambda",
      "SQL left join",
      "JavaScript",
      "backup my account",
      "asyncio.wait_for()",
    ],
    docs: [
      "React useState",
      "useEffect",
      "Docker compose",
      "kubectl get pods",
      "Java streams",
      "Python pathlib.Path",
      "Python asyncio docs",
    ],
    aws: [
      "Upload file to S3",
      "GetObject",
      "dynamodb PutItem",
      "invoke lambda",
      "EC2 describe instances",
      "s3 GetObejct",
      "acm ListCertificates",
      "Python boto3 S3",
    ],
  }))
    for (const q of queries) assert.equal(collection("auto", q), expected, q);
});
test("Explicit collections and old guide links override detection", () => {
  for (const scope of ["guides", "docs", "aws"]) {
    assert.equal(collection(scope, "React useState"), scope);
    assert.equal(savedScope(new URLSearchParams({ scope })), scope);
  }
  assert.equal(savedScope(new URLSearchParams()), "auto");
  assert.equal(savedScope(new URLSearchParams("q=S3")), "guides");
  assert.equal(savedScope(new URLSearchParams("q=S3&scope=unknown")), "guides");
  assert.equal(savedScope(new URLSearchParams("q=S3&scope=auto")), "auto");
});
test("Recognize specific new guides and abstain on known gaps", () => {
  const match = (q: string) => quickGuides.find((d) => d.matches(q))?.id;
  for (const g of quickGuides) {
    assert.equal(match(g.api), g.id);
    assert.equal(match(g.title), g.id);
  }
  assert.equal(match("reverse a singly linked list"), "reverse-linked-list");
  assert.equal(
    match("How do I resolve merge conflicts in git?"),
    "git-merge-conflict",
  );
  assert.equal(
    match("How can I convert a string to an integer in Python?"),
    "python-int",
  );
  for (const q of [
    "reverse a string",
    "abort a git merge conflict",
    "Python integer to string",
    "reverse a doubly linked list",
  ])
    assert.equal(match(q), undefined);
  assert.equal(
    missingTopic("rollback database migration"),
    "database migrations",
  );
  assert.equal(missingTopic("GraphQL cursor pagination"), "GraphQL");
  assert.equal(missingTopic("SQL pagination"), "");
});
