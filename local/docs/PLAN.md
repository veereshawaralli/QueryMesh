# QueryMesh V2

Completed the next experiment with 60 local articles, a semantic cutoff, exact API handling and an additional evaluation set. See [current results](RESULTS.md). The plan below records the first release.

# QueryMesh build plan

**Goal** · Let a developer describe a problem, find the right API and see why an article ranked highly. The first release runs on a laptop with a Python backend and the Obsidian Luxury interface. The baseline is the public Coming Soon page at GitHub revision `68c15e1` and the V3 browser preview. All six original public-site files stay unchanged.

## Five phases

| Phase | Build | Acceptance check |
| --- | --- | --- |
| 1 · Search | Import Markdown and JSONL. Persist SQLite snapshots. Rank with custom BM25. | Compare hand-calculated scores, per-term contributions and full-sort results. Keep the previous index if a rebuild fails. |
| 2 · Interface | Connect the silver-wave home and vortex results page to FastAPI. | Search, inspect the score, open the source, copy a link and navigate by keyboard on desktop and mobile. |
| 3 · Distribution | Run three local workers behind a coordinator with one deadline. | Compare single and distributed results. Stop a worker, verify missing coverage, recover it and test a complete outage. |
| 4 · Semantic search | Add opt-in local MiniLM embeddings, FAISS and rank fusion. | Verify file checksums, cache reuse, missing-model behavior and the fusion calculation. |
| 5 · Evidence | Compare retrieval methods, profile the engine and test a fresh install. | Record ranking quality, latency, throughput, memory and limitations. Repeat the benchmark after tuning. |

## First release outcomes

1. The included 40 sample articles cover Python, Git, SQL and HTTP. The coroutine question ranks `asyncio.wait_for()` first. The ranking code and index live in `engine`.
2. The Next.js interface in `web` passed Chromium checks at widths of 320, 390, 768 and 1440 pixels. The ZIP includes the production export. The original SVG is unchanged.
3. All workers returned the same combined order and scores as a single process. With worker 1 offline the UI identified the missing shard. After restart the result recovered. A complete outage returned HTTP 503.
4. The optional model ran locally. On 26 answerable test questions, nDCG@10 rose from 0.857 for BM25 to 0.934 for hybrid. Hybrid also returned irrelevant suggestions for all four out-of-scope queries. Keyword search remains the default.
5. The full test suite passed 25 Python tests and two TypeScript tests. On 100,000 synthetic documents, the median p95 across three runs was 22.7 ms in a single process and 33.0 ms with three workers. This is a local keyword benchmark.

## Run and review

Extract `QueryMesh_Local.zip` and read `QueryMesh/START_HERE.md`. With Python 3.12 on Windows, use `Start_QueryMesh.cmd`. On Linux and macOS, create a virtual environment, install `requirements.txt` and run `python -m engine demo`. Visit [http://127.0.0.1:8000](http://127.0.0.1:8000).

The package contains `docs/ARCHITECTURE.md`, `docs/RESULTS.md`, `docs/INTERVIEW.md` and the raw measurements in `docs/runs`. The quick start was verified on Linux. The Windows launcher was not run on Windows.

## Next experiment

Collect a larger set of independent developer questions with true out-of-scope examples. Tune a no-answer rule on a development split, then measure false suggestions and missed answers on a separate test split. Keep the current starter collection and benchmark logs as a reproducible baseline.

This release runs locally. It makes no changes to GitHub, Vercel, DNS or the public site.
