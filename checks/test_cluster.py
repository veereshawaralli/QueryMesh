from mesh.dev import serve
from mesh.server import route, search


def test_live_cluster():
    with serve(0) as a, serve(1) as b:
        with serve(2) as c:
            nodes = (a, b, c)
            status, r = route("search", "/api/search?q=s3+GetObject&k=3", nodes)
            assert status == 200 and r["complete"] and len(r["results"]) == 3
            assert r["results"][0]["id"] == "s3/operation/GetObject"
            assert r["responded"] == [0, 1, 2]
        status, r = search("ListBuckets", 2, nodes)
        assert status == 200 and r["missing"] == [2] and not r["complete"]
    assert search("ListBuckets", 2, nodes)[0] == 503


def test_bounds():
    for query in ("", "q=and", "q=bucket&k=11", "q=bucket&k=-1", "q=" + "a" * 181):
        assert route("search", "/?" + query)[0] == 400
    assert route(0, "/?q=fetch&v=old")[0] == 409


def test_actual_worker_loss_and_recovery():
    from contextlib import ExitStack
    from mesh.dev import Nodes

    with ExitStack() as stack:
        first = tuple(stack.enter_context(serve(i)) for i in range(2))
        backups = tuple(stack.enter_context(serve(i)) for i in range(3))
        with serve(2) as primary:
            nodes = Nodes((*first, primary), backups)
            _, healthy = search("s3 GetObject", 4, nodes)
            assert not healthy["failover"]
        status, failed = search("s3 GetObject", 4, nodes)
        assert status == 200 and failed["complete"] and failed["failover"] == [2]
        assert failed["results"] == healthy["results"]
        assert route("health", "/", nodes)[1]["failover"] == [2]
        with serve(2) as restored:
            _, recovered = search("s3 GetObject", 4, Nodes((*first, restored), backups))
            assert recovered["complete"] and not recovered["failover"]


def test_stale_wrong_and_slow_workers(monkeypatch):
    from mesh import server
    import time

    def call(url, *args):
        i = int(url[-1])
        if url == "p1":
            time.sleep(0.3)
        return dict(
            part=i if url != "r2" else 0,
            version="old" if url in ("p0", "p2") else server.META["version"],
            results=[],
            elapsed_ms=1,
        )

    monkeypatch.setattr(server, "call", call)
    start = time.monotonic()
    _, r = search(
        "test", 1, ("p0", "p1", "p2"), budget=0.12, replicas=("r0", "r1", "r2")
    )
    assert r["failover"] == [0, 1] and r["missing"] == [2] and not r["complete"]
    assert time.monotonic() - start < 0.28
