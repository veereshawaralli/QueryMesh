# QueryMesh · local developer search

Find an API by describing a problem. The ZIP includes a compiled interface, 60 original sample articles and a Python search engine. No API keys or Node.js installation are needed to try it.

Use the local folder in a fresh checkout so the app builds the new index. Keep any existing private collections separate. See [the V2 report](docs/RESULTS.md) for quality checks and limitations.

## Start on Windows

Open the local directory. Install 64-bit Python 3.12 with the Windows Python launcher if needed. Double-click **Start_QueryMesh.cmd** inside the local folder. It creates a local virtual environment, installs the required packages on first use and starts the server. Open [http://127.0.0.1:8000](http://127.0.0.1:8000) when the server is ready. Press Ctrl+C to stop.

You can also open PowerShell in the local folder and run the same setup manually.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m engine demo
```

On macOS or Linux, use these commands from the same directory.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m engine demo
```

**One command after installation** is `python -m engine demo` with your virtual environment active. In all remaining commands, PowerShell users can replace `python` with `.\.venv\Scripts\python.exe` and macOS or Linux users with `.venv/bin/python`. Use `demo --port 8001` if 8000 is busy.

## First search

1. Press `/` and enter **How do I stop waiting for a slow coroutine?** Press Enter. The first article should explain `asyncio.wait_for()`.
2. Open **Why this result?** to see each word's contribution. Use the arrow keys in the search field or result list to change the selection. **View source** opens the local article, and **Open reference** follows its external link.
3. Click **Copy link** to save the query and mode. A localhost link works on a computer running this app. Queries are visible in the address bar and browser history, so keep secrets out of searches.

The app uses the loopback interface only. The default keyword path runs offline after installation. External documentation and GitHub links require a connection. An interactive API reference is available at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs) when online.

## Add semantic search

Stop the server. Run these commands in the same virtual environment.

```sh
python -m pip install -r requirements-hybrid.txt
python -m engine vectors
python -m engine demo
```

The first setup fetches about 91 MB of model files from Hugging Face plus the Python packages. Setup confirms the file hashes. No search text is sent to a model service. Search for **How can I continue a file transfer after it was interrupted?** and switch from **Keyword** to **Hybrid** in the results. The Range article moved from third to first in the included evaluation. Try **os.getenv** to see an exact identifier match. Try **rust borrow checker** to see the new weak-match state. You can switch back to keyword search directly. Some unrelated queries still retrieve articles. Start in Keyword mode if precise matches matter.

## Import documents and query the CLI

```sh
python -m engine query "git history" -k 3 --explain
python -m engine query "temporary service overload" --hybrid --explain
python -m engine --store .querymesh/custom index ./my-docs
python -m engine --store .querymesh/custom demo --port 8001
```

Create `my-docs` first and place your Markdown or JSONL files inside it. A Markdown file uses its first line as title and the rest as plain text. A JSONL file contains one article per line, as in `data/articles.jsonl`.

```json
{"id":"notes-1","title":"Find duplicate rows","body":"Group rows by key and filter groups with HAVING COUNT(*) > 1.","topic":"SQL","api":"HAVING"}
```

`id`, `title` and `body` are required. Optional `source` must be an HTTP or HTTPS URL without credentials. Optional `code` is displayed as text. The importer reads its full input again on each build and drops deleted documents. Keep data and evaluation judgments in separate directories. Stop the server, reindex, run `vectors` again if desired and restart. Use the same `--store` before each command for a custom collection. `python -m engine index` restores the samples in the default store.

## Demonstrate a worker failure

`python -m engine demo --cluster` starts a coordinator and all three workers together. To control them individually, stop that command, run `python -m engine index` once, then open four terminals in this folder. Use one command per terminal.

```sh
python -m engine worker 0
python -m engine worker 1
python -m engine worker 2
python -m engine demo --connect --deadline-ms 400
```

Search the coroutine question. In the second terminal press Ctrl+C. Repeat the search. The coverage banner should list workers 0 and 2 and mark shard 1 missing. Restart `python -m engine worker 1`, then press **Retry**. Stop all three to see HTTP 503. Only local processes control worker shutdown. The default worker ports are 9100–9102. To change them, pass the same `--base-port` to all four commands.

## Check or change the code

```sh
python -m pip install -r requirements-dev.txt
python -m pytest -q
python -m tools.bench --docs 1000
python -m tools.bench --docs 100000 --out my-benchmark.json
python -m tools.evaluate --out my-evaluation.json
```

The semantic checks skip if their optional packages or local model are absent. Evaluation requires hybrid setup on the unchanged samples. Benchmarks build their own temporary keyword snapshot.

For frontend changes, use Node 24 and npm. Run `npm ci`, `npm test` and `npm run build` in `web`. Restart `python -m engine demo` from the project root to serve the new export. To develop interactively, run the API on port 8000 and `npm run dev` in `web` on port 3000. The downloadable ZIP includes `web/out`. A fresh Git checkout of the sources needs the frontend build.

To repeat the browser checks, run `npx playwright install chromium` from `web`. From the project root, run `node web/test/browser.cjs` with the demo running. Run `node web/test/failover.cjs` with Python on PATH for an independent temporary cluster. Set `CHROME_BIN` to use another installed Chromium executable. The browser tests use 320, 390, 768 and 1440 pixel viewports.

## Project map

| Location | Use |
| --- | --- |
| `engine/index.py`, `engine/ranking.py` | Import, normalization, packed postings, BM25 and score explanations |
| `engine/cluster.py`, `engine/service.py`, `engine/api.py` | Worker processes, deadlines, merging, FastAPI and static files |
| `engine/vectors.py` | Optional local encoder, verified download, embedding cache and FAISS |
| `web/app`, `web/public` | Next.js, TypeScript, Tailwind and the original QueryMesh logo |
| `tests`, `web/test`, `tools` | Automated checks, evaluation and load generation |
| [Build plan](docs/PLAN.md) | Phases and acceptance checks |
| [Architecture](docs/ARCHITECTURE.md) | Diagram, scoring example and tradeoffs |
| [Measured results](docs/RESULTS.md) | Quality, speed, limits and reproduction steps |
| [Interview walkthrough](docs/INTERVIEW.md) | A two-minute explanation and live demo |

Keep `.venv`, `.querymesh`, `web/node_modules` and local documents out of commits. The index and model cache can contain private article text or derived data. The code and compiled UI here run locally. No DNS or hosting changes are required.
