# QueryMesh measurements

These are local measurements of the code in this build. The 40-article quality test and 100,000-document load test answer different questions.

## Which method found useful answers?

[Graded queries](../evaluation/judgments.jsonl) and [per-query rankings](runs/relevance.json) cover eight exact names, twelve paraphrases, six ambiguous queries and four out-of-scope questions. The judgments were written for this demo, separate from the development examples. They are provisional and have no independent human review. Unlisted documents count as irrelevant. A grade of 3 means a direct answer, 2 a useful alternative and 1 related material.

| Method | nDCG@10 | MRR@10 | Paraphrase nDCG@10 | Correct empty responses out of 4 |
| --- | ---: | ---: | ---: | ---: |
| Distinct term overlap | 0.8195 | 0.8173 | 0.6824 | 3 |
| BM25 | 0.8567 | 0.8782 | 0.7497 | 3 |
| BM25 + MiniLM with reciprocal rank fusion | 0.9338 | 0.9423 | 0.8828 | 0 |

nDCG uses gain `2^grade − 1` and discount `log2(rank + 1)`, divided by the ideal discounted gain. Reciprocal rank counts the first grade 2 or 3 in the first ten results. Means include the 26 answerable questions. The four questions with empty gold sets are counted separately because their ideal gain is zero.

- **Win.** For “How can I continue a file transfer after it was interrupted?” the HTTP Range article rose from third to first. For throttling concurrent calls the semaphore article moved from second to first.
- **Tie.** All three methods ranked the correct article first on the eight exact API queries.
- **Persistent error.** “Show people who never purchased anything” still ranked a Git article first. Hybrid brought the SQL NOT EXISTS example into second place.
- **Regression.** BM25 returned nothing for “rust borrow checker”. Hybrid put an unrelated Git bisect article first. Both methods returned irrelevant results for the CSS columns query.

Relative to BM25, hybrid improved nDCG on 8 answerable questions, tied on 18 and declined on 0. Its false suggestions on unrelated topics are the reason keyword remains the default. A useful next experiment is to collect more independent questions and calibrate when to abstain on a separate development set.

## How quickly did the API respond?

A 1,000-document [pilot](runs/pilot.json) preceded three paired runs of each configuration at 100,000 documents. The 40 sample articles were repeated with deterministic project and edition tags. This produces very high term overlap and a vocabulary of 1,770 terms. Results do not predict performance on 100,000 independent manuals or vector search.

The machine reported an Intel Xeon Platinum 8573C, nine visible logical CPUs, 9.73 GiB RAM and Linux x86-64. The runs used Python 3.12.16, FastAPI 0.141.1, Uvicorn 0.52.1, NumPy 2.3.5, HTTPX 0.28.1 and psutil 7.2.2. The SQLite file was 82,608,128 bytes. The median build time across the six large runs was about 5.54 seconds, including synthetic generation.

Each configuration used four concurrent clients sharing a connection pool, one timed first request, 20 warm-up requests and 200 measured requests. The measurements include localhost HTTP, JSON decoding and article lookup. The client requested ten keyword results with explanations disabled. Each run repeated ten queries evenly, including a term present in every document and one missing term. The exact mix is in the JSON logs. No measured request failed or returned partial coverage.

| Selector and layout | Start (s) | First request (ms) | p50 (ms) | p95 (ms) | Requests/s | RSS after (MiB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Heap, single | 0.705 | 45.59 | 24.92 | 57.69 | 126.92 | 141.34 |
| Heap, three workers | 1.164 | 25.20 | 27.24 | 41.90 | 136.32 | 325.47 |
| Optimized, single | 0.856 | 23.13 | 11.18 | 22.67 | 312.04 | 136.27 |
| Optimized, three workers | 1.388 | 20.32 | 25.87 | 32.99 | 150.62 | 325.88 |

Each cell is the median of three run-level values. CPU scheduling varied between runs. Optimized p95 ranged from 20.15 to 23.79 ms on one process and 32.88 to 53.00 ms on three workers. RSS sums the server processes, including the coordinator. Shared pages can be double counted. It is a point-in-time reading after load. Startup runs from launching processes to a successful health check. The OS file cache was not flushed. The 400 ms worker budget does not apply to single-process mode.

**Profile and change.** In the [original profile](runs/profile-before.txt) a Python generator converted every matching score to a tuple for the heap. Selection cost 0.405 of 0.432 seconds over 40 searches. NumPy now finds the threshold for large lists. The lowest stable IDs win boundary ties and a bounded heap orders the final candidates. The [new profile](runs/profile-after.txt) measured 0.007 seconds for selection and 0.030 seconds for the same retrieval workload. Profiling adds overhead, so use the HTTP table for latency.

All twelve measured sets of 200 responses produced the same ordered ID and score digest. The full relevance report was also byte-identical before and after optimization. On this machine single-process mode was fastest after the change. The extra HTTP requests and serialization are costs to weigh against worker isolation.

| Pair | Original | Optimized |
| --- | --- | --- |
| 1 | [before](runs/before.json) | [after](runs/after.json) |
| 2 | [before2](runs/before2.json) | [after2](runs/after2.json) |
| 3 | [before3](runs/before3.json) | [after3](runs/after3.json) |

## Reproduce

Use the Python environment from [START_HERE](../START_HERE.md) at the project root. The benchmark creates and removes its own temporary store. Run each large command three times with distinct output names. The original selector is available through the benchmark harness alone. The recorded environment set `OMP_NUM_THREADS=1` and `OPENBLAS_NUM_THREADS=1`.

```sh
python -m pip install -r requirements-dev.txt -r requirements-hybrid.txt
python -m engine --store .querymesh/review index
python -m engine --store .querymesh/review vectors
python -m tools.evaluate --store .querymesh/review --out evaluation-local.json
python -m tools.bench --docs 1000 --samples 50 --heap-only --out pilot-local.json
python -m tools.bench --docs 100000 --heap-only --out before-local.json
python -m tools.bench --docs 100000 --out after-local.json
python -m tools.profile --heap-only
python -m tools.profile
```

The real-model integration test looks in the default store. Run `python -m engine vectors` there before `python -m pytest -q` to include it. The optional model has a verified download path, and a second embedding run reused all 40 entries. Editing a single article caused one re-encode.

## Verification

The full Python suite passed 25 tests with hybrid enabled. Both TypeScript helper tests passed and the Next.js production export built successfully. Chromium exercised search, navigation, score details, sources, copying code and URLs, themes and empty results at widths of 320, 390, 768 and 1440 pixels. A separate phone-width test stopped a worker, retried after recovery and stopped all three. The ZIP's executable files were also tested in a fresh Python 3.12 virtual environment on Linux without the optional model packages. The Windows launcher is provided for convenience and was not executed on Windows.
