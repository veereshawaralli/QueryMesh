# Search quality on unseen questions

The Phase 29 build ran in Chromium with All and AI search, three local workers, the technical directory and the local MiniLM model. These 32 project-authored queries were kept out of Phase 25 tuning. Labels were set before this run. This is a small regression set, not an estimate of live user satisfaction.

| Measure | Value |
| --- | ---: |
| nDCG@8 | 0.8790 |
| MRR@8 | 0.9479 |
| Mean recall@8 | 83.33% |
| At least one labelled result first | 22/24 |
| Unrelated questions with any result | 2/8 |

The [judgments](../web/test/quality.json) assign 3 to a direct answer, 2 to useful supporting material and 1 to related context. Unlisted results receive zero. The first 24 questions contribute to ranking metrics. Discounted gain uses (2^grade − 1) / log2(rank + 1), divided by the gain of the ideal ordering. MRR uses the first positive grade and recall counts distinct labelled targets. Each question has equal weight. A repeated title gets credit once. The last eight questions have no expected match. A single returned result counts as a false match on those questions.

To reproduce the original scores, run `python -m mesh.dev` on the [Phase 29 build](https://github.com/veereshawaralli/QueryMesh/commit/3632f7e90af4c67bd62ffe83479a352cadfabe61). For subsequent comparisons serve the release under test instead. From the Phase 30 checkout with Node 24 and the README browser dependencies installed run `node web/test/relevance.cjs --quality`. Each output line includes the full displayed ranking. Missing collections or a model fallback invalidate a run. The question set is public now, so use fresh questions for future tuning checks.

| Query | First result | Target ranks in judgment order |
| --- | --- | --- |
| How can I run several coroutines together? | Run coroutines concurrently and keep input order | 1, —, — |
| How do I keep an asyncio task alive when its caller is cancelled? | Protect a task from caller cancellation | 1, — |
| Count occurrences of words in a list in Python | Count frequencies in a sequence | 1, — |
| How can I cache repeated function calls? | Cache repeated function calls | 1, — |
| What does HTTP 429 mean? | Handle HTTP 429 and respect Retry-After | 1, — |
| Use HTTP redirect without changing POST to GET | Redirect a POST without changing the method | 1 |
| Pick a single commit from another git branch | Apply a single commit from another branch | 1 |
| Which commit introduced a bug in Git? | Locate the commit that introduced a regression | 1, 7 |
| SQL replace NULL with a default value | Replace SQL NULL values with defaults | 1, 5 |
| SQL rank rows inside each department | Find the second highest distinct salary in SQL | 4 |
| How to detect a cycle in a linked list | Detect a cycle in a linked list | 1 |
| Find maximum sum contiguous subarray | Maximum subarray sum with Kadane’s algorithm | 1 |
| Collect successful and failed promises in JavaScript | Collect successful and failed JavaScript promises | 1, 2 |
| Design safe retries with exponential backoff and jitter | Retry transient failures with exponential backoff and jitter | 1, 5 |
| React useReducer reference | React · useReducer | 1 |
| Python docs itertools.chain | Python · itertools.chain | 1, 3 |
| Python documentation for asyncio.Semaphore | Python · asyncio.Semaphore | 1, 2 |
| Python pathlib.Path.read_text example | Python · pathlib.Path.read_text | —, 1 |
| DynamoDB delete item by key | dynamodb · DeleteItem | 1 |
| Create an SQS queue | sqs · CreateQueue | 1 |
| Get my AWS caller identity using STS | sts · GetCallerIdentityResponse | 2 |
| S3 head_object metadata | s3 · HeadObject | 1, — |
| Read a JSON file from S3 using Python | s3 · GetObject | 1, 2, — |
| S3 PutObject and Python json.dumps | s3 · PutObject | 1, 2, 3 |
| What is the weather in Bengaluru tonight? | None | Correct abstention |
| Which cinema has tickets for tomorrow? | None | Correct abstention |
| How to bake a chocolate birthday cake | None | Correct abstention |
| Who won the last cricket world cup? | None | Correct abstention |
| What is my bank balance today? | Calculate a cumulative total in SQL | False match |
| Best hiking trails in the Himalayas | None | Correct abstention |
| Translate good morning into Kannada | translate · ParallelDataDataLocation | False match |
| blorptastic zzzxyzzy | None | Correct abstention |
