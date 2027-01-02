"""Allowlisted query-free service measurements, one event per HTTP lookup."""

import json
import os
import time
import uuid


def observe(role, status, reply, start, replica=False, exception=None):
    worker = isinstance(role, int)
    service = ("replica" if replica else "primary") + str(role) if worker else role
    cache = reply.get("cache", "none")
    event = dict(
        event="querymesh.http",
        request_id=uuid.uuid4().hex,
        service=service,
        status=status,
        duration_ms=round((time.monotonic() - start) * 1000, 2),
        version=reply.get("version"),
        complete=reply.get("complete"),
        hits=len(reply.get("results", [])),
        cache=cache,
        missing=reply.get("missing", []),
        failover=[] if cache in ("memory", "redis") else reply.get("failover", []),
    )
    if exception:
        event["exception"] = exception
    if os.getenv("VERCEL") == "1" or os.getenv("QM_LOG") == "1":
        print(json.dumps(event, separators=(",", ":")), flush=True)
    return event
