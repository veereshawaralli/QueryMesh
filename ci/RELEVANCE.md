# Phase 25 search relevance

The [query set](../web/test/relevance.json) was fixed before changing the ranker. It covers how-to questions, API names, service operations and searches spanning several collections. The first 36 cases guided development. The remaining 12 were kept separate during tuning. These are project-authored examples with a small set of accepted results per question. The figures describe this sample only.

## Local browser results

| Set | Release | Relevant first | MRR@8 | Mean recall@8 |
| --- | --- | ---: | ---: | ---: |
| Development | 24 | 33/36 | 0.9398 | 95.37% |
| Development | 25 | 36/36 | 1.0000 | 100.00% |
| Check | 24 | 11/12 | 0.9167 | 88.89% |
| Check | 25 | 11/12 | 0.9444 | 100.00% |
| Combined | 24 | 44/48 | 0.9340 | 93.75% |
| Combined | 25 | 47/48 | 0.9861 | 100.00% |

A relevant first result is any listed target at rank 1. MRR@8 averages the reciprocal rank of the first listed target, counting a miss as zero. Recall@8 averages the proportion of each query's listed targets found in the eight displayed results. Guide IDs resolve to titles in the snapshot. References use their displayed titles, including service or feed. This evaluates result selection, not answer text or source content. Other valid results may be unlabelled.

The three first-place gains came from the development set. On the separate check set the top-one count stayed at 11 of 12. For “React use memo”, the hook `useMemo` moved into third place behind `use-memo` and `"use memo"`. Normalizing separators can conflate a hook, lint rule and directive. The weights were left unchanged after inspecting these results. For “Python JSON from S3 GetObject”, the guide moved down one position while the Python reference entered the top eight.

## Reproduce

Use Python 3.12, Node 24 and a Chromium browser. From the repository root, start the current snapshot using `python -m mesh.dev`. In a second terminal run:

```sh
(cd web && npm ci && npx playwright install chromium)
node web/test/relevance.cjs > phase25.jsonl
```

For the baseline, stop the first server and start a clean copy of [Phase 24](https://github.com/veereshawaralli/QueryMesh/commit/663fff3f5030b0bcbc12c14fb25318ebc1572aab) with the following commands from the current checkout.

```sh
git worktree add --detach ../querymesh-phase24 663fff3f5030b0bcbc12c14fb25318ebc1572aab
(cd ../querymesh-phase24 && python -m mesh.dev)
```

Run `node web/test/relevance.cjs > phase24.jsonl` from the Phase 25 checkout in the second terminal. The two versions share the same guide snapshot. Both runs use the committed browser build, MiniLM and the local three-shard reference service. The runner submits each query in All with hybrid search, checks collection availability and writes JSON lines plus a summary on stderr. Set `SPLIT=development` to run the development cases alone or `CHROME_BIN` to use an installed Chromium binary.

## Ranks by query

Ranks follow the order of the targets. A dash means the target was absent from the first eight results.

### Development

| Query | Accepted results | Phase 24 | Phase 25 |
| --- | --- | --- | --- |
| How do I time out a coroutine? | Set a timeout on a slow coroutine | 2 | 1 |
| How can I continue a file transfer after it was interrupted? | Resume a partial download | 1 | 1 |
| Undo my last Git commit but keep my changes | Undo the last Git commit but keep your changes | 1 | 1 |
| SQL joins to keep unmatched rows | Keep unmatched rows with a SQL left join | 1 | 1 |
| How do I read CSV rows as dictionaries in Python? | Read CSV columns by header name | 1 | 1 |
| Python parse JSON string | Parse JSON text into Python objects | 1 | 1 |
| How do I convert a Python dictionary to JSON? | Serialize a Python dictionary as JSON | 1 | 1 |
| Python remove duplicates but keep order | Remove duplicates while preserving input order | 1 | 1 |
| Remove duplicates from a JavaScript array | Remove duplicates from a JavaScript array | 1 | 1 |
| Git show staged changes | Review staged changes before committing | 1 | 1 |
| How to find second highest salary SQL | Find the second highest distinct salary in SQL | 1 | 1 |
| Python read a text file into a string | Read a UTF-8 text file into a string | 1 | 1 |
| Reverse a linked list | Reverse a singly linked list in Python | 1 | 1 |
| How do I design a rate limiter? | Design a rate limiter with a token bucket | 1 | 1 |
| Python deep copy nested lists | Deep copy a nested list in Python | 1 | 1 |
| Python environment variable fallback | Read an environment variable with a fallback | 1 | 1 |
| React useState | React · useState | 1 | 1 |
| React use effect | React · useEffect | — | 1 |
| Python csv.DictReader documentation | Python · csv.DictReader | 1 | 1 |
| Python logging | Python · logging | 1 | 1 |
| Python docs asyncio.wait_for | Python · asyncio.wait_for | 3 | 1 |
| Python json loads reference | Python · json.loads | 1 | 1 |
| Python docs collections Counter | Python · collections.Counter | 1 | 1 |
| Python pathlib.Path | Python · pathlib.Path | 1 | 1 |
| S3 GetObject | s3 · GetObject | 1 | 1 |
| upload a file to S3 | s3 · PutObject | 1 | 1 |
| DynamoDB put item | dynamodb · PutItem | 1 | 1 |
| s3 list buckets | s3 · ListBuckets | 1 | 1 |
| S3 get object | s3 · GetObject | 1 | 1 |
| How do I send a message to SQS? | sqs · SendMessage | 1 | 1 |
| How do I list EC2 instances? | ec2 · DescribeInstances | 1 | 1 |
| invoke a Lambda function | lambda · Invoke | 1 | 1 |
| boto3 s3 get_object | s3 · GetObject | 1 | 1 |
| S3 download file Python | s3 · GetObject | 1 | 1 |
| How to read a CSV from S3 in Python | Read CSV columns by header name / s3 · GetObject / Python · csv | 1, —, — | 2, 1, 3 |
| Python S3 GetObject csv.DictReader | s3 · GetObject / Python · csv.DictReader / Read CSV columns by header name | 2, 3, 1 | 1, 3, 2 |

### Check

| Query | Accepted results | Phase 24 | Phase 25 |
| --- | --- | --- | --- |
| Python merge two dictionaries | Merge two Python dictionaries | 1 | 1 |
| Temporarily save uncommitted work in git | Temporarily save unfinished work | 1 | 1 |
| Binary search sorted array | Binary search for a target in a sorted array | 1 | 1 |
| How do I build a FIFO queue in Python? | Implement a FIFO queue | 1 | 1 |
| Debounce a JavaScript search input | Debounce a JavaScript search input | 1 | 1 |
| Python docs for functools.lru_cache | Python · functools.lru_cache | 1 | 1 |
| React use memo | React · useMemo | — | 3 |
| Python threading.Thread | Python · threading.Thread | 1 | 1 |
| dynamodb get_item | dynamodb · GetItem | 1 | 1 |
| How to stop an EC2 instance | ec2 · StopInstances | 1 | 1 |
| s3 delete object | s3 · DeleteObject | 1 | 1 |
| Python JSON from S3 GetObject | s3 · GetObject / Parse JSON text into Python objects / Python · json | 1, 2, — | 1, 3, 4 |
