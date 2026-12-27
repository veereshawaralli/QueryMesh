"""Run with python -m engine from the repository root."""

import argparse
import asyncio
import json
from contextlib import nullcontext
from pathlib import Path

from .cluster import worker, workers
from .index import (
    DEFAULT_STORE,
    MAX_QUERY,
    SAMPLES,
    SHARDS,
    active,
    build,
    read_articles,
    terms,
)
from .service import Service


def main():
    parser = argparse.ArgumentParser(description="QueryMesh local search")
    parser.add_argument("--store", type=Path, default=DEFAULT_STORE)
    sub = parser.add_subparsers(dest="action", required=True)
    ingest = sub.add_parser("index", help="Import a complete Markdown/JSONL collection")
    ingest.add_argument("path", nargs="?", type=Path, default=SAMPLES)
    sub.add_parser(
        "vectors", help="Download a local sentence encoder and prepare hybrid search"
    )
    ask = sub.add_parser("query")
    ask.add_argument("--hybrid", action="store_true")
    ask.add_argument("text")
    ask.add_argument("-k", type=int, default=5, choices=range(1, 21))
    ask.add_argument("--explain", action="store_true")
    serve = sub.add_parser(
        "demo", help="Serve the current index or seed it on first launch"
    )
    serve.add_argument("--port", type=int, default=8000)
    mode = serve.add_mutually_exclusive_group()
    mode.add_argument(
        "--cluster", action="store_true", help="Launch three workers with the demo"
    )
    mode.add_argument(
        "--connect", action="store_true", help="Use independently started workers"
    )
    serve.add_argument("--deadline-ms", type=int, default=400)
    shard = sub.add_parser("worker", help="Start one worker on base port + shard ID")
    shard.add_argument("part", type=int, choices=range(SHARDS))
    for command in (serve, shard):
        command.add_argument("--base-port", type=int, default=9100)
    args = parser.parse_args()
    if args.action == "index":
        print(json.dumps(build(args.store, read_articles(args.path)), indent=2))
        return
    if not (args.store / "CURRENT").is_file():
        if args.action == "worker":
            parser.error("Run python -m engine index before starting workers")
        build(args.store, read_articles(SAMPLES))
    if args.action == "vectors":
        from .vectors import prepare

        try:
            print(json.dumps(prepare(active(args.store)), indent=2))
        except (OSError, ValueError, ImportError) as exc:
            parser.error(f"Check the download and requirements-hybrid.txt. {exc}")
        return
    if args.action == "query":
        if len(args.text) > MAX_QUERY or not terms(args.text):
            parser.error(f"Enter a searchable query of up to {MAX_QUERY} characters")
        reply = asyncio.run(
            Service(args.store).query(
                args.text, args.k, "hybrid" if args.hybrid else "keyword", args.explain
            )
        )
        print(json.dumps(reply, indent=2))
        return
    import uvicorn

    from .api import application

    if not 1 <= args.base_port <= 65536 - SHARDS:
        parser.error("Invalid worker port range")
    if args.action == "worker":
        uvicorn.run(
            worker(args.store, args.part),
            host="127.0.0.1",
            port=args.base_port + args.part,
            log_level="warning",
        )
        return
    base = args.base_port if args.cluster or args.connect else None
    if not 1 <= args.deadline_ms <= 60000 or not 1 <= args.port <= 65535:
        parser.error("Choose a valid port and deadline in 1…60000 ms")
    if base and base <= args.port < base + SHARDS:
        parser.error("Overlapping worker and HTTP ports")
    with workers(args.store, base) if args.cluster else nullcontext():
        service = Service(args.store, base, args.deadline_ms)
        uvicorn.run(
            application(service), host="127.0.0.1", port=args.port, access_log=False
        )


if __name__ == "__main__":
    main()
