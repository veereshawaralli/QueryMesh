from contextlib import ExitStack
import urllib.request
import json
from http.server import ThreadingHTTPServer
from threading import Thread
from mesh.dev import serve, Site
from mesh.server import route


def test_public_contract():
    spec = json.load(open("web/public/openapi.json"))
    with ExitStack() as stack:
        nodes = tuple(stack.enter_context(serve(i)) for i in range(3))
        server = stack.enter_context(
            ThreadingHTTPServer(
                ("127.0.0.1", 0), type("HTTP", (Site,), {"nodes": nodes})
            )
        )
        Thread(target=server.serve_forever, daemon=True).start()
        stack.callback(server.shutdown)
        for path in ("/api/health", "/api/search"):
            url = f"http://127.0.0.1:{server.server_port}" + path
            with urllib.request.urlopen(
                url + ("?q=s3+GetObject&k=1" if path.endswith("search") else "")
            ) as res:
                assert (
                    res.status == 200
                    and res.headers["Access-Control-Allow-Origin"] == "*"
                )
                data = json.load(res)
                schema = spec["paths"][path]["get"]["responses"]["200"]["content"][
                    "application/json"
                ]["schema"]
                assert set(schema["required"]) <= data.keys()
                if path.endswith("search"):
                    assert data["complete"] and len(data["results"]) == 1
                    assert (
                        set(schema["properties"]["results"]["items"]["required"])
                        <= data["results"][0].keys()
                    )
                else:
                    assert data["status"] == "ok"
                    assert (
                        set(data["shard_ms"]) == {"0", "1", "2"}
                        and data["elapsed_ms"] > 0
                    )
    assert route("health", "/api/health", nodes)[0] == 503


def test_config(monkeypatch):
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "secret")
    assert route("config", "/")[1]["clientId"] == ""
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "demo.apps.googleusercontent.com")
    assert route("config", "/")[1]["clientId"].startswith("demo.")
