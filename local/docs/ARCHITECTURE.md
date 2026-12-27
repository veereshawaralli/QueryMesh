# How QueryMesh searches

A developer can type a question or an identifier. The server returns the original local article, source link, highlighted passage, score and optional evidence. All articles in `data/articles.jsonl` are short sample explanations written for this project. Reference links point to further reading. QueryMesh does not fetch, execute or index pages behind those links.

## Data path

```mermaid
flowchart TD
  Input[Markdown or JSONL] --> Build[Validate, tokenize and count]
  Build --> DB[(Immutable SQLite snapshot)]
  DB --> Prep[Optional MiniLM batch encoding]
  Prep --> Matrix[Versioned vector matrix]
  UI[Next.js search UI] --> API[FastAPI coordinator]
  API -->|same process| Local[Local retriever]
  API -->|concurrent HTTP| Workers[Three worker processes]
  DB --> Local
  DB --> Workers
  Matrix --> Local
  Matrix --> Workers
  Local --> Merge[Merge rankings]
  Workers --> Merge
  Merge --> Fetch[Load only final articles from SQLite]
  Fetch --> UI
```

1. **Acquire.** Read local files in stable order. Pydantic rejects blank required fields, excessive lengths, unknown fields and invalid source URLs. Markdown IDs derive from their relative paths. Renaming a file changes its ID. Conflicting copies of an ID fail the build. Equal normalized article text is represented by the lexically first ID.
2. **Index.** Use Unicode NFKC and case folding, combine “time out” and “time-out” into “timeout”, preserve dotted names, underscores, `C++` and `C#` and drop a small English stop list. The exact pattern is in `engine/index.py`. Count term frequency in title, body, API label and code. Topic and reference URL are display metadata. A repeated query word is scored once.
3. **Publish.** Sort stable IDs, assign dense numeric IDs and store postings as little-endian 32-bit pairs of document number and frequency. Each shard stores the global document frequency of its terms. A digest of the schema tag and ordered article records identifies the snapshot. Build and run a SQLite quick check in a staging directory, then replace the `CURRENT` pointer atomically. Readers pin one version until restart. A failed import does not replace the active index. This prototype assumes one writer.
4. **Retrieve.** Precompute each posting's BM25 weight at service start. Sum only the matching lists. Select highest scores first, breaking ties by ascending document ID. For larger candidate sets NumPy finds the cutoff and the smallest IDs at the boundary. A bounded heap orders the shortlist. This still allocates and scans a dense score array per request. With a very sparse, much larger corpus, a sparse accumulator would merit testing.
5. **Present.** Fetch top articles by numeric ID only after merging. The snippet is a short plain-text window near a matched term when possible. React escapes text and wraps matches in `mark`. It never runs article code. Search URLs preserve mode and query. Aborting old requests and checking their signals prevents stale responses from overwriting newer results.

## A BM25 score by hand

For each matching query term use the following formula, then sum over the distinct terms.

```text
k1 = 1.2       b = 0.75
idf = ln(1 + (N - df + 0.5) / (df + 0.5))
points = idf × tf × (k1 + 1) / (tf + k1 × (1 - b + b × length / average_length))
```

Take two articles with title **Guide** and bodies **red red** and **blue blue**. Both have length 3. For the query **red**, N is 2, df is 1 and tf is 2 in the first article. The length correction is 1. The answer is ln(2) × 4.4 / 3.2 = **0.95307737**. The second article has no match. The tests compare an independent full sort and per-term sums to within an absolute tolerance of 10⁻¹². Displayed numbers are rounded.

## Why global statistics matter

Imagine two shards of ten documents each. A query term occurs in one document on the first shard and nine on the second. With local statistics an equally long document containing the word once gets IDF about 1.99 on the first shard and 0.15 on the second. This can overpower even a higher term frequency on the second. The global statistic for 10 of 20 documents is ln(2) for both. The search workers in this project share document count, average length and per-term global document frequency.

The shard number is the first eight SHA-256 bytes of the UTF-8 stable ID, read as an unsigned big-endian integer modulo three. Workers load only their postings and vectors. The coordinator pins the same version, starts the calls together and uses a single 400 ms retrieval budget by default including query encoding. Materializing the final articles and sending the HTTP response add time after the worker wait. This is a local demo and has no hard real-time guarantee.

The coordinator rejects the wrong version or shard ID. A shard's rank k+1 cannot appear in the global keyword top k because k documents in that shard already precede it. Merging the local top k lists therefore preserves the full ranking with complete coverage. A **partial** response only ranks documents on the responding shards, still using full-corpus statistics. A missing shard may contain the best article. With zero usable replies the coordinator sends HTTP 503. `/health` describes configuration. The coverage fields of an actual query report who answered.

## Optional semantic search

The encoder is [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41), revision `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`, Apache-2.0. The optional setup checks the SHA-256 digests of the tokenizer and ONNX weights. They are downloaded separately and excluded from this package. The model runs on CPU. Input is truncated to 256 tokens, mean pooled over non-padding positions and normalized to a 384-dimensional unit vector.

The embedding cache key includes the model revision, preprocessing version and exact article text. The matrix is specific to the index version and model pipeline. Its row numbers match SQLite document numbers. Restart all processes after running `vectors`. An absent model or matrix keeps the default server in keyword mode. If only some workers have vectors, hybrid covers only workers that can return both lists.

The V2 coordinator first checks up to 40 global BM25 candidates for a case-insensitive match against the whole API label, ignoring a trailing empty pair of parentheses. If found, it ranks only those matches using the filtered keyword list. Otherwise, when the highest cosine is below 0.31, it returns an empty list and sets semantic_check.abstained. The UI offers a keyword retry. A missing shard can hide a better article. The decision is a retrieval heuristic and never a probability.

Workers use FAISS IndexFlatIP to compute cosine similarity on unit vectors. The coordinator embeds each query once. It merges each method globally at depth 40, then adds reciprocal rank contributions `1 / (60 + rank)`. No contribution is added for absence. A document ranked second by BM25 and first by vectors receives `1/62 + 1/61 = 0.03252247`. Raw BM25, cosine similarity and the final rank sum have different scales. Inspect each separately in **Why this result?**

Flat vector retrieval is exact for these embeddings. Hybrid fusion is truncated on larger collections. An article just outside the candidate lists can be missed. Long articles can lose important text beyond token 256. A query with no relevant article can still retrieve close vectors.

## Scope

The three processes share one machine and one immutable file. They demonstrate parallel queries, coverage and recovery. The disk and coordinator remain single points of failure. Imports hold the collection in memory and old snapshots are retained. The app has no accounts, access control, crawling or public deployment. Use trusted local storage and only import material you have permission to read. Open external references only if you trust their destinations.
