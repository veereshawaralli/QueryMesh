import math
from collections import Counter

import httpx
import pytest

from engine.api import application
from engine.index import SAMPLES, Article, active, build, read_articles, terms, words
from engine.ranking import Lexical, materialize
from engine.service import Service


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
def index(tmp_path):
    build(tmp_path, read_articles(SAMPLES))
    return Lexical(active(tmp_path))


def article(key, text):
    return Article(id=key, title="Guide", body=text)


def test_by_hand(tmp_path):
    # Every doc has three tokens including the title. For red, df=1, tf=2.
    build(tmp_path, [article("a", "red red"), article("b", "blue blue")])
    idx = Lexical(active(tmp_path))
    hit = idx.search("red", 1, True)[0]
    assert hit["score"] == pytest.approx(math.log(2) * 4.4 / 3.2, abs=1e-12)
    assert hit["terms"]["red"] == hit["score"]


@pytest.mark.parametrize(
    "q",
    [
        "How do I stop waiting for a slow coroutine?",
        "how do I time out a coroutine?",
        "asyncio.wait_for",
    ],
)
def test_timeout(index, q):
    found = materialize(index.path, index.search(q, 5), q, False)
    assert found[0]["id"] == "wait-for"


@pytest.mark.parametrize(
    "q",
    [
        "git changes commit",
        "sql left join",
        "timeout",
        "http_429",
        "git git",
        "🐙",
        "missingzz",
    ],
)
def test_reference(index, q):
    items = list(read_articles(SAMPLES))
    freqs = [Counter(words(d.text())) for d in items]
    scores = {}
    for t in terms(q):
        df = sum(t in row for row in freqs)
        avg = sum(f.total() for f in freqs) / len(items)
        for d, row in zip(items, freqs):
            if row[t]:
                idf = math.log((len(items) + 1) / (df + 0.5))
                pts = (
                    idf
                    * 2.2
                    * row[t]
                    / (row[t] + 1.2 * (0.25 + 0.75 * row.total() / avg))
                )
                scores[d.id] = scores.get(d.id, 0) + pts
    actual = index.search(q, 3, True)
    docs = materialize(index.path, actual, q, True)
    assert [d["id"] for d in docs] == sorted(scores, key=lambda i: (-scores[i], i))[:3]
    for d in docs:
        assert scores[d["id"]] == pytest.approx(d["score"], abs=1e-12)
        assert sum(d["terms"].values()) == pytest.approx(d["score"], abs=1e-12)


def test_unicode():
    assert terms("ＡＰＩ C++ C# asyncio.wait_for() HTTP_429 café ಪ್ರೀತಿ")[:5] == [
        "api",
        "c++",
        "c#",
        "asyncio.wait_for",
        "http_429",
    ]
    assert "café" in terms("CAFE\u0301")
    assert terms("🐳 ") == []


def test_snapshot(tmp_path):
    src = tmp_path / "articles"
    src.mkdir()
    a, b = src / "a.md", src / "b.md"
    a.write_text("# red\napples", encoding="utf8")
    b.write_text("# green\napples", encoding="utf8")
    first = build(tmp_path, read_articles(src))
    assert first == build(tmp_path, read_articles(src))
    frozen = Lexical(active(tmp_path))
    b.unlink()
    a.write_text("# yellow\nbananas")
    build(tmp_path, read_articles(src))
    assert len(frozen.search("apples", 5)) == 2
    assert not Lexical(active(tmp_path)).search("apples", 5)
    (src / "bad.jsonl").write_text('{"id":5}')
    with pytest.raises(ValueError, match="bad.jsonl:1"):
        build(tmp_path, read_articles(src))
    assert Lexical(active(tmp_path)).search("bananas", 1)


def test_duplicate_and_ties(tmp_path):
    docs = [article(x, "apple " + x) for x in ("zz", "xx", "yy")]
    info = build(tmp_path, docs + [article("zzz", "apple zz")])
    assert info["duplicates"] == 1
    assert build(tmp_path, docs)["version"] == info["version"]
    index = Lexical(active(tmp_path))
    hits = materialize(index.path, index.search("apple", 2), "apple", False)
    assert [h["id"] for h in hits] == ["xx", "yy"]
    with pytest.raises(ValueError):
        build(tmp_path, docs + [article("xx", "different")])
    with pytest.raises(ValueError):
        build(tmp_path, [])
    with pytest.raises(ValueError):
        article("a", "  ")
    assert active(tmp_path).stem == info["version"]


@pytest.mark.parametrize(
    "source", ["javascript:alert(1)", "file:///test", "https://name:secret@localhost"]
)
def test_invalid_sources(source):
    with pytest.raises(ValueError):
        Article(id="bad", title="hi", body="body", source=source)


@pytest.mark.anyio
async def test_http(index, tmp_path):
    app = application(Service(tmp_path), ui=None)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as c:
        for args in (
            {"q": ""},
            {"q": " "},
            {"q": "a" * 181},
            {"q": "test", "k": 21},
            {"q": "x", "mode": "bogus"},
            {"q": "x", "k": 0},
        ):
            assert (await c.get("/search", params=args)).status_code == 422
        assert (await c.get("/health")).json()["documents"] >= 30
        assert (await c.get("/source?id=missing")).status_code == 404
        assert (await c.get("/source?id=socket&version=old")).status_code == 409
        assert (await c.get("/source?id=socket")).json()["body"]
        assert (await c.get("/search?q=xyzxyz")).json()["results"] == []
        r = (await c.get("/search?q=git&mode=hybrid")).json()
        assert r["mode"] == "keyword" and "terms" not in r["results"][0]
        assert r["complete"] and r["version"] == index.meta["version"]


def test_fast_selector():
    import numpy as np

    from engine.ranking import top

    rng = np.random.default_rng(42)
    for size in [0, 1, 100, 129, 333, 5000]:
        ids = np.arange(size)
        for scores in [np.ones(size), rng.integers(1, 7, size), rng.random(size)]:
            expected = sorted((-float(scores[n]), int(n)) for n in ids)
            for k in (1, 5, 10, 40):
                assert top(ids, scores, k) == expected[:k]
