import asyncio
import time

import httpx

from engine.api import application
from engine.cluster import spawn, stop, wait_ready, workers
from engine.index import SAMPLES, Article, build, partition, read_articles
from engine.service import Service
from tools.ports import free_range


def test_real_workers(tmp_path):
    docs = list(read_articles(SAMPLES))
    for i in range(35):
        key = f"sample-{i:02d}"
        word = "frequent" if partition(key) == 0 else "ordinary"
        docs.append(Article(id=key, title="tied key", body=f"{word} {key}"))
    build(tmp_path, docs)
    port = free_range(3)

    async def exercise(procs):
        remote = Service(tmp_path, port, deadline_ms=500)
        local = Service(tmp_path)
        suite = [
            "asyncio.wait_for",
            "How do I stop waiting for a slow coroutine?",
            "tied",
            "tied frequent",
            "ordinary frequent",
            "git",
            "nothingzz",
        ]
        try:
            for q in suite:
                a = await local.query(q, 10, explain=True)
                b = await remote.query(q, 10, explain=True)
                assert b["complete"] and b["responded"] == [0, 1, 2]
                assert b["results"] == a["results"]
            stop(procs[1])
            start = time.monotonic()
            b = await remote.query("tied")
            assert time.monotonic() - start < 0.85
            assert (
                not b["complete"] and b["missing"] == [1] and b["responded"] == [0, 2]
            )
            assert b["results"] and all(partition(h["id"]) != 1 for h in b["results"])
            procs[1] = spawn(tmp_path, port, 1)
            wait_ready(procs[1], port + 1)
            b = await remote.query("tied")
            assert (
                b["complete"] and b["results"] == (await local.query("tied"))["results"]
            )
            stop(procs[2])
            build(tmp_path, docs[:-1])
            procs[2] = spawn(tmp_path, port, 2)
            wait_ready(procs[2], port + 2)
            assert (await remote.query("tied"))["missing"] == [2]
            for proc in procs:
                stop(proc)
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=application(remote)),
                base_url="http://local",
            ) as client:
                r = await client.get("/search?q=tied")
                assert r.status_code == 503
        finally:
            await remote.close()

    with workers(tmp_path, port) as procs:
        asyncio.run(exercise(procs))


def test_single_deadline(tmp_path):
    build(tmp_path, read_articles(SAMPLES))

    async def check():
        service = Service(tmp_path, 9010, deadline_ms=100)
        cancelled = []

        async def slow(part, req):
            if part == 2:
                return dict(part=part, keyword=[])
            try:
                await asyncio.sleep(1)
            finally:
                cancelled.append(part)

        service.remote.send = slow
        t = time.monotonic()
        result = await service.query("test")
        elapsed = time.monotonic() - t
        assert 0.08 < elapsed < 0.3 and sorted(cancelled) == [0, 1]
        assert result["missing"] == [0, 1] and result["responded"] == [2]
        await service.close()

    asyncio.run(check())
