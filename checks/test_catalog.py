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
