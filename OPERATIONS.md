# QueryMesh operations

[Public health](https://www.querymesh.tech/api/health) · [Verification runs](https://github.com/veereshawaralli/QueryMesh/actions/workflows/verify.yml) · [Release checks](README.md#release-checks)

## Request paths

```mermaid
flowchart TD
    B["QueryMesh in the browser"] --> G["On-device guide index and MiniLM"]
    B --> D["Technical directory /api/docs"]
    B --> S["AWS coordinator /api/search"]
    S --> L["Process LRU"]
    L -->|Miss| R["Optional Redis"]
    R -->|Miss or unavailable| P["Three primary shards"]
    P -->|Missing or invalid group| F["Matching standby shards"]
    G --> M["All results ranked in the browser"]
    D --> M
    S --> M
    M --> C["Supported passages and citations"]
```

Auto selects one collection. All runs the three lookups concurrently. The browser can display partial results and marks unavailable sources. The coordinator gives primaries 2.6 seconds before retrying missing groups within a shared four-second worker budget. It accepts only the requested shard number and snapshot. A complete answer may come from a standby. A partial response includes missing IDs and bypasses cache storage. With zero responding shards the coordinator returns 503. The worker budget excludes cache access, queueing at the platform and browser work.

The serverless functions deploy from the same commit. Standby functions have separate endpoints and the same read-only packs. They do not protect against a bad snapshot or a regional outage. Technical feeds refresh separately through the [guarded refresh workflow](.github/workflows/refresh.yml). Check the [release manifest](mesh/data/manifest.json) for the AWS count, version and hashes.

## Health and alerts

Run `python ci/probe.py https://www.querymesh.tech --production` from the released checkout. The [workflow](.github/workflows/verify.yml) runs on main pushes, hourly and on manual dispatch. A production job checks the homepage, worker coverage, index version, all three standby endpoints, a DynamoDB result, technical references and API docs. A health lookup over two seconds emits a warning. The job retries transient rollout or availability failures up to six attempts, then raises an Actions error. The job fails on sustained failover even if all results are served. Notification delivery follows GitHub account settings. No external paging service is connected.

`/api/health` bypasses response caches and runs a known S3 query. Expect HTTP 200, status `ok`, the deployed release and snapshot, three responding shards and empty `missing` and `failover` lists. This endpoint reports current primary coverage. The production job exercises standbys separately.

## Measuring service objectives

Use a rolling 30-day window of coordinator events. These are targets. The loopback [load test](ci/BENCHMARK.md) and hourly probes cannot establish real-user availability.

| Signal | Objective | Investigation |
| --- | --- | --- |
| Complete eligible searches | At least 99.5% | Include partial responses and 5xx as failures. Exclude 4xx. |
| Successful search latency | p95 no more than 2,000 ms | Compare server timings for memory hits, Redis hits and misses. |
| Worker health | All primaries and replicas available per probe | Compare failed shard IDs and versions before retrying. |

Each API response exposes `X-QueryMesh-Request` and `Server-Timing`. The timing covers handler work before sending the response. Every function invocation gets its own ID. When `VERCEL=1` or `QM_LOG=1`, the application emits a `querymesh.http` JSON event. It contains the service, status, duration, snapshot, result count, cache tier, completeness and missing or recovered shards. The logger omits URLs, query terms, content, account IDs and credentials. Query strings can still appear in platform access logs and browser history.

Filter the function logs to the target window and export the event bodies as JSON lines. Run `python -m ci.slo < events.jsonl` for the complete rate, p95, cache hits and failover count. It exits unsuccessfully when a target is missed. This is an offline report. A request lost before the handler emits its event will need platform logs for diagnosis.

## Recovery

1. **Missing or slow worker.** Inspect the health response, then match the shard number with its primary and replica logs. Check timeouts and the deployed manifest. Keep successful results available. A healthy primary automatically takes over on the next uncached lookup.
2. **Wrong snapshot or corrupt pack.** Run `node ci/verify.mjs` and `python -m pytest checks -q` against the deployed commit. Restore the previous known-good deployment from Vercel if the release is unhealthy. Roll back the entire snapshot, vectors and client together. Revert the offending commit through Git and run the production probe again.
3. **Redis unavailable.** The process cache and workers remain available. Verify provider health and private environment settings. Watch miss latency while recovering. A snapshot change creates new keys. Existing keys expire after 60 seconds.
4. **Directory refresh failure.** Retain the last successful catalog, state file and vectors. Inspect changed feeds, redirects and size guards before retrying the scheduled workflow. Never publish vectors from a different catalog.
5. **Validation.** Repeat the production probe and check a [mixed-source search](https://www.querymesh.tech/?q=How+to+read+a+CSV+from+S3+in+Python&scope=all&mode=hybrid). Confirm both numbered citations open the supporting text.
