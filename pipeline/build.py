"""Build an immutable, dependency-free set of search shards."""

import hashlib
import resource
import time
import json
import struct
import zlib
from collections import Counter, defaultdict
from pathlib import Path
from tempfile import TemporaryDirectory
from mesh.index import (
    ROOT,
    PARTS,
    BLOCK,
    PAIR,
    WIDE_PAIR,
    coded,
    part,
    identity,
    frequencies,
)
from pipeline.crawl import VERSION


def select(rows, limit=None):
    seen = set()
    groups = {"operation": [], "type": [], "field": []}
    for r in rows:
        groups[r[2]].append(r)
    # Prefer operations and structures, then resolve duplicate field text in stable order.
    groups["field"].sort(key=lambda r: hashlib.sha256(identity(r).encode()).digest())
    for records in groups.values():
        for row in records:
            key = hashlib.sha256(row[4].casefold().encode()).digest()
            if key not in seen:
                seen.add(key)
                yield row
                if len(seen) == limit:
                    return


def build(rows, root):
    rows = sorted(rows, key=identity)
    assert len({identity(r) for r in rows}) == len(rows) > 0
    # Choose the format before writing any posting. Skewed partitions can
    # exceed the old 16-bit ID ceiling even when the average fits.
    sizes = Counter(part(row) for row in rows)
    pair = WIDE_PAIR if max(sizes.values()) > 65536 else PAIR
    digest = hashlib.sha256()
    docs = [[] for _ in range(PARTS)]
    lengths = [[] for _ in range(PARTS)]
    lists = [defaultdict(bytearray) for _ in range(PARTS)]
    df = Counter()
    for row in rows:
        n = part(row)
        counts = frequencies(row)
        df.update(counts.keys())
        for key, count in counts.items():
            lists[n][key].extend(pair.pack(len(docs[n]), min(count, 255)))
        lengths[n].append(sum(counts.values()))
        digest.update(coded(row) + b"\n")
        docs[n].append(row)
    meta = dict(
        version=digest.hexdigest()[:20],
        count=len(rows),
        posting_bytes=pair.size,
        release=VERSION,
        average=sum(map(sum, lengths)) / len(rows),
        vocabulary=len(df),
        kinds=dict(Counter(r[2] for r in rows)),
        services=len({r[0] for r in rows}),
    )
    root.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory(dir=root) as tmp:
        path = Path(tmp)
        hashes = []
        for n, group in enumerate(docs):
            payload = bytearray()

            def add(raw):
                offset = len(payload)
                payload.extend(zlib.compress(raw, 6))
                return [offset, len(payload) - offset]

            blocks = [
                add(coded(group[i : i + BLOCK])) for i in range(0, len(group), BLOCK)
            ]
            postings = {t: add(raw) + [df[t]] for t, raw in sorted(lists[n].items())}
            labels = [(row[0].lower(), row[3].lower(), row[2]) for row in group]
            header = zlib.compress(
                coded([{**meta, "part": n}, blocks, postings, lengths[n], labels])
            )
            data = struct.pack("<I", len(header)) + header + payload
            (path / f"{n}.pack").write_bytes(data)
            hashes.append(hashlib.sha256(data).hexdigest())
        meta.update(shards=list(map(len, docs)), sha256=hashes)
        (path / "manifest.json").write_text(json.dumps(meta, indent=2) + "\n")
        for n in range(PARTS):
            (path / f"{n}.pack").replace(root / f"{n}.pack")
        (root / "services.json").write_text(
            json.dumps(sorted({r[0].lower() for r in rows})) + "\n"
        )
        (path / "manifest.json").replace(root / "manifest.json")
    return meta


if __name__ == "__main__":
    start = time.monotonic()
    from pipeline.crawl import records, release

    subset = list(select(records(release())))
    if len(subset) != 193099:
        raise ValueError("Unexpected distinct count for reviewed SDK release")
    print(build(subset, ROOT))
    print(
        "seconds",
        round(time.monotonic() - start, 2),
        "maxrss",
        resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
        "pack bytes",
        sum(p.stat().st_size for p in ROOT.glob("*.pack")),
    )
