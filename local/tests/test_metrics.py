from math import log2

import pytest

from tools.evaluate import metrics


def test_rank_metrics():
    gold = {"a": 3, "b": 1}
    assert metrics(gold, ["a", "b"]) == {"ndcg10": 1.0, "mrr10": 1.0}
    r = metrics(gold, ["b", "a"])
    assert r["mrr10"] == 0.5
    assert r["ndcg10"] == pytest.approx((1 + 7 / log2(3)) / (7 + 1 / log2(3)))
    assert metrics(gold, []) == {"ndcg10": 0, "mrr10": 0.0}
    assert metrics({}, []) is None
