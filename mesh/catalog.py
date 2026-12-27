import gzip, json, time, hashlib
from functools import lru_cache
from mesh.index import ROOT, words, top


@lru_cache(maxsize=1)
def load():
    raw = gzip.decompress((ROOT / "catalog.gz").read_bytes())
    rows = json.loads(raw)
    return [(f, t, u, set(words(t))) for f, t, u in rows], hashlib.sha256(
        raw
    ).hexdigest()[:16]


def find(q, k, hybrid=False):
    start = time.monotonic()
    rows, version = load()
    terms = list(dict.fromkeys(words(q)))[:12]
    from mesh.vectors import store

    semantic = store("docs").rank(terms, version, 0) if hybrid else {}
    matches = []
    feeds = {
        x.lower() for x in ("Python", "React", "Docker", "Java", "Kubernetes")
    } & set(terms)
    keys = set(terms) - feeds
    for i, (feed, title, url, tokens) in enumerate(rows):
        if feeds and feed.lower() not in feeds:
            continue
        count = len(keys & tokens)
        if keys and not count and semantic.get(i, 0) < 0.875:
            continue
        score = (
            3 * semantic.get(i, 0)
            + count * 10
            + count / (1 + len(tokens))
            + (5 if q.lower() in title.lower() else 0)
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
