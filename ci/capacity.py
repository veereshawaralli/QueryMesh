"""An isolated posting-width stress test. Never changes the release index."""

from pathlib import Path
import resource
from tempfile import TemporaryDirectory
import time
from mesh.index import Shard, WIDE_PAIR
from pipeline.build import build


def fixture(n):
    # Grouped digits bound the vocabulary. This exercises the number of
    # documents and posting offsets, not realistic vocabulary or text lengths.
    for i in range(n):
        key = f"{i // 1000:03}_{i % 1000:03}"
        yield ["fixture", "test", "field", "Entry_" + key, "Example value " + key]


if __name__ == "__main__":
    with TemporaryDirectory() as tmp:
        start = time.monotonic()
        root = Path(tmp)
        meta = build(fixture(1_000_000), root)
        print(
            "build seconds",
            round(time.monotonic() - start, 2),
            "maxrss",
            resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
            "pack bytes",
            sum(p.stat().st_size for p in root.glob("*.pack")),
            flush=True,
        )
        assert meta["posting_bytes"] == WIDE_PAIR.size
        for i, size in enumerate(meta["shards"]):
            shard = Shard(i, root)
            ids = shard.pair.iter_unpack(shard.read(shard.postings["entry"]))
            assert all(j == doc for j, (doc, _) in enumerate(ids))
            assert len(shard.read(shard.postings["entry"])) == size * WIDE_PAIR.size
            assert len(shard.labels) == size and size > 65536
            last = shard.article(size - 1)
            assert shard.query(last[3], 1)[0]["api"] == last[3]
            del shard
        print("Verified", meta["shards"], "total", meta["count"])
