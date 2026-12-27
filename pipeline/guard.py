"""Keep the last good release if any feed unexpectedly shrinks or changes host."""

from collections import Counter
import subprocess
import json
import gzip
from urllib.parse import urlsplit
from pipeline.catalog import FEEDS, DEST


def guard(before, after):
    old = Counter(row[0] for row in before)
    new = Counter(row[0] for row in after)
    for name in FEEDS:
        if new[name] < max(30, old[name] * 0.85) or new[name] > old[name] * 1.5:
            raise ValueError(f"Unexpected feed size for {name}")
    for feed, title, url in after:
        addr = urlsplit(url)
        if (
            not title.strip()
            or addr.netloc != urlsplit(FEEDS[feed]).netloc
            or addr.scheme != "https"
            or len(url) > 1500
        ):
            raise ValueError("Invalid metadata")
    if len(set(row[2] for row in after)) != len(after):
        raise ValueError("duplicate link")
    print(new)


if __name__ == "__main__":
    previous = subprocess.check_output(["git", "show", "HEAD:" + str(DEST)])
    guard(
        json.loads(gzip.decompress(previous)),
        json.loads(gzip.decompress(DEST.read_bytes())),
    )
