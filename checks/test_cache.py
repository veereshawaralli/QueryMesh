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
