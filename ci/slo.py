"""Summarize exported querymesh.http JSON lines from one reporting window."""

import json
import math
import sys


def summarize(events):
    requests = [
        r
        for r in events
        if r.get("event") == "querymesh.http"
        and r["service"] == "search"
        and not 400 <= r["status"] < 500
    ]
    if not requests:
        raise ValueError("No eligible AWS coordinator events")
    good = [r for r in requests if r["status"] == 200 and r["complete"]]
    times = sorted(r["duration_ms"] for r in good)
    return dict(
        requests=len(requests),
        complete_rate=len(good) / len(requests),
        p95_ms=times[math.ceil(0.95 * len(times)) - 1] if times else None,
        failovers=sum(bool(r["failover"]) for r in requests),
        cache_hits=sum(r["cache"] in ("memory", "redis") for r in good),
    )


if __name__ == "__main__":
    report = summarize(json.loads(line) for line in sys.stdin if line.strip())
    print(json.dumps(report))
    if (
        report["complete_rate"] < 0.995
        or report["p95_ms"] is None
        or report["p95_ms"] > 2000
    ):
        raise SystemExit("Search objective missed. See OPERATIONS.md")
