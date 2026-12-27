import asyncio
import shutil

import numpy as np
import pytest

from engine.cluster import spawn, stop, wait_ready, workers
from engine.index import DEFAULT_STORE, SAMPLES, active, build, read_articles
from engine.ranking import fuse
from engine.service import Service
from engine.vectors import DIM, Vectors, matrix_path, model_dir, prepare
from tools.ports import free_range


def test_fusion():
    kw = [
        dict(num=1, score=10.0, terms={"python": 10.0}),
        dict(num=2, score=3.0, terms={"python": 3.0}),
    ]
    vec = [dict(num=2, score=0.7), dict(num=3, score=0.6)]
    results = fuse(kw, vec, 3)
    assert [r["num"] for r in results] == [2, 1, 3]
    assert results[0]["score"] == pytest.approx(1 / 62 + 1 / 61, abs=1e-12)
    assert results[0]["fusion"]["vector"]["score"] == 0.7
    assert results[0]["terms"] == {"python": 3.0}


def test_tied_vectors(tmp_path):
    pytest.importorskip("faiss")
    path = tmp_path / "example.sqlite"
    batch = np.zeros((100, DIM), dtype=np.float32)
    batch[:, 0] = 1.0
    np.save(matrix_path(path), batch)
    index = Vectors(path, np.arange(99, -1, -1), 100)
    assert [x["num"] for x in index.search(batch[0], 10)] == list(range(10))


def test_real_hybrid(tmp_path):
    for pkg in ("onnxruntime", "tokenizers", "faiss"):
        pytest.importorskip(pkg)
    try:
        source = model_dir(DEFAULT_STORE)
    except FileNotFoundError:
        pytest.skip("Requires a local model. Run python -m engine vectors first.")
    shutil.copytree(source, tmp_path / "model")
    docs = list(read_articles(SAMPLES))
    build(tmp_path, docs)
    assert prepare(active(tmp_path))["encoded"] == len(docs)
    assert prepare(active(tmp_path))["reused"] == len(docs)
    base = free_range(3)

    async def check(procs):
        service, local = Service(tmp_path, base, 1200), Service(tmp_path)
        try:
            assert local.hybrid and service.hybrid
            for q in [
                "How do I stop waiting for a slow coroutine?",
                "sql null values",
                "temporary shelving uncommitted work",
                "undo a published patch",
                "header",
            ]:
                left = await local.query(q, 10, "hybrid", True)
                right = await service.query(q, 10, "hybrid", True)
                assert right["mode"] == "hybrid" and right["complete"]
                assert left["results"] == right["results"]
                for hit in right["results"]:
                    assert hit["score"] == pytest.approx(
                        sum(f["points"] for f in hit["fusion"].values())
                    )
            for q, expected in [("os.getenv", "env"), ("If-None-Match", "http-304"),
                                ("rust borrow checker", None)]:
                r = await service.query(q, 5, "hybrid", True)
                assert r["complete"]
                assert r["semantic_check"]["abstained"] == (expected is None)
                assert [d["id"] for d in r["results"]] == ([expected] if expected else [])
                assert (await local.query(q, 5, "hybrid", True))["results"] == r["results"]
            stop(procs[0])
            assert (await service.query("asyncio", mode="hybrid"))["missing"] == [0]
            procs[0] = spawn(tmp_path, base, 0)
            wait_ready(procs[0], base)
            assert (await service.query("asyncio", mode="hybrid"))["complete"]
        finally:
            await service.close()

    with workers(tmp_path, base) as procs:
        asyncio.run(check(procs))
    docs[0] = docs[0].model_copy(update={"body": "A changed article"})
    build(tmp_path, docs)
    assert not Service(tmp_path).hybrid
    assert prepare(active(tmp_path))["encoded"] == 1
    (tmp_path / "model" / "model.onnx").unlink()
    assert not Service(tmp_path).hybrid
