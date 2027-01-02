# QueryMesh release stages

QueryMesh is a developer search engine. Its primary task is to turn a question into relevant, verifiable APIs, examples and documentation. The playground and interview tools are supporting features.

## Original search release

1. Crawl documentation from allowlisted sources.
2. Deduplicate and index more than 100,000 real reference entries.
3. Serve the index using a Python coordinator and three shard functions.
4. Compose source-linked answers using the browser model.
5. Add suggestions and spelling corrections.
6. Show measured search performance in the interface.
7. Publish a documented developer API.
8. Add containers, continuous checks, deployment verification and monitoring.

## Shipped extensions

| Phases | Work |
| --- | --- |
| 9–12 | On-device follow-ups, technical documentation directory, vector retrieval and guarded data refreshes |
| 13–16 | Response caching, accounts, worker health and local load tests |
| 17–18, first series | AWS intent ranking and the V2 interface |
| 17–18, second series | Automatic collection selection and expansion to 100 guides |
| 19 | Language-aware autocomplete and typo suggestions |
| 20–23 | Python playground, code assistance, batch tests and interview practice |

The two series labelled 17–18 reflect historical commit names. Use the phase number and description together when referring to those changes.

## Phase 24 — Unified search

[All collections](https://www.querymesh.tech/?q=Python+S3+csv.DictReader&scope=all&mode=hybrid) runs local guide search alongside the two reference requests. The browser ranks the returned candidates together. Each result carries its collection and original rank. Selecting a result keeps its source, citation, actions and shared URL together. A slow or failed reference request leaves usable results visible with a retry action. Auto remains available for single-collection routing.

The release checks cover ranking across different score scales, duplicate identifiers, cancellation, timeouts, partial AWS shards, source failure, retry, mobile layouts and shared links.

## Phase 25 — Advanced ranking and relevance optimization

The unified ranker matches identifiers across camel case, spaces and underscores, accounts for service names and request type, and uses the cosine score of each guide individually. The technical directory rewards complete names and discriminative terms. The AWS ranker recognizes S3 object transfers described by file format. The result explanation shows which signals contributed.

[Compare Phase 24 and Phase 25 on 48 fixed queries](ci/RELEVANCE.md). The weights are heuristic. Phase 30 adds a separate graded collection and unsupported questions.

## Phase 26 — Incremental crawling and indexing

The daily crawler uses conditional requests where feeds supply validators. It reuses unchanged token lists by URL, updates edited titles and removes deleted links. The site checks the saved index against the catalog version. Vector training still covers the whole directory when the corpus changes because term frequencies and the projection are global. The refresh test compares the complete incremental result with a clean rebuild.

## Phase 27 — Distributed cache optimization

The versioned cache promotes Redis hits into a 256-entry process LRU without extending their original 60-second lifetime. Within a coordinator, concurrent misses share work. Run `REDIS_URL=redis://127.0.0.1:6392/0 python -m ci.cache_probe` with a disposable local Redis server. In 12 controlled cycles using three local workers, 24 of 36 requests hit cache by design. Median lookup times were 56.788 ms on misses, 0.260 ms from Redis and 0.037 ms from memory. Production hit rates depend on traffic and whether Redis is configured.

## Phase 28 — Replication and failover

Each of the three primary AWS workers has a separate standby endpoint for the same immutable data. The coordinator retries only missing or invalid groups, reserving 35% of its four-second budget for recovery. Check `failover` for recovered shard numbers and `missing` for unresolved ones. Replicas share deployment and region risks. Cluster tests stop a primary, compare the served results and verify return to the primary.

## Phase 29 — Multi-source answers with citations

In All with AI search, a supported guide or AWS answer can include a second extract from the other collection. Each citation opens the exact result used. Directory links and fallback collections are excluded. If the selected result lacks a sufficiently similar sentence, the answer abstains. This is sentence retrieval and does not verify the truth of the source.

## Phase 30 — Search quality evaluation

[Search quality evaluation](ci/QUALITY.md) measures graded relevance, reciprocal rank, recall and false matches on 32 previously unused questions. Run `node web/test/relevance.cjs --quality` with the local site running. The benchmark reports uncertain cases alongside successes.

## Phase 31 — Scale toward one million documents

The AWS release now includes all 193,099 distinct qualifying descriptions, up from 102,000. The index format also supports wider posting IDs. The [scale report](ci/SCALE.md) separates the published licensed entries from a disposable million-record test.

## Phase 32 — Load testing and performance

[Load test results](ci/BENCHMARK.md) include cold index loads, uncached traffic and memory hits. The loopback benchmark checks result correctness and reports latency percentiles, throughput and errors for up to eight concurrent clients.

## Phase 33 — Production observability and architecture

[Operations and architecture](OPERATIONS.md) describes request flow, response diagnostics, measurement boundaries, alert thresholds, incident handling and rollback. The production probe checks the public site and all three standby workers on main pushes and hourly.

## Import

Run `python -m pipeline.crawl` from the repository root to crawl the pinned AWS SDK reference release. The importer follows the release metadata to the wheel, verifies its hash and reads only the latest service models. No SDK code is run. Use `python -m pipeline.crawl --python-pages 3` for a bounded crawl of the Python library documentation. It honors robots.txt and writes a separate local article collection. Import that optional collection with the local CLI. Raw crawl output stays outside Git.

## Index

Run `python -m pipeline.build` after the SDK crawl. The release indexes 193,099 distinct reference entries. Descriptions are deduplicated case-insensitively, prioritizing API operations and structures before retaining every remaining unique field description. The snapshot is content-versioned. Three shards share IDF and average document length. Each shard reads compressed posting lists and only decompresses the result blocks it needs. Exact identifier and service boosts prevent short cross-references from outranking long API contracts. The matching tests check S3 GetObject, Lambda Invoke and DynamoDB PutItem.

The SDK reference text comes from botocore 1.45.8. See `mesh/data/NOTICE` and `mesh/data/LICENSE.txt`. The entries are sections in service models. The browser separately indexes 100 coding guides.

After rebuilding run `python -m pipeline.operations` to export the autocomplete dictionary, then rebuild the UI as described in the README. Keep the pinned release, manifest, counts, licenses and documentation synchronized.

## V2 data refresh

Use Python 3.12 and install NumPy 2.3.5 and SciPy 1.18.1 for offline vector training. Run `python -m pipeline.catalog`, then `python -m pipeline.guard` and `OPENBLAS_NUM_THREADS=1 python -m pipeline.vectors`. The trainer builds a static vector store aligned with each versioned index. The AWS snapshot remains pinned to the reviewed SDK release. GitHub Actions checks the five technical feeds daily at 02:29 UTC. It regenerates only the technical vectors when links change, runs tests, and publishes the catalog, token index with validators and aligned vectors. A failed guard, failed test or concurrent main update leaves the existing deployment in place.

The directory uses the Python Sphinx inventory, official Java tutorials, React documentation index and Docker and Kubernetes sitemaps. The crawler stores reference names and URLs. Open the linked sites to read full articles.
