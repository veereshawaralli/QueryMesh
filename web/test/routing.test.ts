import test from "node:test";
import assert from "node:assert/strict";
import { collection, missingTopic, savedScope } from "../app/routing.ts";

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
test("Guide coverage includes migrations and cursor pagination", () => {
  assert.equal(missingTopic("rollback database migration"), "");
  assert.equal(missingTopic("GraphQL cursor pagination"), "");
  assert.ok(missingTopic("GraphQL subscriptions"));
  assert.equal(collection("auto", "Python asyncio.run()"), "guides");
  assert.equal(collection("auto", "Python asyncio.run() docs"), "docs");
});
