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


def test_incremental_equals_rebuild_and_reuses_304(tmp_path):
    from pipeline.catalog import refresh, update_index
    from mesh.index import coded

    path, state = tmp_path / "data.gz", tmp_path / "state.gz"
    before = json.loads(gzip.decompress(DEST.read_bytes()))
    path.write_bytes(DEST.read_bytes())

    def unchanged(feed, tags):
        return None, {"If-None-Match": "etag"}

    refresh(path, state, unchanged)
    index = json.loads(gzip.decompress(state.read_bytes()))["entries"]

    def changed(feed, tags):
        assert tags == {"If-None-Match": "etag"}
        if feed != "React":
            return None, tags
        rows = [row[:] for row in before if row[0] == feed][1:]
        rows[0][1] = "changedEntry"
        rows.append([feed, "newEntry", "https://react.dev/new"])
        return "\n".join(f"[{t}]({u})" for _, t, u in rows).encode(), {}

    delta = refresh(path, state, changed)
    after = json.loads(gzip.decompress(path.read_bytes()))
    assert delta == dict(added=1, removed=1, changed=1, reused=len(before) - 2)
    clean, _ = update_index([], after, None)
    assert clean == json.loads(gzip.decompress(state.read_bytes()))["entries"]
    assert coded(after) == gzip.decompress(path.read_bytes())
    assert len(index) == len(clean)
    stable = (path.read_bytes(), state.read_bytes())
    with pytest.raises(ValueError):
        refresh(path, state, lambda f, v: (b"empty", {}))
    assert stable == (path.read_bytes(), state.read_bytes())
