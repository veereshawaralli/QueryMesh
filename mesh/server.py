"""Independent shard functions, a deadline-bound coordinator and local HTTP adapters."""

import json
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, wait
from functools import lru_cache
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlencode, urlsplit

from mesh.telemetry import observe
from mesh.index import ROOT, PARTS, Shard, top, words

META = json.loads((ROOT / "manifest.json").read_text())
POOL = ThreadPoolExecutor(max_workers=18)
NODES = tuple(f"https://www.querymesh.tech/api/shard{i}" for i in range(PARTS))
REPLICAS = tuple(f"https://www.querymesh.tech/api/replica{i}" for i in range(PARTS))
BUDGET = 4.0


@lru_cache(maxsize=PARTS)
def load(number):
    return Shard(number)


def local(number, q, k, hybrid=False):
    start = time.monotonic()
    result = load(number).query(q, k, hybrid)
    return dict(
        part=number,
        version=META["version"],
        results=result,
        elapsed_ms=round((time.monotonic() - start) * 1000, 2),
    )


def call(url, q, k, deadline, hybrid):
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise TimeoutError
    params = urlencode(
        dict(q=q, k=k, v=META["version"], mode="hybrid" if hybrid else "keyword")
    )
    with urllib.request.urlopen(url + "?" + params, timeout=remaining) as response:
        return json.loads(response.read(200000))


def backups(urls):
    # Local test clusters must never fall through to production.
    if urls == NODES:
        return REPLICAS
    return tuple(getattr(urls, "replicas", ()))


def valid_group(group, i):
    return (
        isinstance(group, dict)
        and group.get("part") == i
        and group.get("version") == META["version"]
        and isinstance(group.get("elapsed_ms"), (int, float))
        and isinstance(group.get("results"), list)
        and all(
            isinstance(h, dict)
            and isinstance(h.get("id"), str)
            and isinstance(h.get("score"), (int, float))
            for h in group["results"]
        )
    )


def search(q, k, urls=NODES, budget=BUDGET, hybrid=False, replicas=None):
    start = time.monotonic()
    deadline = start + budget
    replicas = backups(urls) if replicas is None else replicas
    if len(urls) != PARTS or (replicas and len(replicas) != PARTS):
        raise ValueError("One endpoint per shard is required")
    times = {}
    candidates = []
    failover = []

    def attempt(nodes, indices, until, secondary):
        tasks = {POOL.submit(call, nodes[i], q, k, until, hybrid): i for i in indices}
        done, pending = wait(tasks, timeout=max(0, until - time.monotonic()))
        for task in pending:
            task.cancel()
        for task in done:
            i = tasks[task]
            if task.cancelled() or task.exception():
                continue
            group = task.result()
            if not valid_group(group, i):
                continue
            times[i] = group["elapsed_ms"]
            candidates.extend(group["results"])
            if secondary:
                failover.append(i)

    attempt(urls, range(PARTS), start + 0.65 * budget if replicas else deadline, False)
    if replicas and len(times) < PARTS:
        attempt(replicas, [i for i in range(PARTS) if i not in times], deadline, True)
    missing = sorted(set(range(PARTS)) - times.keys())
    if not times:
        return 503, dict(
            detail="No reference shard responded. Retry in a moment.", missing=missing
        )
    hits = top(candidates, k)
    return 200, dict(
        query=q,
        results=hits,
        version=META["version"],
        tokens=list(dict.fromkeys(words(q)))[:12],
        documents=META["count"],
        complete=not missing,
        missing=missing,
        responded=sorted(times),
        failover=sorted(failover),
        shard_ms=times,
        elapsed_ms=round((time.monotonic() - start) * 1000, 2),
    )


def route(role, target, urls=NODES):
    if len(target) > 3000:
        return 414, {"detail": "Request too long"}
    if role == "config":
        import os, re

        client = os.getenv(
            "GOOGLE_CLIENT_ID",
            "438633081316-vg812jbb81cgr8ogbfih34bmof1to60s.apps.googleusercontent.com",
        )
        return 200, {
            "clientId": client
            if re.fullmatch(r"[A-Za-z0-9_-]+\.apps\.googleusercontent\.com", client)
            else ""
        }
    if role == "health":
        began = time.monotonic()
        code, reply = search("s3 GetObject", 1, urls)
        ready = bool(
            code == 200
            and reply["complete"]
            and reply["results"]
            and reply["results"][0]["id"] == "s3/operation/GetObject"
        )
        return (200 if ready else 503), dict(
            status="ok" if ready else "degraded",
            release=33,
            complete=ready,
            responded=reply.get("responded", []),
            documents=META["count"],
            version=META["version"],
            missing=reply["missing"],
            failover=reply.get("failover", []),
            shard_ms=reply.get("shard_ms", {}),
            elapsed_ms=round(1000 * (time.monotonic() - began), 2),
        )
    args = parse_qs(urlsplit(target).query, keep_blank_values=True)
    q = args.get("q", [""])[0].strip()
    k = args.get("k", ["8"])[0]
    if (
        not q
        or len(q) > 180
        or not list(words(q))
        or not k.isascii()
        or not k.isdigit()
        or len(k) > 2
        or not 1 <= int(k) <= 10
    ):
        return 400, {
            "detail": "Enter a searchable term up to 180 characters and k between 1 and 10."
        }
    hybrid = args.get("mode", ["keyword"])[0] == "hybrid"
    if role == "docs":
        from mesh.catalog import find

        return 200, find(q, int(k), hybrid)
    if role == "search":
        from mesh.cache import cached

        return cached(
            ["ranking-25", META["version"], urls, backups(urls), q, k, hybrid],
            q,
            list(dict.fromkeys(words(q)))[:12],
            lambda: search(q, int(k), urls, hybrid=hybrid),
        )
    if args.get("v", [META["version"]])[0] != META["version"]:
        return 409, {"detail": "Snapshot changed"}
    return 200, local(role, q, int(k), hybrid)


class Endpoint(BaseHTTPRequestHandler):
    role = "search"
    nodes = NODES
    replica = False

    def do_GET(self):
        start = time.monotonic()
        exception = None
        try:
            status, obj = route(self.role, self.path, self.nodes)
        except Exception as err:
            # URLs and exception messages can include user input.
            exception = type(err).__name__
            status, obj = 500, {"detail": "Search unavailable. Retry in a moment."}
        event = observe(self.role, status, obj, start, self.replica, exception)
        raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("X-QueryMesh-Request", event["request_id"])
        self.send_header("Server-Timing", f"querymesh;dur={event['duration_ms']}")
        self.send_header(
            "Access-Control-Expose-Headers", "X-QueryMesh-Request, Server-Timing"
        )
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        try:
            self.wfile.write(raw)
        except (BrokenPipeError, ConnectionResetError):
            # A superseded search can disconnect during server work.
            return

    def log_message(self, *args):
        pass
