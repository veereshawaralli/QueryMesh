# Browser application

Use Node 24. Run `npm ci` and `npm run build` here to regenerate the sibling public directory. The build script replaces that directory. From the repository root run `python -m mesh.dev` to serve the export with the live API. The local directory is a separate research implementation.

The browser uses the bundled article snapshot and model assets. The MiniLM export and precomputed document vectors depend on the same ordering of the 60 articles. Do not replace the article snapshot independently from the vectors. The offline model exporter requires NumPy, ONNX and the local model store.
