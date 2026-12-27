# Local HTTP benchmark · phase 16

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
