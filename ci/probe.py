"""Check deployment, live workers, replicas, metadata and reference results."""

import json
import sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import time
from urllib.request import urlopen

meta = json.loads(
    (Path(__file__).resolve().parents[1] / "mesh/data/manifest.json").read_text()
)


def get(path):
    with urlopen(url + path, timeout=15) as response:
        if path.startswith("/api/"):
            assert response.headers.get("X-QueryMesh-Request"), "Missing request ID"
            assert "querymesh" in response.headers.get("Server-Timing", ""), (
                "Missing server timing"
            )
        return response.read()


def probe():
    assert b"AWS reference" in get("/")
    health = json.loads(get("/api/health"))
    assert health["status"] == "ok" and health["documents"] == meta["count"]
    assert health["version"] == meta["version"] and health["release"] == 33, (
        "Wrong snapshot or rollout pending"
    )
    assert not health["failover"] and health["responded"] == [0, 1, 2], (
        "Primary failover active"
    )
    if production:

        def verify_replica(i):
            node = json.loads(
                get(f"/api/replica{i}?q=s3+GetObject&k=1&v=" + meta["version"])
            )
            assert (
                node["part"] == i
                and node["version"] == meta["version"]
                and node["results"]
            ), f"Replica {i} unavailable"

        with ThreadPoolExecutor(max_workers=3) as pool:
            list(pool.map(verify_replica, range(3)))
    result = json.loads(get("/api/search?q=dynamodb+PutItem&k=1"))
    assert result["complete"] and result["responded"] == [0, 1, 2]
    assert result["results"][0]["id"] == "dynamodb/operation/PutItem"
    assert result["version"] == health["version"]
    docs = json.loads(get("/api/docs?q=React+useState&mode=hybrid"))
    assert docs["results"][0]["source"].startswith("https://react.dev/")
    symbol = json.loads(get("/api/docs?q=Python+docs+asyncio.wait_for&mode=hybrid&k=1"))
    assert symbol["results"][0]["api"] == "asyncio.wait_for"
    assert b"Developer API" in get("/api-docs.html")
    print(url, health, result["elapsed_ms"], "ms")
    if health["elapsed_ms"] > 2000:
        print("::warning::Health lookup exceeded two seconds")


if __name__ == "__main__":
    url = sys.argv[1].rstrip("/")
    production = "--production" in sys.argv
    attempts = 6 if production else 2
    for attempt in range(attempts):
        try:
            probe()
            break
        except (OSError, AssertionError, ValueError, KeyError, IndexError) as e:
            print("Health check failed", type(e).__name__, str(e)[:120], flush=True)
            if attempt + 1 == attempts:
                print("::error::QueryMesh health checks failed. See OPERATIONS.md.")
                raise
            time.sleep(12 if production else 5)
