"""A read-only, block-compressed inverted index. No runtime package dependencies."""

from collections import Counter, defaultdict
from functools import lru_cache
import hashlib
from heapq import nsmallest
import json
from math import log1p
from pathlib import Path
import re
import struct
import zlib

ROOT = Path(__file__).resolve().parent / "data"
PARTS = 3
BLOCK = 128
STOP = set(
    "the that an a and is for to of what how when in i as using on can by your this at it or if you will do be are from with amazon aws web services".split()
)
CAMEL = re.compile(r"(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])")
PAIR = struct.Struct("<HB")
WIDE_PAIR = struct.Struct("<IB")


def words(text):
    for token in re.findall("[a-zA-Z0-9]+", text):
        for term in dict.fromkeys(
            [token.lower(), *CAMEL.sub(" ", token).lower().split()]
        ):
            if 1 < len(term) <= 60 and term not in STOP:
                yield term


def identity(row):
    return "/".join((row[0], row[2], row[3]))


def part(row):
    return (
        int.from_bytes(hashlib.sha256(identity(row).encode()).digest()[:4], "big")
        % PARTS
    )


def coded(obj):
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode()


def frequencies(row):
    service, _, kind, label, body = row
    return Counter(words(f"{service} {service} {label} {label} {label} {body}"))


def top(items, k):
    return nsmallest(k, items, key=lambda d: (-d["score"], d["id"]))


class Shard:
    def __init__(self, number, root=ROOT):
        self.number = number
        self.data = (root / f"{number}.pack").read_bytes()
        (header_len,) = struct.unpack_from("<I", self.data)
        self.base = header_len + 4
        self.info, self.blocks, self.postings, self.lengths, self.labels = json.loads(
            zlib.decompress(self.data[4 : self.base])
        )
        self.pair = (
            WIDE_PAIR if self.info.get("posting_bytes") == WIDE_PAIR.size else PAIR
        )
        self.services = set(json.loads((root / "services.json").read_text()))
        self.actions = {
            (s, name): i
            for i, (s, name, kind) in enumerate(self.labels)
            if kind == "operation"
        }
        if self.info["part"] != number:
            raise ValueError("wrong shard")

    def read(self, span):
        pos, length = span[:2]
        return zlib.decompress(self.data[self.base + pos : self.base + pos + length])

    @lru_cache(maxsize=48)
    def block(self, key):
        return json.loads(self.read(self.blocks[key]))

    def article(self, i):
        return self.block(i // BLOCK)[i % BLOCK]

    def query(self, q, k=8, hybrid=False):
        terms = list(dict.fromkeys(words(q)))[:12]
        scores = defaultdict(float)
        for term in terms:
            entry = self.postings.get(term)
            if not entry:
                continue
            df = entry[2]
            idf = log1p((self.info["count"] - df + 0.5) / (df + 0.5))
            avg = self.info["average"]
            for i, tf in self.pair.iter_unpack(self.read(entry)):
                scores[i] += (
                    idf
                    * (2.2 * tf)
                    / (tf + 1.2 * (0.25 + 0.75 * self.lengths[i] / avg))
                )
        # Long API contracts otherwise lose to short descriptions mentioning them.
        raw = set(re.findall(r"[a-z0-9_.-]+", q.lower()))
        # Match spaced action names, including common ways to describe SDK calls.
        aliases = {
            "read": "get",
            "write": "put",
            "remove": "delete",
            "upload": "put",
            "download": "get",
        }
        names = {a + b for a, b in zip(terms, terms[1:])}
        names.update(
            aliases.get(a, a) + ("object" if b == "file" and "s3" in raw else b)
            for a, b in zip(terms, terms[1:])
        )
        if "lambda" in raw and "run" in raw and "function" in raw:
            names.add("invoke")
        for i in scores:
            service, label, kind = self.labels[i]
            if label in raw:
                scores[i] += 30 if kind == "operation" else 14
            elif kind == "operation" and label in names:
                scores[i] += 26
            if service in raw:
                scores[i] += 16
        semantic = {}
        if hybrid:
            from mesh.vectors import store

            semantic = store("aws").rank(terms, self.info["version"], self.number)
            for idx, sim in semantic.items():
                if idx in scores or sim >= 0.875:
                    scores[idx] += 5 * (sim - 0.65)
        inferred = set()
        if hybrid:
            from mesh.intent import infer

            for pair in infer(q, self.services):
                i = self.actions.get(pair)
                if i is not None:
                    inferred.add(i)
                    scores[i] += 40
        # IDs follow the global lexical order of service, kind and name.
        results = []
        for i in nsmallest(k, scores, key=lambda n: (-scores[n], n)):
            row = self.article(i)
            service, date, kind, label, body = row
            name = f"{service} · {label}"
            source = f"https://github.com/boto/botocore/blob/{self.info['release']}/botocore/data/{service}/{date}/service-2.json"
            results.append(
                dict(
                    id=identity(row),
                    title=name,
                    api=label,
                    service=service,
                    kind=kind,
                    score=scores[i],
                    semantic=semantic.get(i),
                    inferred=i in inferred,
                    snippet=body[:1300],
                    source=source,
                )
            )
        return results
