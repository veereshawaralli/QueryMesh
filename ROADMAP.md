# QueryMesh release stages

Each stage is checked and pushed separately. The production branch receives the verified release.

1. Crawl documentation from allowlisted sources.
2. Deduplicate and index more than 100,000 real reference entries.
3. Serve the index using a Python coordinator and three shard functions.
4. Compose source-linked answers using the browser model.
5. Add suggestions and spelling corrections.
6. Show measured search performance in the interface.
7. Publish a documented developer API.
8. Add containers, continuous checks, deployment verification and monitoring.

## Import

Run `python -m pipeline.crawl` from the repository root to crawl the pinned AWS SDK reference release. The importer follows the release metadata to the wheel, verifies its hash and reads only the latest service models. No SDK code is run. Use `python -m pipeline.crawl --python-pages 3` for a bounded crawl of the Python library documentation. It honors robots.txt and writes a separate local article collection. Import that optional collection with the local CLI. Raw crawl output stays outside Git.

## Index

Run `python -m pipeline.build` after the SDK crawl. The release indexes 102,000 distinct reference entries. Descriptions are deduplicated case-insensitively, prioritizing API operations and structures before deterministically sampling fields. The snapshot is content-versioned. Three shards share IDF and average document length. Each shard reads compressed posting lists and only decompresses the result blocks it needs. Exact identifier and service boosts prevent short cross-references from outranking long API contracts. The matching tests check S3 GetObject, Lambda Invoke and DynamoDB PutItem.

The SDK reference text comes from botocore 1.45.8. See `mesh/data/NOTICE` and `mesh/data/LICENSE.txt`. The entries are sections in service models, not separate web pages. They are separate from the 60 hand-written guides.

After rebuilding run `python -m pipeline.operations` to export the autocomplete dictionary, then rebuild the UI as described in the README. Keep the pinned release, manifest, counts, licenses and documentation synchronized.

## V2 data refresh

Use Python 3.12 and install NumPy 2.3.5 and SciPy 1.18.1 for offline vector training. Run `python -m pipeline.catalog`, then `python -m pipeline.guard` and `OPENBLAS_NUM_THREADS=1 python -m pipeline.vectors`. The trainer builds a static vector store aligned with each versioned index. The AWS snapshot remains pinned to the reviewed SDK release. GitHub Actions checks the five technical feeds daily at 02:29 UTC. It regenerates only the technical vectors when links change, runs tests, and publishes only those two files. A failed guard, failed test or concurrent main update leaves the existing deployment in place.

The directory uses the Python Sphinx inventory, official Java tutorials, React documentation index and Docker and Kubernetes sitemaps. The crawler stores reference names and URLs. Open the linked sites to read full articles.
