# QueryMesh

**[Search developer guides at querymesh.tech](https://querymesh.tech/)**

QueryMesh helps you find the right API when you remember the problem but have forgotten the function name. Search 60 short guides about Python, Git, SQL and HTTP.

Try [resuming an interrupted file transfer](https://www.querymesh.tech/?q=How+can+I+continue+a+file+transfer+after+it+was+interrupted%3F&mode=hybrid). Compare AI search with Keyword and open **Why this result?** to see how the ranking changed.

## Browser edition

- **AI search** combines MiniLM sentence similarity and BM25 keyword matches using reciprocal rank fusion. Exact API names have priority. The app can withhold weak results.
- The first AI search downloads approximately 23 MB of model files. A browser worker processes the query locally. Keyword search also works without loading the model.
- The app puts the query in the URL for sharing, so keep private information out of searches.
- [Web source](web/) contains the Next.js and TypeScript interface, the article index and the quantized model. [public](public/) contains the compiled production site. The original root HTML and CSS are the earlier landing page.

## Python edition

The [local project](local/START_HERE.md) includes FastAPI, SQLite indexing, local document imports, optional FAISS search and three independent workers. It provides a separate environment for testing worker failures and measuring retrieval performance.

[Architecture](local/docs/ARCHITECTURE.md) · [Evaluation and limitations](local/docs/RESULTS.md) · [Article collection](local/data/articles.jsonl)

## License

QueryMesh code is released under the [MIT License](LICENSE). The modified [all-MiniLM-L6-v2 weights and vocabulary](web/public/ai/NOTICE.txt) are distributed under [Apache 2.0](web/public/ai/LICENSE.txt). See the [third-party notices](web/THIRD_PARTY_NOTICES.txt).
