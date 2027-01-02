"""Check the actual user-facing endpoint, with a second attempt for cold starts."""

import json
import sys
import time
from urllib.request import urlopen

url = sys.argv[1].rstrip("/")


def get(path):
    with urlopen(url + path, timeout=15) as response:
        return response.read()


def probe():
    assert b"AWS reference" in get("/")
    health = json.loads(get("/api/health"))
    assert health["status"] == "ok" and health["documents"] == 193099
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


if __name__ == "__main__":
    try:
        probe()
    except (OSError, AssertionError, ValueError, KeyError, IndexError):
        time.sleep(5)
        probe()
