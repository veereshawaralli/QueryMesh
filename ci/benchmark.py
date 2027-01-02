"""Bounded loopback-only benchmark. Starts a coordinator, three workers and replicas."""

from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
import json, math, time, urllib.request
from threading import Thread
from http.server import ThreadingHTTPServer
from urllib.parse import urlencode
from mesh.dev import Site, serve
from mesh.cache import memory
import os

CASES = [
    ("s3 GetObject", "GetObject"),
    ("dynamodb PutItem", "PutItem"),
    ("lambda Invoke", "Invoke"),
    ("s3 create bucket", "CreateBucket"),
    ("s3 upload a file", "PutObject"),
    ("ec2 DescribeInstances", "DescribeInstances"),
    ("sns Publish", "Publish"),
    ("sqs SendMessage", "SendMessage"),
]


class Cluster(ThreadingHTTPServer):
    request_queue_size = 64


def summarize(samples, seconds):
    latencies = sorted(elapsed for elapsed, ok, _ in samples if ok)

    def percentile(n):
        if not latencies:
            return None
        return round(latencies[math.ceil(len(latencies) * n / 100) - 1], 2)

    return dict(
        requests=len(samples),
        errors=len(samples) - len(latencies),
        p50=percentile(50),
        p95=percentile(95),
        p99=percentile(99),
        successful_rps=round(len(latencies) / seconds, 2),
        memory_hits=sum(hit for _, ok, hit in samples if ok),
    )


def run():
    if os.getenv("REDIS_URL") or os.getenv("UPSTASH_REDIS_REST_URL"):
        raise ValueError("Run this isolated benchmark without external caches")
    from mesh.server import load, META
    from mesh.index import Shard
    from mesh.vectors import store
    from mesh.cache import guard
    from mesh.dev import Nodes

    with ExitStack() as stack:
        nodes = Nodes(
            *[tuple(stack.enter_context(serve(i)) for i in range(3)) for _ in range(2)]
        )
        server = stack.enter_context(
            Cluster(("127.0.0.1", 0), type("TestSite", (Site,), {"nodes": nodes}))
        )
        Thread(target=server.serve_forever, daemon=True).start()
        stack.callback(server.shutdown)

        def one(n):
            q, expected = CASES[n % len(CASES)]
            target = "http://127.0.0.1:%d/api/search?" % server.server_port + urlencode(
                dict(q=q, k=3, mode="hybrid")
            )
            start = time.perf_counter()
            hit = ok = False
            try:
                with urllib.request.urlopen(target, timeout=10) as res:
                    result = json.load(res)
                ok = bool(
                    result["complete"]
                    and result["version"] == META["version"]
                    and result["results"][0]["api"] == expected
                )
                hit = result.get("cache") == "memory"
            except (ValueError, OSError, KeyError, IndexError, TypeError):
                pass
            return (time.perf_counter() - start) * 1000, ok, hit

        def clear():
            with guard:
                memory.clear()

        errors = 0
        for mode, workers, rounds in [("cold", 1, 8)] + [
            (mode, n, 6 if mode == "miss" else 16)
            for n in (1, 4, 8)
            for mode in ("miss", "warm")
        ]:
            samples = []
            elapsed = 0
            with ThreadPoolExecutor(max_workers=workers) as pool:
                if mode == "warm":
                    clear()
                    for i in range(len(CASES)):
                        assert one(i)[1], "Cache warmup failed"
                for r in range(rounds):
                    if mode != "warm":
                        clear()
                    if mode == "cold":
                        load.cache_clear()
                        Shard.block.cache_clear()
                        store.cache_clear()
                    start = time.perf_counter()
                    samples.extend(
                        pool.map(one, [r] if mode == "cold" else range(len(CASES)))
                    )
                    elapsed += time.perf_counter() - start
            stats = summarize(samples, elapsed)
            errors += stats["errors"]
            if any(hit != (mode == "warm") for _, ok, hit in samples if ok):
                raise RuntimeError("Unexpected cache tier")
            print(
                json.dumps(
                    dict(index=META["version"], mode=mode, clients=workers, **stats)
                ),
                flush=True,
            )
        if errors:
            raise SystemExit(f"{errors} unsuccessful requests")


if __name__ == "__main__":
    run()
