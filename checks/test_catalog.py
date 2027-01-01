from mesh.server import route


def test_docs():
    for q, origin in [
        ("React useState", "react.dev"),
        ("Java streams", "dev.java"),
        ("Python asyncio", "docs.python.org"),
        ("Docker compose", "docs.docker.com"),
        ("Kubernetes deployment", "kubernetes.io"),
    ]:
        code, data = route("docs", "/api/docs?q=" + q)
        assert code == 200 and data["results"][0]["source"].startswith(
            "https://" + origin + "/"
        ), q
        assert len(data["results"]) <= 8


def test_rank_complete_symbols_before_partial_and_nested_matches():
    from mesh.catalog import find

    for hybrid in (False, True):
        for query, expected in [
            ("React use effect", "useEffect"),
            ("React use layout effect", "useLayoutEffect"),
            ("Python docs asyncio.wait_for", "asyncio.wait_for"),
            ("Python copy.copy", "copy.copy"),
            ("How to read a CSV from S3 in Python", "csv"),
        ]:
            assert find(query, 1, hybrid)["results"][0]["api"] == expected, query
