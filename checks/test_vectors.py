from mesh.vectors import store
from mesh.index import Shard, top
from mesh.catalog import load, find


def test_coverage():
    vec = store("aws")
    assert sum(map(len, vec.groups)) == 193099
    assert all(all(group) for name in ("aws", "docs") for group in store(name).groups)
    assert len(store("docs").groups[0]) == len(load()[0])
    assert not vec.rank(["object"], "different", 0)
    assert not vec.rank(["xyzzzzzzz"], vec.version, 0)
    hits = top(
        [hit for n in range(3) for hit in Shard(n).query("s3 GetObject", 8, True)], 8
    )
    assert hits[0]["id"] == "s3/operation/GetObject"
    assert any(h["semantic"] for h in hits)
    assert find("docker compose", 5, True)["results"][0]["semantic"]
