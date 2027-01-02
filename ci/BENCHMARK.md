# Phase 32 local load test

Run `python -m ci.benchmark` with Python 3.12 and external cache variables unset. The script binds only to loopback and starts a coordinator, three workers and their replicas in one process. Each request asks for the top three hybrid AWS results. An incorrect top operation, stale version, incomplete response, HTTP failure or timeout counts as an error and fails the run.

## Results for version `29b56e303a0d5481a4e3`

| Cache state | Clients | Requests | Errors | p50 ms | p95 ms | p99 ms | Successes/s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| cold | 1 | 8 | 0 | 780.86 | 1216.92 | 1216.92 | 1.14 |
| miss | 1 | 48 | 0 | 65.08 | 96.06 | 124.8 | 14.8 |
| warm | 1 | 128 | 0 | 2.83 | 8.81 | 15.7 | 268.98 |
| miss | 4 | 48 | 0 | 189.82 | 318.17 | 345.78 | 18.9 |
| warm | 4 | 128 | 0 | 7.57 | 17.82 | 40.11 | 327.23 |
| miss | 8 | 48 | 0 | 499.43 | 725.09 | 755.7 | 13.6 |
| warm | 8 | 128 | 0 | 17.34 | 60.77 | 93.81 | 203.07 |

All 536 measured requests returned the expected first operation and complete results. The eight-client p95 rose from 60.77 ms on memory hits to 725.09 ms on misses. Four clients delivered the highest measured throughput for both states. Cache misses under concurrency are the main bottleneck in this run.

- **Cold** clears the process caches for the shard readers, decoded blocks, vectors and responses before each request. The operating system file cache stays available. With eight observations both upper percentiles equal the slowest observation.
- **Miss** clears the response cache before each batch of eight distinct searches. The index stays loaded.
- **Warm** preloads all eight responses before timing. Every measured request must hit the memory cache.

Times include HTTP, queueing and JSON decoding. Percentiles use nearest rank on successful requests. Throughput uses total measured batch time including failures. This single run on a shared host excludes external network transit, browser inference, serverless startup and cloud scaling. It cannot establish production capacity. The smaller historical index used a different workload.

## Local HTTP benchmark · phase 16

Run `python -m ci.benchmark` in a checkout without remote cache variables. The test starts a local coordinator and three loopback workers in one Python 3.12 process. Each request retrieves three results with hybrid ranking. The client checks the first operation and requires all workers. The same eight queries run at each concurrency. The first pass warms the index and is excluded. Uncached batches clear response memory before eight distinct queries. Warm batches reuse complete results. Times include HTTP on loopback.

| Concurrent clients | Cache | Requests | Median ms | p95 ms | Requests/s |
|---:|---|---:|---:|---:|---:|
|1|Uncached|24|31.26|52.33|30.3|
|1|Warm|96|1.81|4.11|456.1|
|4|Uncached|24|129.76|164.06|30.3|
|4|Warm|96|6.19|12.81|491.3|
|8|Uncached|24|223.21|270.15|31.0|
|8|Warm|96|10.84|25.40|416.9|

All 360 responses passed. This short functional load test measures repeat traffic and contention within one process. Eight concurrent uncached searches missed the 100 ms target. Test multi-process scaling on dedicated infrastructure before making any capacity or uptime claims. Results exclude model downloads and browser inference.
