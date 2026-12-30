# Browser application

Use Node 24. Run `npm ci` and `npm run build` here to regenerate the sibling public directory. The build script replaces that directory. From the repository root run `python -m mesh.dev` to serve the export with the live API. The local directory is a separate research implementation.

## Guide index

The hosted catalog combines the 60 original guides in `local/data/articles.jsonl` with `web/guides.jsonl`. The separate local research benchmark keeps its original corpus. To update the browser index, use Python 3.12 with the dependencies from `local/requirements-hybrid.txt` and an existing pinned MiniLM model store. Run from the repository root.

```sh
python web/export_guides.py /path/to/.querymesh
(cd web && npm test && npm run build)
node ci/verify.mjs
```

Commit the updated source, snapshot, guide vectors and production export together. The generator sorts by document ID, uses the local BM25 engine, and writes one 384-dimensional float32 vector per guide. The worker uses the vector checksum to version its cache and checks downloaded vectors in secure contexts. A mismatch triggers keyword fallback. The model weights remain reusable across corpus updates.

## Autocomplete

The frontend prebuild extracts documentation names from the current `mesh/data/catalog.gz` into `web/public/doc-names.json`. Rebuild the frontend after a documentation refresh to include changes in suggestions. The AWS operation dictionary comes from `python -m pipeline.operations`. Both dictionaries are loaded on demand and the 100 guide titles and API names come from the existing browser snapshot.
