# QueryMesh

**[Search developer guides at querymesh.tech](https://querymesh.tech/)**

QueryMesh helps you find the right API when you remember the problem but have forgotten the function name. Choose from 60 coding guides covering Python, Git, SQL and HTTP or search 102,000 distinct AWS API entries across 459 services. The AWS index contains 18,329 operations, 37,494 types and 46,177 fields from the pinned botocore 1.45.8 service models.

[Try S3 GetObject](https://www.querymesh.tech/?scope=aws&q=s3+GetObject&mode=hybrid) · [Developer API](https://www.querymesh.tech/api-docs.html) · [Health](https://www.querymesh.tech/api/health) · [Index build](ROADMAP.md)

Try [resuming an interrupted file transfer](https://www.querymesh.tech/?q=How+can+I+continue+a+file+transfer+after+it+was+interrupted%3F&mode=hybrid). Compare AI search with Keyword and open **Why this result?** to see how the ranking changed.

## Run the current site

With Python 3.12, run `python -m mesh.dev` from the repository root. Visit http://127.0.0.1:8080. The Python service uses the standard library and the checked-in export. For four containers, run `docker compose up --build`. The coordinator is bound to loopback and the workers stay on the internal network. Run `docker compose down` when finished.

The hosted Python coordinator sends each AWS query to three Vercel functions concurrently. A four-second deadline bounds the wait for workers. Check `complete` and `missing` on every response. The hosted coordinator targets the canonical production workers, including from previews. Run the local cluster when changing the snapshot. The coding guides use an independent in-browser index.

## Search modes

- **Guide AI search** combines MiniLM sentence similarity and BM25 keyword matches using reciprocal rank fusion. Exact API names have priority. The app can withhold weak results.
- The first AI search downloads approximately 23 MB of model files. A browser worker processes the query locally. Keyword search also works without loading the model.
- AWS retrieval uses distributed BM25 and exact name boosts. In AI mode, both collections use the browser model to select up to two relevant sentences from the top source. The answer is extractive. Use [1] to inspect its source. There is no external LLM service.
- Autocomplete runs locally. The Performance panel tracks the most recent 50 retrievals in the current tab and discards them on reload. It excludes answer generation time.
- The app puts the query in the URL for sharing, so keep private information out of searches.
- [Web source](web/) contains the Next.js and TypeScript interface, the article index and the quantized model. [public](public/) contains the compiled production site. The original root HTML and CSS are the earlier landing page.

## Release checks

1. Run `python -m pip install pytest` and `python -m pytest checks -q`.
2. With Node 24, run `cd web && npm ci && npm test && npm run build && npx playwright install chromium`. Return to the root.
3. Run `node ci/verify.mjs` and `bash ci/local.sh` for asset checks, a four-process smoke test and browser tests.
4. Commit the generated public directory together with source changes. Vercel runs the asset and integrity gate before publishing main. GitHub Actions tests the container stack on push and checks the live domain hourly. Run `python ci/probe.py https://www.querymesh.tech` on demand.

## Local research project

The [local project](local/START_HERE.md) includes FastAPI, SQLite indexing, local document imports, optional FAISS search and three independent workers. It provides a separate environment for testing worker failures and measuring retrieval performance.

[Architecture](local/docs/ARCHITECTURE.md) · [Evaluation and limitations](local/docs/RESULTS.md) · [Article collection](local/data/articles.jsonl)

## License

QueryMesh code is released under the [MIT License](LICENSE). The modified [all-MiniLM-L6-v2 weights and vocabulary](web/public/ai/NOTICE.txt) are distributed under [Apache 2.0](web/public/ai/LICENSE.txt). The AWS excerpts and identifiers are from [botocore](mesh/data/NOTICE) under [Apache 2.0](mesh/data/LICENSE.txt). See the [third-party notices](web/THIRD_PARTY_NOTICES.txt).
