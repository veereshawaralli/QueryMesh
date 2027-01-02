"""Build a compressed official documentation directory. No copied article bodies."""

import re
import json
import gzip
import zlib
import urllib.request
from urllib.error import HTTPError
from mesh.index import coded, words
from mesh.catalog import identifier, fingerprint
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlsplit, urljoin, unquote
from html import unescape

FEEDS = {
    "Python": "https://docs.python.org/3/objects.inv",
    "Java": "https://dev.java/learn/",
    "React": "https://react.dev/llms.txt",
    "Docker": "https://docs.docker.com/sitemap.xml",
    "Kubernetes": "https://kubernetes.io/en/sitemap.xml",
}
DEST = Path("mesh/data/catalog.gz")


STATE = DEST.with_name("catalog.state.gz")


def read(feed, validators):
    req = urllib.request.Request(
        FEEDS[feed], headers={"User-Agent": "QueryMesh/2.0 (+https://querymesh.tech)"}
    )
    for name, value in validators.items():
        if name in ("If-None-Match", "If-Modified-Since"):
            req.add_header(name, value)
    try:
        with urllib.request.urlopen(req, timeout=35) as res:
            data = res.read(10_000_001)
            headers = {
                key: res.headers[name]
                for key, name in [
                    ("If-None-Match", "ETag"),
                    ("If-Modified-Since", "Last-Modified"),
                ]
                if res.headers.get(name)
            }
    except HTTPError as exc:
        if exc.code == 304 and validators:
            return None, validators
        raise
    if len(data) > 10_000_000:
        raise ValueError("Oversize catalog")
    return data, headers


def links(feed, data):
    if feed == "Python":
        parts = data.split(b"\n", 4)
        if len(parts) != 5:
            raise ValueError("Incomplete Python inventory")
        stream = zlib.decompressobj()
        content = stream.decompress(parts[4], 40_000_000)
        if not stream.eof:
            raise ValueError("Incomplete or oversized Python inventory")
        lines = content.decode().splitlines()
        for line in lines:
            name, kind, _, url, _ = line.split(" ", 4)
            if kind in (
                "py:module",
                "py:class",
                "py:function",
                "py:method",
            ) and url.startswith("library/"):
                yield name, url.replace("$", name)
        return
    text = data.decode()
    if feed == "React":
        for title, url in re.findall(
            r"\[([^\]]+)\]\((https://react.dev/[^)]+)\)", text
        ):
            yield title, url.removesuffix(".md")
        return
    urls = (
        re.findall(r'href="(/learn/[^"]+)"', text)
        if feed == "Java"
        else re.findall(r"<loc>([^<]+)</loc>", text)
    )
    for url in urls:
        path = urlsplit(url).path
        if feed == "Kubernetes" and not path.startswith("/docs/"):
            continue
        parts = unquote(path).strip("/").split("/")
        if len(parts) < 2:
            continue
        title = " / ".join(parts[-3:]).replace("-", " ")
        yield title, url


def collect(feed, data):
    items = {}
    for label, path in links(feed, data):
        url = urljoin(FEEDS[feed], unescape(path))
        parsed = urlsplit(url)
        if (
            parsed.scheme != "https"
            or parsed.netloc != urlsplit(FEEDS[feed]).netloc
            or len(label) > 180
        ):
            continue
        items[url] = [feed, unescape(label), url]
    if len(items) < 30:
        raise ValueError(f"Incomplete {feed} collection: {len(items)}")
    return sorted(items.values())


def update_index(before, after, previous):
    # URLs are the identity. Never reuse an entry after a title or feed change.
    old = {r[2]: r for r in before}
    new = {r[2]: r for r in after}
    saved = dict(zip(old, previous, strict=True)) if previous else {}
    rows = []
    reused = 0
    for row in after:
        url = row[2]
        if url in saved and old[url] == row:
            rows.append(saved[url])
            reused += 1
        else:
            rows.append([sorted(set(words(row[1]))), identifier(row[1])])
    return rows, dict(
        added=len(new.keys() - old.keys()),
        removed=len(old.keys() - new.keys()),
        changed=sum(new[u] != old[u] for u in old.keys() & new.keys()),
        reused=reused,
    )


def write(path, raw):
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(gzip.compress(raw, mtime=0))
    tmp.replace(path)


def refresh(dest=DEST, state=STATE, fetch=read):
    from pipeline.guard import guard

    raw = gzip.decompress(dest.read_bytes()) if dest.exists() else b"[]"
    before = json.loads(raw)
    prior = json.loads(gzip.decompress(state.read_bytes())) if state.exists() else {}
    if prior.get("version") != fingerprint(raw):
        prior = {}

    def visit(feed):
        data, tags = fetch(feed, prior.get("validators", {}).get(feed, {}))
        group = (
            [r for r in before if r[0] == feed] if data is None else collect(feed, data)
        )
        return group, tags

    with ThreadPoolExecutor(max_workers=5) as pool:
        groups = dict(zip(FEEDS, pool.map(visit, FEEDS)))
    after = [r for rows, _ in groups.values() for r in rows]
    if before:
        guard(before, after)
    entries, counts = update_index(before, after, prior.get("entries"))
    current = coded(after)
    if current != raw:
        write(dest, current)
    snapshot = dict(
        version=fingerprint(current),
        entries=entries,
        validators={f: v[1] for f, v in groups.items()},
    )
    if prior != snapshot:
        write(state, coded(snapshot))
    return counts


if __name__ == "__main__":
    print(refresh())
