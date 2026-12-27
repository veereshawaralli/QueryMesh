"""Bounded loopback-only benchmark. Starts its own coordinator and three workers."""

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


def run():
    if os.getenv("REDIS_URL") or os.getenv("UPSTASH_REDIS_REST_URL"):
        raise ValueError("Run this isolated benchmark without external caches")
    with ExitStack() as stack:
        nodes = tuple(stack.enter_context(serve(i)) for i in range(3))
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
            with urllib.request.urlopen(target, timeout=10) as res:
                result = json.load(res)
            assert result["complete"] and result["results"][0]["api"] == expected, (
                q,
                result["results"][0]["id"],
            )
            return (time.perf_counter() - start) * 1000, result["cache"] == "memory"

        for i in range(len(CASES)):
            one(i)
        for parallel in [1, 4, 8]:
            for warm in [False, True]:
                with ThreadPoolExecutor(max_workers=parallel) as pool:
                    start = time.perf_counter()
                    samples = []
                    for _ in range(3 if not warm else 12):
                        if not warm:
                            memory.clear()
                        samples.extend(pool.map(one, range(len(CASES))))
                    seconds = time.perf_counter() - start
                ordered = sorted(t for t, hit in samples)
                assert all(hit == warm for _, hit in samples)

                def pct(n):
                    return round(ordered[math.ceil(n * len(samples)) - 1], 2)

                print(
                    parallel,
                    "warm" if warm else "uncached",
                    len(samples),
                    pct(0.5),
                    pct(0.95),
                    round(len(samples) / seconds, 1),
                    flush=True,
                )


if __name__ == "__main__":
    run()
