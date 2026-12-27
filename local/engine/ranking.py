"""BM25 with global statistics and deterministic, bounded top-k selection."""

import re
from collections import defaultdict
from heapq import nsmallest
from math import log1p

import numpy as np

from .index import fetch_docs, metadata, posting_lists, rows, terms

K1 = 1.2
B = 0.75
FUSION_K = 60
DEPTH = 40


def top(ids, scores, k):
    # flatnonzero yields increasing IDs, which are in stable document ID order.
    # At the boundary retain the smallest IDs, even for an all-tied list.
    if len(ids) > max(128, 4 * k):
        values = scores[ids]
        threshold = np.partition(values, -k)[-k]
        better = ids[values > threshold]
        ties = ids[values == threshold][: k - len(better)]
        ids = np.concatenate((better, ties))
    return nsmallest(k, ((-float(scores[n]), int(n)) for n in ids))


class Lexical:
    def __init__(self, path, part=None):
        self.meta = metadata(path)
        self.part = part
        self.path = path
        count = self.meta["documents"]
        self.lengths = np.zeros(count, dtype=np.float64)
        docs = rows(path, part)
        self.ids = np.array([n for n, _ in docs], dtype=np.int64)
        self.lengths[self.ids] = [size for _, size in docs]
        self.lists = defaultdict(list)
        for term, df, pairs in posting_lists(path, part):
            ids, tf = pairs.T
            idf = log1p((count - df + 0.5) / (df + 0.5))
            norm = K1 * (1 - B + B * self.lengths[ids] / self.meta["average"])
            self.lists[term].append((ids, idf * (K1 + 1) * tf / (tf + norm)))

    def search(self, query, k, explain=False, baseline=False):
        scores = np.zeros(self.meta["documents"])
        matched = {}
        for term in terms(query):
            for ids, weights in self.lists.get(term, ()):
                scores[ids] += 1.0 if baseline else weights
                if explain:
                    matched.setdefault(term, []).append((ids, weights))
        results = []
        for negative, n in top(np.flatnonzero(scores), scores, k):
            contributions = {}
            for term, lists in matched.items():
                for ids, weights in lists:
                    ix = ids.searchsorted(np.uint32(n))
                    if ix < len(ids) and ids[ix] == n:
                        contributions[term] = 1.0 if baseline else float(weights[ix])
            results.append(dict(num=n, score=-negative, terms=contributions))
        return results


def snippet(doc, tokens, size=370):
    text = " ".join(doc["body"].split())
    if len(text) <= size:
        return text
    hit = next(
        (
            m.start()
            for m in re.finditer(r"[\w]+(?:\.[\w]+)*(?:\+\+|#)?", text)
            if m.group().casefold() in tokens
        ),
        0,
    )
    start = max(0, min(len(text) - size, hit - 70))
    return (
        ("…" if start else "")
        + text[start : start + size]
        + ("…" if start + size < len(text) else "")
    )


def ordered(lists, limit):
    return nsmallest(
        limit,
        (x for group in lists for x in group),
        key=lambda x: (-x["score"], x["num"]),
    )


def fuse(keyword, vector, k):
    fused = {}
    for method, ranking in (("keyword", keyword), ("vector", vector)):
        for rank, hit in enumerate(ranking, 1):
            n = hit["num"]
            item = fused.setdefault(n, dict(num=n, score=0.0, terms={}, fusion={}))
            contribution = 1 / (FUSION_K + rank)
            item["fusion"][method] = dict(
                rank=rank, score=hit["score"], points=contribution
            )
            item["score"] += contribution
            if method == "keyword":
                item["terms"] = hit["terms"]
    return ordered([fused.values()], k)


def materialize(path, hits, query, explain):
    docs = fetch_docs(path, [h["num"] for h in hits])
    tokens = set(terms(query))
    results = []
    for hit in hits:
        doc = docs[hit["num"]]
        result = {key: value for key, value in doc.items() if key != "body"}
        result.update(score=hit["score"], snippet=snippet(doc, tokens))
        if explain:
            result["terms"] = hit.get("terms", {})
            if "fusion" in hit:
                result["fusion"] = hit["fusion"]
        results.append(result)
    return results
