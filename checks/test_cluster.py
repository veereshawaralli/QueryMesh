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
