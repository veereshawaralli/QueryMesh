import gzip, json, time, hashlib
from functools import lru_cache
from collections import Counter
from math import log
from mesh.index import CAMEL, ROOT, words, top
import re


def identifier(text):
    # Preserve stop words in symbols such as asyncio.wait_for.
    return " ".join(re.findall(r"[a-z0-9]+", CAMEL.sub(" ", text).lower()))


def fingerprint(raw):
    return hashlib.sha256(raw).hexdigest()[:16]


@lru_cache(maxsize=1)
def load():
    raw = gzip.decompress((ROOT / "catalog.gz").read_bytes())
    rows = json.loads(raw)
    version = fingerprint(raw)
    path = ROOT / "catalog.state.gz"
    state = json.loads(gzip.decompress(path.read_bytes())) if path.exists() else {}
    if state.get("version") == version and len(state.get("entries", [])) == len(rows):
        entries = [
            (*row, set(tokens), name)
            for row, (tokens, name) in zip(rows, state["entries"])
        ]
    else:
        entries = [(f, t, u, set(words(t)), identifier(t)) for f, t, u in rows]
    df = Counter(term for _, _, _, terms, _ in entries for term in terms)
    return entries, version, df


def find(q, k, hybrid=False):
    start = time.monotonic()
    rows, version, df = load()
    terms = list(dict.fromkeys(words(q)))[:12]
    from mesh.vectors import store

    semantic = store("docs").rank(terms, version, 0) if hybrid else {}
    matches = []
    feeds = {
        x.lower() for x in ("Python", "React", "Docker", "Java", "Kubernetes")
    } & set(terms)
    keys = set(terms) - feeds
    # A discriminative term (e.g. csv) should beat a common verb such as
    # read on ties. Bound IDF so it cannot outweigh covering several terms.
    rarity = {t: log((1 + len(rows)) / (1 + df[t])) for t in keys}
    phrase = " " + identifier(q) + " "
    for i, (feed, title, url, tokens, name) in enumerate(rows):
        if feeds and feed.lower() not in feeds:
            continue
        matched = keys & tokens
        count = len(matched)
        if keys and not count and semantic.get(i, 0) < 0.875:
            continue
        score = (
            3 * semantic.get(i, 0)
            + count * 10
            + count / (1 + len(tokens))
            + min(4, sum(rarity[t] for t in matched) / 2)
            + (5 if q.lower() in title.lower() else 0)
            + (6 + min(4, name.count(" ")) if name and f" {name} " in phrase else 0)
        )
        matches.append(
            dict(
                id=url,
                api=title,
                title=feed + " · " + title,
                source=url,
                service=feed,
                kind="Documentation",
                score=score,
                semantic=semantic.get(i),
                snippet="Open the official "
                + feed
                + " documentation for "
                + title
                + ".",
            )
        )
    return dict(
        query=q,
        results=top(matches, k),
        documents=len(rows),
        version=version,
        complete=True,
        responded=[0],
        missing=[],
        tokens=terms,
        elapsed_ms=round((time.monotonic() - start) * 1000, 2),
    )
