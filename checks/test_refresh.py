import pytest, json, gzip
from pipeline.guard import guard, DEST


def test_feed_guards():
    data = json.loads(gzip.decompress(DEST.read_bytes()))
    guard(data, data)
    with pytest.raises(ValueError):
        guard(data, data[:-1000])
    with pytest.raises(ValueError):
        guard(data, data + [data[1]])
    with pytest.raises(ValueError):
        guard(data, [["Python", "a", "https://example.org"]] + data[1:])
