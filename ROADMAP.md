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
