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


def test_query_free_metrics_and_cache_scope(monkeypatch, capsys):
    import time
    from mesh.telemetry import observe

    monkeypatch.setenv("QM_LOG", "1")
    obj = dict(
        query="private",
        tokens=["private"],
        results=[{"snippet": "private"}],
        complete=True,
        cache="redis",
        failover=[1],
        version="abc",
    )
    event = observe("search", 200, obj, time.monotonic())
    assert event["failover"] == [] and event["hits"] == 1
    assert len(event["request_id"]) == 32
    log = capsys.readouterr().out
    assert json.loads(log) == event and "private" not in log
    assert observe(1, 503, {}, time.monotonic(), True)["service"] == "replica1"


def test_objectives_include_partial_and_failed_searches():
    from ci.slo import summarize
    from mesh.telemetry import observe
    import time

    def event(status, complete):
        return observe("search", status, dict(complete=complete), time.monotonic())

    good = event(200, True)
    good.update(duration_ms=123, cache="memory")
    rows = [good, event(200, False), event(503, False), event(400, False)]
    assert summarize(rows) == dict(
        requests=3, complete_rate=1 / 3, p95_ms=123, cache_hits=1, failovers=0
    )
    assert summarize(rows[1:])["p95_ms"] is None


def test_replica_probe_checks_all_standbys(monkeypatch):
    from ci import probe
    from mesh.server import META
    import pytest

    checked = []

    def get(path):
        if path in ("/", "/api-docs.html"):
            return b"AWS reference Developer API"
        if path.startswith("/api/replica"):
            i = int(path.split("?")[0][-1])
            checked.append(i)
            return json.dumps(
                dict(part=i, results=[{}], version="old" if i == 2 else META["version"])
            )
        if path == "/api/health":
            return json.dumps(
                dict(
                    status="ok",
                    documents=META["count"],
                    version=META["version"],
                    release=33,
                    failover=[],
                    responded=[0, 1, 2],
                )
            )
        raise RuntimeError(path)

    monkeypatch.setattr(probe, "production", True, raising=False)
    monkeypatch.setattr(probe, "get", get)
    with pytest.raises(AssertionError, match="Replica 2"):
        probe.probe()
    assert sorted(checked) == [0, 1, 2]
