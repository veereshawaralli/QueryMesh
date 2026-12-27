"""Reproducible API feed crawl and an optional, bounded Python docs link crawler."""

import argparse
import gzip
import hashlib
import html
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import time
import urllib.request
import urllib.parse
import urllib.robotparser
from zipfile import ZipFile
from io import BytesIO

VERSION = "1.45.8"
DIGEST = "5f17347946d1d13293c2ffba1b8c3ea614adf7a1e55f15190db1325527f05464"
AGENT = "QueryMesh/1.0 (+https://querymesh.tech)"
CACHE = Path(".work")
DOCS = "https://docs.python.org"
SAFE = re.compile(r"^/3/library/[a-zA-Z0-9_.-]+\.html$")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def fetch(url, maximum=4000000):
    req = urllib.request.Request(url, headers={"User-Agent": AGENT})
    with urllib.request.build_opener(NoRedirect()).open(req, timeout=60) as response:
        data = response.read(maximum + 1)
        if len(data) > maximum:
            raise ValueError("Response too large")
        return data


def release():
    CACHE.mkdir(exist_ok=True)
    path = CACHE / (DIGEST + ".whl")
    if not path.exists():
        page = json.loads(fetch(f"https://pypi.org/pypi/botocore/{VERSION}/json"))
        link = next(i["url"] for i in page["urls"] if i["digests"]["sha256"] == DIGEST)
        if not link.startswith("https://files.pythonhosted.org/packages/"):
            raise ValueError("Unexpected package origin")
        data = fetch(link, 30000000)
    else:
        data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise ValueError("Invalid wheel digest")
    if not path.exists():
        path.with_suffix(".tmp").write_bytes(data)
        path.with_suffix(".tmp").replace(path)
    return data


def records(data):
    # Only parse versioned public JSON files, never execute code from the wheel.
    with ZipFile(BytesIO(data)) as archive:
        files = {
            n.split("/")[2]: n
            for n in sorted(archive.namelist())
            if re.fullmatch(r"botocore/data/[\w.-]+/[\d-]+/service-2\.json\.gz", n)
        }
        for service, name in files.items():
            model = json.loads(gzip.decompress(archive.read(name)))
            version = name.split("/")[3]
            for group, kind in [("operations", "operation"), ("shapes", "type")]:
                for key, obj in sorted(model[group].items()):
                    for suffix, item in [
                        ("", obj),
                        *sorted(obj.get("members", {}).items()),
                    ]:
                        text = html.unescape(
                            re.sub("<[^>]+>", " ", item.get("documentation", ""))
                        )
                        text = " ".join(text.split())
                        if len(text) < 40:
                            continue
                        label = key + ("." + suffix if suffix else "")
                        yield [
                            service,
                            version,
                            "field" if suffix else kind,
                            label,
                            text,
                        ]


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links, self.heading, self.body = [], [], []
        self.in_title = self.in_p = False

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            dest = urllib.parse.urlsplit(
                urllib.parse.urljoin(
                    DOCS + "/3/library/", dict(attrs).get("href") or ""
                )
            )
            if (
                dest.scheme == "https"
                and dest.netloc == "docs.python.org"
                and SAFE.fullmatch(dest.path)
            ):
                self.links.append(dest.path)
        if tag == "h1":
            self.in_title = True
        if tag == "p":
            self.in_p = True

    def handle_endtag(self, tag):
        if tag == "h1":
            self.in_title = False
        if tag == "p":
            self.in_p = False

    def handle_data(self, text):
        if self.in_title:
            self.heading.append(text)
        if self.in_p:
            self.body.append(text)


def python_docs(limit):
    policy = urllib.robotparser.RobotFileParser()
    policy.parse(fetch(DOCS + "/robots.txt").decode().splitlines())
    queue, seen = ["/3/library/asyncio.html"], set()
    while queue and len(seen) < limit:
        path = queue.pop(0)
        if path in seen or not policy.can_fetch(AGENT, DOCS + path):
            continue
        seen.add(path)
        time.sleep(max(policy.crawl_delay(AGENT) or 0, 1))
        page = Page()
        page.feed(fetch(DOCS + path).decode())
        queue.extend(page.links)
        title = "".join(page.heading).strip("¶ ").strip()
        body = " ".join(" ".join(page.body).split())
        if title and body:
            yield dict(
                id="python" + path,
                title=title[:250],
                body=body[:199999],
                source=DOCS + path,
                topic="Python",
            )


def collect(entries, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_suffix(".partial")
    count = 0
    with tmp.open("w", encoding="utf8") as out:
        for row in entries:
            out.write(json.dumps(row, ensure_ascii=False) + "\n")
            count += 1
    if not count:
        raise ValueError("No documents returned")
    tmp.replace(target)
    return count


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--python-pages", type=int, choices=range(1, 31))
    args = parser.parse_args()
    if args.python_pages:
        print(collect(python_docs(args.python_pages), CACHE / "python.jsonl"))
    else:
        print(collect(records(release()), CACHE / "references.jsonl"))
