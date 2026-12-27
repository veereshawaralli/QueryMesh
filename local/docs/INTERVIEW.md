# Two-minute QueryMesh walkthrough

## Opening · 20 seconds

I built QueryMesh for the moment when I know what I want my code to do but cannot remember the function name. I can type “How do I stop waiting for a slow coroutine?” and see `asyncio.wait_for()`, a short example and the source. I can also inspect exactly why it ranked above a socket timeout.

## Ranking · 35 seconds

I wrote the tokenizer and the BM25 ranker in Python. SQLite stores immutable snapshots of documents, posting lists and global statistics. When searching, I add the contributions of each matched term. Rare terms count more, repeated mentions have diminishing returns and article length matters. I verified the score manually on two tiny articles, then compared ranked results with a full-sort reference. A stable document ID breaks ties.

## Distribution · 25 seconds

I split documents across three local processes by a stable hash. Each shard uses the same collection statistics. The coordinator requests candidates concurrently and waits against one shared deadline. If a worker disappears, the page tells me which partition is missing. If they all fail, I return a service error. This is a single-machine demonstration with a shared disk.

## Evidence · 40 seconds

I added an optional local MiniLM model and FAISS. The original hybrid search always suggested something, even for questions outside the collection. I added an exact API check and a similarity cutoff. On a separate small check it ranked the intended article first on ten questions and withheld answers on eight of ten unrelated questions. Two errors came from matching similar words in different domains.

On 100,000 synthetic articles one local keyword benchmark measured about 16 milliseconds at p95 in a single process and 29 milliseconds in a cluster. I would test this on real manuals and independently collected queries before choosing a production design.

## Live demo cues

1. Run the four-terminal setup from [START_HERE](../START_HERE.md) after preparing the optional vectors.
2. Type the coroutine question and open **Why this result?** Explain one term's contribution.
3. Search for **How can I continue a file transfer after it was interrupted?** Switch to Hybrid to show the Range article moving up.
4. Stop worker 1. Repeat the query, show the missing shard and explain that a relevant result might be absent. Restart worker 1 and click **Retry**.
5. Show the [run logs](RESULTS.md). Explain the difference between the 60 sample articles and the larger synthetic workload.

Practice tracing a request through `engine/api.py`, `engine/service.py` and `engine/ranking.py`. Rerun the benchmark on your own laptop before quoting its speed as a personal result.
