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


# Bound lock storage even when queries are unique. A contended stripe can
# bypass the cache rather than wait beyond one coordinator deadline.
stripes = [Lock() for _ in range(256)]


def remember(key, payload, remaining):
    with guard:
        memory[key] = (time.monotonic() + min(TTL, remaining), payload)
        memory.move_to_end(key)
        while len(memory) > 256:
            memory.popitem(last=False)


def cached(identity, q, tokens, fetch):
    started = time.monotonic()
    digest = hashlib.sha256(json.dumps(identity).encode()).hexdigest()
    key = "qm:v3:" + digest

    def lookup(source):
        if source == "memory":
            with guard:
                stamp, raw = memory.get(key, (0, None))
                if stamp <= time.monotonic():
                    memory.pop(key, None)
                    return
                memory.move_to_end(key)
        else:
            try:
                raw = remote(key)
            except Exception:
                return
        if not raw:
            return
        try:
            entry = json.loads(raw)
            remaining = entry["until"] - time.time()
            hit = entry["hit"]
            if not (
                0 < remaining <= TTL
                and hit.get("complete") is True
                and isinstance(hit["results"], list)
            ):
                return
        except (ValueError, AttributeError, KeyError, TypeError):
            return
        if source == "redis":
            remember(key, raw, remaining)
        return 200, dict(
            hit,
            query=q,
            tokens=tokens,
            cache=source,
            shard_ms={},
            elapsed_ms=round(1000 * (time.monotonic() - started), 2),
        )

    result = lookup("memory")
    if result:
        return result
    stripe = stripes[int(digest[:2], 16)]
    if not stripe.acquire(timeout=4.8):
        return fetch()
    try:
        result = lookup("memory") or lookup("redis")
        if result:
            return result
        status, data = fetch()
        if status == 200 and data.get("complete"):
            hit = {
                k: v
                for k, v in data.items()
                if k not in ("query", "tokens", "shard_ms", "elapsed_ms", "cache")
            }
            payload = json.dumps(
                dict(until=time.time() + TTL, hit=hit), separators=(",", ":")
            )
            remember(key, payload, TTL)
            try:
                remote(key, payload)
            except Exception:
                pass
            data["cache"] = "miss"
        return status, data
    finally:
        stripe.release()
