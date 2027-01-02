# QueryMesh

**[Search developer guides at querymesh.tech](https://querymesh.tech/)**

QueryMesh helps you find the right API when you remember the problem but have forgotten the function name. Search 100 coding guides covering Python, algorithms and data structures, SQL, JavaScript, system design, Git and HTTP or explore 193,099 distinct AWS API entries across 459 services. The AWS index contains 18,329 operations, 37,494 types and 137,276 fields from the pinned botocore 1.45.8 service models.

[Try S3 GetObject](https://www.querymesh.tech/?scope=aws&q=s3+GetObject&mode=hybrid) · [Developer API](https://www.querymesh.tech/api-docs.html) · [Health](https://www.querymesh.tech/api/health) · [Index build](ROADMAP.md) · [Operations](OPERATIONS.md) · [Search quality](ci/QUALITY.md) · [Load tests](ci/BENCHMARK.md)

Try [resuming an interrupted file transfer](https://www.querymesh.tech/?q=How+can+I+continue+a+file+transfer+after+it+was+interrupted%3F&mode=hybrid). Compare AI search with Keyword and open **Why this result?** to see how the ranking changed.

## Unified search

Select **All** beside **Auto** or [try Python, S3 and csv.DictReader together](https://www.querymesh.tech/?q=Python+S3+csv.DictReader&scope=all&mode=hybrid). All searches coding guides, AWS and technical docs in parallel. The results show their collection. Select a guide to try its example, an AWS entry to inspect the SDK reference, or a technical doc to open its official page. **Why this result?** shows the original rank and matching terms. Switching to All from a completed search reruns that query.

The browser considers up to eight candidates per collection and returns up to eight distinct matches. It combines within-collection rank, API and title matches, query terms, intent and a small preference for source variety. A collection can contribute zero matches. Results are merged in the browser, and the existing reference API endpoints retain their individual rankings.

Try [React use effect](https://www.querymesh.tech/?q=React+use+effect&scope=all&mode=hybrid) or [Python docs asyncio.wait_for](https://www.querymesh.tech/?q=Python+docs+asyncio.wait_for&scope=all&mode=hybrid). Search recognizes words within API names, distinguishes documentation requests from how-to questions and gives extra weight to a matching AWS service. Expand **Why this result?** to see the evidence for the selected result. [See the 48-query comparison and instructions to reproduce it](ci/RELEVANCE.md).

**Privacy and availability.** All sends the submitted query to both QueryMesh reference endpoints. Choose **Coding guides** to keep retrieval local. Auto remains the default. In All, each lookup has an eight-second budget. If MiniLM is slow, guide retrieval falls back to keywords. If a source fails, use **Retry** above the remaining results. [See the search roadmap](ROADMAP.md).

## Interview practice

Open [Practice](https://www.querymesh.tech/?practice=1) from the navigation bar. Pick one of six Python challenges across Easy, Medium and Hard. Replace `pass` in the starter function with your solution. Return an integer and choose **Check solution** or press Ctrl/⌘ + Enter. QueryMesh calls your function on five cases in separate browser sandboxes. A failed submission shows the first failing case and its output. You can use a hint, edit the function and retry.

The timer starts when you open a challenge. The time target is optional. The clock pauses during grading and while you are away from the editor in the challenge list or search view. Pass all five cases to mark the problem solved. Your best times stay in this browser, separate from Google Drive sync. Unfinished drafts are kept in memory until you reload or leave the page. This is self-practice with a fixed set of cases, so passing them does not guarantee correctness on every input.

## Python playground

Open [Two Sum](https://www.querymesh.tech/?q=two+sum), choose **Try in Python**, then **Run** or Ctrl/⌘ + Enter. The sample returns `(0, 1)`. Replace the input with `3 2 4` on the first line and `6` on the next to get `(1, 2)`. Reset restores the example. The playground includes setup and sample calls for 42 Python guides. Shell, socket and thread examples are excluded.

On the first run the browser downloads Pyodide 0.27.7 from jsDelivr with SHA-384 integrity checks. Each run gets a fresh worker in an opaque sandbox with network access blocked. Code and input stay in the browser. Files are temporary, only the bundled standard library is available, and edits disappear when you change results or refresh. Stop cancels a run. Execution is limited to five seconds after startup and output to 16,000 characters. Large allocations can still consume browser memory.

The Playwright suite serves the same runtime files from the pinned npm development dependency so the tests can run without CDN access.

### Code assistant

Open **Try in Python → Code assistant**. Night mode is the default, including on devices set to light mode. A manual theme choice survives reloads.

- **Explain** gives a local walkthrough. Select a row to highlight its source line.
- **Errors** checks syntax with Lezer. After a failed run, **Explain error** links the traceback to the editor and suggests a fix for common Python exceptions.
- **Optimize** and **Complexity** use reviewed notes for the 42 original examples. Edited programs get syntax-based hints. These are estimates and can miss work inside calls or recursion.
- **Tests** includes 55 cases across the 42 Python guides. Choose **Use input** or **Load code variant** to try one case, or **Run all** to check the current guide.

On compatible devices, **Ask AI** sends the selected task, code and relevant input or error context to the browser’s on-device language model. The first use may require a large model download. Generated suggestions appear as text and are never executed automatically. Browsers without a local generator use **Match** to search Python guides with MiniLM. Local checks work without either model.

### Run a test suite

Open [Two Sum](https://www.querymesh.tech/?q=two+sum) and choose **Try in Python → Code assistant → Tests → Run all**. The original solution should pass all three cases. To try another, choose **+ Add test**, enter `2 3` and `5` on separate lines, set the expected output to `(0, 1)`, then choose **Add to tests** and **Run all**.

Each case runs separately in the browser with a five-second execution limit. A failure doesn't stop the batch. Choose **First failure** to compare expected and actual output. The comparison normalizes Windows line endings and ignores one final newline. Other whitespace matters. **Stop tests** cancels the active case and skips the remaining cases.

Running the suite leaves your editor and input unchanged. Input cases use your edited code, so keep the guide's input format. Cases that modify the example source are available only with the original code. Exploratory inputs without an expected answer are ungraded. Custom tests stay in memory until you leave the result or reload the page.

## Automatic collection selection

Auto recognizes service names, API identifiers and framework keywords in your browser. It sends a submitted AWS or Tech docs query to the corresponding QueryMesh endpoint. Coding guides use a local keyword and MiniLM index. Open **Docs → Browse all 100 coding guides** to explore a topic and open an example. Pick a collection to override Auto. Existing shared searches without a collection still use Coding guides.

Try **React useState** for Tech docs, **Upload file to S3** for AWS reference, or **Reverse linked list** and **Python async timeout** for Coding guides. Auto searches one collection at a time. It can miss ambiguous terms and does not search the open web.

## Search suggestions

Try typing `py dup`, `js dup`, `git stahs`, `react useEff` or `s3 upload file`. QueryMesh suggests up to five matches in the current collection. It matches prefixes, individual terms, common aliases and a single spelling edit. A correction only replaces your input when you choose it.

Use ↑ or ↓ to select a suggestion, Tab to fill the search box, Enter to search, or Escape to dismiss. Typing can download a static list of documentation names or AWS operations. The text stays in your browser until you submit a reference search or choose a reference suggestion. Guide search runs locally.

## Sharing and bookmarks

Select a result with the mouse or arrow keys. **Copy result link** includes its identifier so the same entry opens even if its rank changes. **Copy search link** shares the query, collection and mode without selecting an entry. Both links include your search text. Use the bookmark icon to save either the result or the search.

Links run a fresh search. If the selected entry has dropped out of the returned matches, QueryMesh shows a notice with the current results. AI citations still refer to the source named in the answer.

## QueryMesh V2

- [Tech docs](https://www.querymesh.tech/?scope=docs&q=React+useState&mode=hybrid) searches official titles, symbols and links for Python, Java, React, Docker and Kubernetes. The initial snapshot contains 11,149 links. These are a directory of references, separate from AWS and the local guides.
- The Python hybrid ranker combines text scores with 128-bit signatures from a TF-IDF latent semantic projection. The AWS operation matcher interprets service-specific verbs and nouns. Inspect the [local load test](ci/BENCHMARK.md) for the measured scope and limitations.
- The AI answer starts with a sourced passage. Open the follow-up control to generate an answer using a supported browser's local LanguageModel API. A download may be needed. Other browsers use MiniLM passage matching. No paid inference API is used.
- Sign in with Google to access a separate profile. Bookmarks and history are local unless you enable cloud sync. Guests always stay local.
- The Performance panel checks all three workers every 30 seconds while visible. The GitHub production probe checks primaries and replicas hourly and after main pushes. Cached results can be up to 60 seconds old. Health checks always query live workers.

## Cloud sync

1. Sign in with Google and open the account or bookmark menu. Choose **Enable cloud sync** and approve access to QueryMesh’s private Google Drive app data. Use the same account on each device and enable sync there too.
2. Bookmarks include saved searches and individual results. **Remember and sync my last 25 searches** is optional. Turning it on includes existing local history for the signed-in profile. Guest entries are never merged into an account.
3. Check for **Synced**. The app checks after local changes, on returning to the tab, when the network reconnects and every minute while visible. **Sync now** requests an immediate refresh. Reconnect if a token expires. Reloading the page requires signing in again.
4. Removing a synced bookmark or clearing history while history sync is enabled propagates the change. Turning off sync pauses updates and leaves existing cloud copies intact. To remove history from Drive, clear it while history sync is on and wait for **Synced** before disconnecting. Offline changes retry while connected.

The browser talks directly to Google using the OAuth token model. The app requests `openid profile` for sign-in and adds `https://www.googleapis.com/auth/drive.appdata` only when connecting sync. Tokens stay in memory. The Drive request uses the same account checked through Google userinfo. QueryMesh stores each entry’s label, relative search URL, random identifier and timestamp in the metadata of an app-private Drive file. Entries merge by URL, keeping the newest 100 bookmarks and 25 searches. Query text is included. Avoid private data. Local copies remain readable to people who can access this browser profile, including after sign-out.

## Deployment settings

Enable the [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) in the OAuth client’s project and configure the Drive app-data scope under Google Auth Platform → Data Access. No server storage credential is required. To verify with real accounts, use two separate browser profiles, add a bookmark and opt in to history in the first, then connect the second to the same Google account and verify additions and removals. The automated tests simulate Google consent and Drive responses without any real credentials.


The public Google web client ID can be overridden with `GOOGLE_CLIENT_ID`. Register the site's exact HTTPS origin for Google Identity Services. While the OAuth app is in testing, check the test user list. Never commit a client secret.

The Docker Compose coordinator uses Redis on its internal network. For Vercel set both `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in the project's private environment settings and redeploy. Without a remote service the coordinator keeps a bounded in-memory cache. Query and token fields are excluded from stored values. The query travels in URLs and can appear in logs.

## Run the current site

With Python 3.12, run `python -m mesh.dev` from the repository root. Visit http://127.0.0.1:8080. The standalone Python service uses the standard library and the checked-in export. For the coordinator, three primary workers, three replicas and Redis, run `docker compose up --build`. The coordinator is bound to loopback and the workers stay on the internal network. Run `docker compose down` when finished.

The hosted Python coordinator sends each AWS query to three Vercel functions concurrently. Separate replica functions retry failed groups within the same four-second deadline. The failover field identifies recovered shards. Check `complete` and `missing` on every response. The hosted coordinator targets the canonical production workers, including from previews. Run the local cluster when changing the snapshot. The coding guides use an independent in-browser index.

## Search modes

- **Guide AI search** combines MiniLM sentence similarity and BM25 keyword matches using reciprocal rank fusion. Exact API names have priority. The app can withhold weak results.
- The first AI search downloads approximately 23 MB of model files. A browser worker processes the query locally. Keyword search also works without loading the model.
- AWS retrieval uses distributed BM25 and exact name boosts. In AI mode, the browser selects up to two relevant sentences anchored to the selected result. In All, a second collection may supply a supporting passage. Use the numbered citations to inspect each source. [Try S3 with CSV](https://www.querymesh.tech/?q=How+to+read+a+CSV+from+S3+in+Python&scope=all&mode=hybrid). Optional generation runs on compatible devices.
- Autocomplete runs locally. The Performance panel tracks the most recent 50 retrievals in the current tab and discards them on reload. It excludes answer generation time.
- The app puts the query in the URL for sharing, so keep private information out of searches.
- [Web source](web/) contains the Next.js and TypeScript interface, the article index and the quantized model. [public](public/) contains the compiled production site. The original root HTML and CSS are the earlier landing page.

## Release checks

1. Run `python -m pip install pytest` and `python -m pytest checks -q`.
2. With Node 24, run `cd web && npm ci && npm test && npm run build && npx playwright install chromium`. Return to the root.
3. Run `node ci/verify.mjs` and `bash ci/local.sh` for asset checks, a four-process smoke test and browser tests.
4. Commit the generated public directory together with source changes. Vercel runs the asset and integrity gate before publishing main. GitHub Actions tests the container stack on push and checks the live domain hourly. Run `python ci/probe.py https://www.querymesh.tech --production` on demand.

## Local research project

The [local project](local/START_HERE.md) includes FastAPI, SQLite indexing, local document imports, optional FAISS search and three independent workers. It provides a separate environment for testing worker failures and measuring retrieval performance.

[Architecture](local/docs/ARCHITECTURE.md) · [Evaluation and limitations](local/docs/RESULTS.md) · [Article collection](local/data/articles.jsonl)

## License

QueryMesh code is released under the [MIT License](LICENSE). The modified [all-MiniLM-L6-v2 weights and vocabulary](web/public/ai/NOTICE.txt) are distributed under [Apache 2.0](web/public/ai/LICENSE.txt). The AWS excerpts and identifiers are from [botocore](mesh/data/NOTICE) under [Apache 2.0](mesh/data/LICENSE.txt). See the [third-party notices](web/THIRD_PARTY_NOTICES.txt).
