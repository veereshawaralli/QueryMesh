"""Cache complete public reference hits only. Do not persist raw queries."""

from collections import OrderedDict
import hashlib, json, os, time, urllib.request
from functools import lru_cache
from threading import Lock

TTL = 60
memory = OrderedDict()
guard = Lock()


@lru_cache(maxsize=1)
def client(url):
    import redis

    return redis.Redis.from_url(
        url,
        socket_connect_timeout=0.35,
        socket_timeout=0.35,
        retry=redis.retry.Retry(redis.backoff.NoBackoff(), 0),
    )


def remote(key, value=None):
    url = os.getenv("REDIS_URL")
    if url:
        conn = client(url)
        return conn.get(key) if value is None else conn.setex(key, TTL, value)
    endpoint = os.getenv("UPSTASH_REDIS_REST_URL", "")
    token = os.getenv("UPSTASH_REDIS_REST_TOKEN", "")
    if endpoint.startswith("https://") and token:
        command = ["GET", key] if value is None else ["SETEX", key, TTL, value]
        req = urllib.request.Request(
            endpoint,
            data=json.dumps(command).encode(),
            headers={
                "Authorization": "Bearer " + token,
                "Content-Type": "application/json",
            },
        )
        with urllib.request.urlopen(req, timeout=0.6) as res:
            return json.load(res)["result"]


def cached(identity, q, tokens, fetch):
    started = time.monotonic()
    key = "qm:v2:" + hashlib.sha256(json.dumps(identity).encode()).hexdigest()
    with guard:
        stamp, raw = memory.get(key, (0, None))
        raw = raw if stamp > started else None
    source = "memory"
    if not raw:
        try:
            raw = remote(key)
            source = "redis"
        except Exception:
            raw = None
    if raw:
        try:
            hit = json.loads(raw)
            if hit.get("complete") and isinstance(hit["results"], list):
                return 200, dict(
                    hit,
                    query=q,
                    tokens=tokens,
                    cache=source,
                    shard_ms={},
                    elapsed_ms=round(1000 * (time.monotonic() - started), 2),
                )
        except (ValueError, AttributeError, KeyError, TypeError):
            pass
    status, data = fetch()
    if status == 200 and data.get("complete"):
        payload = json.dumps(
            {
                k: v
                for k, v in data.items()
                if k not in ("query", "tokens", "shard_ms", "elapsed_ms")
            }
        )
        with guard:
            memory[key] = (time.monotonic() + TTL, payload)
            if len(memory) > 256:
                memory.popitem(last=False)
        try:
            remote(key, payload)
        except Exception:
            pass
        data["cache"] = "miss"
    return status, data
