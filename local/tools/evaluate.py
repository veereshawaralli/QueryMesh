"""Read the fixed provisional judgments. No automatic parameter fitting."""

import argparse
import asyncio
import json
from math import log2
from pathlib import Path
from statistics import mean

from engine.index import (
    DEFAULT_STORE,
    ROOT,
    SAMPLES,
    fetch_docs,
    read_articles,
)
from engine.service import MIN_SIMILARITY, Service


def metrics(gold, ids):
    def dcg(grades):
        return sum((2**grade - 1) / log2(i + 2) for i, grade in enumerate(grades[:10]))

    relevance = [gold.get(key, 0) for key in ids[:10]]
    ideal = dcg(sorted(gold.values(), reverse=True))
    if not ideal:
        return None
    return dict(
        ndcg10=dcg(relevance) / ideal,
        mrr10=next((1 / i for i, v in enumerate(relevance, 1) if v >= 2), 0.0),
    )


async def evaluate(store, raw=False):
    judgments = (ROOT / "evaluation" / "judgments.jsonl").read_text("utf8").splitlines()
    service = Service(store, min_similarity=-1 if raw else MIN_SIMILARITY)
    if not service.hybrid:
        raise ValueError("Run python -m engine vectors on the sample collection first.")
    originals = {d.id: d.model_dump() for d in read_articles(SAMPLES)}
    docs = fetch_docs(service.path, list(range(len(originals))))
    if (
        service.meta["documents"] != len(originals)
        or {d["id"]: d for d in docs.values()} != originals
    ):
        raise ValueError(
            "Relevance judgments apply only to the unmodified sample collection."
        )
    records = []
    methods = ["overlap", "keyword", "hybrid"]
    for line in judgments:
        row = json.loads(line)
        gold = row["relevance"]
        assert set(gold) <= originals.keys() and all(
            v in (1, 2, 3) for v in gold.values()
        )
        q = row["q"]
        for method in methods:
            if method == "overlap":
                hits = service.local.index.search(q, 10, baseline=True)
                ids = [docs[h["num"]]["id"] for h in hits]
            else:
                reply = await service.query(q, 10, method)
                assert reply["mode"] == method and reply["complete"]
                if method == "hybrid":
                    row["semantic_check"] = reply["semantic_check"]
                ids = [r["id"] for r in reply["results"]]
            row[method] = dict(ids=ids, metrics=metrics(gold, ids))
        records.append(row)
    await service.close()
    overview = {}
    for m in methods:
        overview[m] = {}
        for kind in ["all", "exact", "paraphrase", "ambiguous"]:
            selected = [
                r[m]["metrics"]
                for r in records
                if r["relevance"] and (kind == "all" or r["type"] == kind)
            ]
            overview[m][kind] = {
                k: round(mean(v[k] for v in selected), 5) for k in ["ndcg10", "mrr10"]
            }
        overview[m]["empty_misses"] = sum(
            not r[m]["ids"] for r in records if not r["relevance"]
        )
    return dict(snapshot=service.meta, summary=overview, queries=records)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--store", type=Path, default=DEFAULT_STORE)
    p.add_argument("--out", type=Path)
    p.add_argument("--raw", action="store_true", help="Disable the hybrid threshold")
    args = p.parse_args()
    results = asyncio.run(evaluate(args.store,args.raw))
    print(json.dumps(results["summary"], indent=2))
    if args.out:
        args.out.write_text(json.dumps(results, indent=2) + "\n", encoding="utf8")
