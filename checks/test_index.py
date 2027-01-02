import hashlib
import json
from mesh.index import ROOT, Shard, top
from pipeline.build import select, build


def test_snapshot():
    m = json.loads((ROOT / "manifest.json").read_text())
    assert m["count"] == sum(m["shards"]) >= 100000
    parts = [Shard(i) for i in range(3)]
    for p in parts:
        assert hashlib.sha256(p.data).hexdigest() == m["sha256"][p.number]
        assert p.info["version"] == m["version"]

    def search(q):
        return top((hit for shard in parts for hit in shard.query(q)), 8)

    for q, service, op in [
        ("s3 upload a file", "s3", "PutObject"),
        ("s3 download object", "s3", "GetObject"),
        ("s3 create bucket", "s3", "CreateBucket"),
        ("lambda run function", "lambda", "Invoke"),
        ("dynamodb read item", "dynamodb", "GetItem"),
        ("s3 GetObject", "s3", "GetObject"),
        ("lambda Invoke", "lambda", "Invoke"),
        ("dynamodb PutItem", "dynamodb", "PutItem"),
    ]:
        assert search(q)[0]["id"] == f"{service}/operation/{op}"
    assert not search("xyzzzzzz")


def test_duplicates(tmp_path):
    a = ["foo", "2020", "operation", "Fetch", "test description"]
    b = ["bar", "2020", "field", "Field", "TEST DESCRIPTION"]
    assert list(select([b, a])) == [a]
    m = build([a], tmp_path)
    assert m == build([a], tmp_path)
    assert sum(len(Shard(i, tmp_path).query("fetch")) for i in range(3)) == 1


def test_posting_width_and_release_uniqueness():
    from mesh.index import WIDE_PAIR, PAIR

    assert WIDE_PAIR.unpack(WIDE_PAIR.pack(999999, 255)) == (999999, 255)
    assert PAIR.unpack(PAIR.pack(65535, 1)) == (65535, 1)
    seen = set()
    for n in range(3):
        shard = Shard(n)
        for i in range(len(shard.labels)):
            digest = hashlib.sha256(shard.article(i)[4].casefold().encode()).digest()
            assert digest not in seen
            seen.add(digest)
    assert len(seen) == 193099
