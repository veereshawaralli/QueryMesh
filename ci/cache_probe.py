"""Run with a disposable loopback Redis server. Uses unique keys with a 60s TTL."""

import os
import statistics
import time
import uuid
from mesh import cache
from mesh.dev import serve
from mesh.server import search
from contextlib import ExitStack


def run():
    if not os.getenv("REDIS_URL", "").startswith("redis://127.0.0.1:"):
        raise ValueError("Set REDIS_URL to a disposable local instance")
    groups = {k: [] for k in ["miss", "redis", "memory"]}
    with ExitStack() as stack:
        nodes = tuple(stack.enter_context(serve(i)) for i in range(3))
        for _ in range(12):
            identity = [str(uuid.uuid4()), "s3 GetObject"]
            for stage in groups:
                if stage == "redis":
                    cache.memory.clear()
                start = time.perf_counter()
                _, reply = cache.cached(
                    identity,
                    "s3 GetObject",
                    [],
                    lambda: search("s3 GetObject", 3, nodes, hybrid=True),
                )
                assert (
                    reply["cache"] == stage
                    and reply["results"][0]["api"] == "GetObject"
                )
                groups[stage].append((time.perf_counter() - start) * 1000)
    for stage, times in groups.items():
        print(stage, len(times), "median ms", round(statistics.median(times), 3))


if __name__ == "__main__":
    run()
