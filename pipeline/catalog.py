"""Build a compressed official documentation directory. No copied article bodies."""

import re
import json
import gzip
import zlib
import urllib.request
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


def read(feed):
    req = urllib.request.Request(
        FEEDS[feed], headers={"User-Agent": "QueryMesh/2.0 (+https://querymesh.tech)"}
    )
    with urllib.request.urlopen(req, timeout=35) as res:
        data = res.read(10_000_001)
    if len(data) > 10_000_000:
        raise ValueError("Oversize catalog")
    return data


def links(feed, data):
    if feed == "Python":
        lines = zlib.decompress(data.split(b"\n", 4)[4]).decode().splitlines()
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


def collect(feed):
    items = {}
    for label, path in links(feed, read(feed)):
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


if __name__ == "__main__":
    with ThreadPoolExecutor(max_workers=5) as pool:
        groups = list(pool.map(collect, FEEDS))
    print({g[0][0]: len(g) for g in groups})
    data = json.dumps(
        sum(groups, []), ensure_ascii=False, separators=(",", ":")
    ).encode()
    tmp = DEST.with_suffix(".tmp")
    tmp.write_bytes(gzip.compress(data, mtime=0))
    tmp.replace(DEST)
