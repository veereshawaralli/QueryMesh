"""Local, reproducible HTTP micro-workload. Uses only a separate temporary snapshot."""

import argparse
import asyncio
import hashlib
import json
import os
import platform
import subprocess
import sys
import tempfile
from contextlib import ExitStack
from importlib.metadata import version
from pathlib import Path
from time import perf_counter

import httpx
import numpy as np
import psutil

from engine.cluster import stop, wait_ready
from engine.index import SAMPLES, active, build, read_articles
from tools.ports import free_range

MIX = [
    "guide",
    "git commit",
    "sql",
    "python",
    "delete-missing-zz",
    "asyncio.wait_for",
    "http retry",
    "git history",
    "deadline",
    "group by key",
]


def synthetic(count):
    examples = list(read_articles(SAMPLES))
    for i in range(count):
        # Two low-cardinality tags deliberately prevent content de-duplication.
        src = examples[i % len(examples)]
        ext = f" Guide project{i % 997} edition{i // 997}."
        yield src.model_copy(update={"id": f"item-{i:08}", "body": src.body + ext})


def cpu_name():
    if Path("/proc/cpuinfo").exists():
        for line in Path("/proc/cpuinfo").read_text().splitlines():
            if line.startswith("model name"):
                return line.split(":", 1)[1].strip()
    return platform.processor()


async def load(url, args, pids):
    async with httpx.AsyncClient(base_url=url, timeout=5, trust_env=False) as client:

        async def one(i):
            t = perf_counter()
            try:
                res = await client.get(
                    "/search", params={"q": MIX[i % len(MIX)], "k": 10}
                )
                res.raise_for_status()
                data = res.json()
                ranks = [(h["id"], h["score"]) for h in data["results"]]
                return ((perf_counter() - t) * 1000, not data["complete"], ranks)
            except (httpx.HTTPError, KeyError, ValueError):
                return (None, False, [])

        async def batch(n):
            results = [None] * n

            async def lane(offset):
                for i in range(offset, n, args.concurrency):
                    results[i] = await one(i)

            await asyncio.gather(*(lane(j) for j in range(args.concurrency)))
            return results

        def memory():
            return sum(psutil.Process(pid).memory_info().rss for pid in pids) / 2**20

        first = await one(0)
        if first[0] is None or first[1]:
            raise RuntimeError("Cold request failed")
        warm = await batch(args.warmup)
        if any(x is None or p for x, p, _ in warm):
            raise RuntimeError("Incomplete warm-up")
        rss_before = memory()
        t = perf_counter()
        data = await batch(args.samples)
        duration = perf_counter() - t
        rss_after = memory()
        latencies = [x for x, _, _ in data if x is not None]

        def percentile(p):
            return round(float(np.percentile(latencies, p)), 3) if latencies else None

        encoded = json.dumps([r for _, _, r in data], separators=(",", ":")).encode()
        return dict(
            cold_first_ms=round(first[0], 3),
            warm_seconds=round(duration, 3),
            p50_ms=percentile(50),
            p95_ms=percentile(95),
            p99_ms=percentile(99),
            success_per_second=round(len(latencies) / duration, 2),
            errors=args.samples - len(latencies),
            partial=sum(p for _, p, _ in data),
            rss_before_mib=round(rss_before, 2),
            rss_after_mib=round(rss_after, 2),
            ranking_digest=hashlib.sha256(encoded).hexdigest(),
        )


def measure(store, cluster, args):
    port = free_range(4)
    base = port + 1
    start = perf_counter()
    with ExitStack() as stack:
        pids = []

        def launch(*options):
            cmd = [sys.executable, "-m", "tools.node", "--store", str(store), *options]
            if args.heap_only:
                cmd.append("--heap-only")
            proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL)
            stack.callback(stop, proc)
            pids.append(proc.pid)
            return proc

        if cluster:
            children = [
                launch("worker", str(i), "--base-port", str(base)) for i in range(3)
            ]
            for i, child in enumerate(children):
                wait_ready(child, base + i)
        server = launch(
            "demo",
            "--port",
            str(port),
            "--base-port",
            str(base),
            "--deadline-ms",
            "400",
            *(["--connect"] if cluster else []),
        )
        wait_ready(server, port, "/health")
        startup = perf_counter() - start
        run = asyncio.run(load(f"http://127.0.0.1:{port}", args, pids))
        run["startup_s"] = round(startup, 3)
        return run


def benchmark(args):
    with tempfile.TemporaryDirectory() as folder:
        store = Path(folder)
        t = perf_counter()
        info = build(store, synthetic(args.docs))
        build_s = perf_counter() - t
        assert info["documents"] == args.docs
        report = dict(
            machine=dict(
                cpu=cpu_name(),
                logical_cpus=psutil.cpu_count(),
                affinity_cpus=len(os.sched_getaffinity(0))
                if hasattr(os, "sched_getaffinity")
                else None,
                memory_gib=round(psutil.virtual_memory().total / 2**30, 2),
                os=platform.platform(),
                python=platform.python_version(),
                packages={
                    p: version(p)
                    for p in ["numpy", "fastapi", "uvicorn", "httpx", "psutil"]
                },
            ),
            index=info,
            build_s=round(build_s, 3),
            index_bytes=active(store).stat().st_size,
            mix=MIX,
            k=10,
            mode="keyword",
            deadline_ms=400,
            concurrency=args.concurrency,
            samples=args.samples,
            warmup=args.warmup,
            heap_only=args.heap_only,
        )
        print("Built", info["documents"], "in", report["build_s"], "s", flush=True)
        for mode in ["single", "cluster"]:
            report[mode] = measure(store, mode == "cluster", args)
            print(mode, report[mode], flush=True)
        return report


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--docs", type=int, default=1000)
    p.add_argument("--warmup", type=int, default=20)
    p.add_argument("--samples", type=int, default=200)
    p.add_argument("--concurrency", type=int, default=4)
    p.add_argument("--heap-only", action="store_true")
    p.add_argument("--out", type=Path)
    args = p.parse_args()
    if min(args.docs, args.samples, args.warmup, args.concurrency) < 1:
        p.error("Arguments must be positive.")
    report = benchmark(args)
    if args.out:
        args.out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf8")
    if report["single"]["ranking_digest"] != report["cluster"]["ranking_digest"] or any(
        report[m]["errors"] or report[m]["partial"] for m in ("single", "cluster")
    ):
        raise SystemExit(
            "Incomplete measurements or inconsistent rankings. Inspect results."
        )
