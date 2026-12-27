# QueryMesh V2 · what changed

The demo now has 60 original sample articles. The 20 additions include Python text processing, project environments, Git branches, SQL pagination, running totals and HTTP redirects. The new articles have a local source view. They do not require external URLs.

## Search quality

The [expanded set](../evaluation/judgments.jsonl) contains 46 answerable questions and 16 outside the collection. I used it during development, including to inspect false rejections. Its numbers are diagnostics. All methods use the same articles and provisional judgments.

| Retrieval | nDCG@10 | MRR@10 | Correctly empty out of 16 |
| --- | ---: | ---: | ---: |
| Distinct term overlap | 0.8301 | 0.8243 | 7 |
| Keyword BM25 | 0.8681 | 0.8696 | 7 |
| Hybrid without the new rules | 0.9461 | 0.9420 | 0 |
| Hybrid with both rules | 0.9541 | 0.9529 | 14 |

For the first two metrics, only answerable queries count. Graded relevance uses gain 2^grade − 1 with log base two discount by rank plus one. The first grade at least two determines reciprocal rank. The per-query lists are saved for [raw fusion](runs/expanded-raw.json) and [V2](runs/expanded.json).

**Decision rule.** A [32-query development set](../evaluation/calibration.json) had a highest unrelated cosine of 0.2673 and a lowest answerable cosine of 0.4337. A midpoint threshold of 0.35 suppressed four useful answers in the expanded set. I moved the cutoff to a quarter of the gap above the unrelated maximum, rounded to 0.31, and protected exact API matches. A direct match like os.getenv now works even with a low similarity score. If-None-Match also wins over an article about regular expressions. The cutoff is specific to this sample and encoder. Recheck it on custom data.

**Separate check.** After choosing the rules I ran [20 further questions](../evaluation/check.json). Hybrid placed the intended article first for 10 of 10 answerable questions and withheld results for 8 of 10 unrelated questions. A GraphQL cursor question produced SQL pagination and a database migration rollback question produced Git reset. See [recorded outputs](runs/check.json). All judgments are project-authored and the sets are small. A useful next step is to collect real queries from other developers.

## Performance and verification

One [V2 keyword load test](runs/v2-load.json) generated 100,000 synthetic articles from the 60 templates. Four concurrent clients sent 20 warm-up requests then 200 measured queries per configuration, requesting ten results each. Single-process p95 was 15.683 ms and cluster p95 was 29.256 ms. Both returned identical ordered ID and score digests with zero errors and zero partial replies. This is a local synthetic workload, with no model inference in the timing.

25 Python tests and two frontend tests passed. The Next.js production build passed. Chromium exercised both new states on the three-worker server at widths 320, 390, 768 and 1440. A separate test stopped a worker, retried after recovery, then checked the outage message with all workers stopped. These checks ran on Linux. The Windows launcher has not been tested on Windows.

## Repeat from a fresh extraction

Follow [START_HERE](../START_HERE.md) to install Python 3.12 and prepare your virtual environment. Run these commands from the project root with that environment active.

    python -m pip install -r requirements-dev.txt -r requirements-hybrid.txt
    python -m engine index
    python -m engine vectors
    python -m pytest -q
    python -m tools.calibrate
    python -m tools.evaluate --raw --out raw.json
    python -m tools.evaluate --out current.json
    python -m tools.check
    python -m tools.bench --docs 100000 --out load.json

The original [V1 report](RESULTS_V1.md) and its logs concern the earlier 40-article corpus. Current commands use the new corpus.
