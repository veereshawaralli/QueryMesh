from mesh import cache
import os


def test_complete_only(monkeypatch):
    cache.memory.clear()
    monkeypatch.setattr(cache, "remote", lambda *a: None)

    def request(complete):
        return cache.cached(
            ["test"],
            "word",
            ["word"],
            lambda: (200, dict(complete=complete, results=[])),
        )[1]

    assert not request(False)["complete"] and not cache.memory
    assert request(True)["cache"] == "miss"
    assert request(True)["cache"] == "memory"


def test_redis_if_enabled():
    if not os.getenv("REDIS_URL"):
        return
    import uuid

    key = str(uuid.uuid4())
    fetch = lambda: (200, dict(complete=True, results=[], query="secret text"))
    cache.cached(key, "secret text", [], fetch)
    cache.memory.clear()
    assert cache.cached(key, "secret text", [], fetch)[1]["cache"] == "redis"


def test_version_expiry_promotion_and_concurrent_misses(monkeypatch):
    import time
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    shared = {}
    calls = []

    def remote(key, value=None):
        if value is not None:
            shared[key] = value
        return shared.get(key)

    monkeypatch.setattr(cache, "remote", remote)
    cache.memory.clear()

    def run(version="v1"):
        def fetch():
            calls.append(version)
            time.sleep(0.02)
            return 200, dict(
                complete=True, results=[], query="private", version=version
            )

        return cache.cached([version, "private"], "private", ["private"], fetch)[1]

    barrier = Barrier(8)
    with ThreadPoolExecutor(8) as pool:
        replies = list(pool.map(lambda _: (barrier.wait(), run())[1], range(8)))
    assert len(calls) == 1 and sum(r["cache"] == "memory" for r in replies) == 7
    assert "private" not in str(shared)
    cache.memory.clear()
    assert run()["cache"] == "redis"
    assert run()["cache"] == "memory"
    assert run("v2")["version"] == "v2" and len(calls) == 2
    now = time.time()
    monkeypatch.setattr(cache.time, "time", lambda: now + 61)
    assert run()["cache"] == "miss"
    cache.memory.clear()
    monkeypatch.setattr(cache, "remote", lambda *a: 1 / 0)
    assert run()["cache"] == "miss"
