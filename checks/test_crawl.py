import pytest
from pipeline.crawl import Page, collect, records
from io import BytesIO
from zipfile import ZipFile
import gzip, json


def test_links():
    p = Page()
    p.feed(
        '<h1>API</h1><p>intro</p><a href="pathlib.html#part">docs</a><a href="//elsewhere.org/3/library/db.html">no</a>'
    )
    assert (
        p.links == ["/3/library/pathlib.html"]
        and p.heading == ["API"]
        and p.body == ["intro"]
    )


def test_atomic(tmp_path):
    out = tmp_path / "out.jsonl"
    collect([1], out)
    with pytest.raises(ValueError):
        collect([], out)
    assert out.read_text() == "1\n"


def test_latest_model():
    buf = BytesIO()
    with ZipFile(buf, "w") as z:
        for y in ["2022", "2024"]:
            row = {
                "operations": {
                    "Export": {"documentation": "<p>Export " + "records " * 9 + "</p>"}
                },
                "shapes": {},
            }
            z.writestr(
                "botocore/data/test/" + y + "-01-01/service-2.json.gz",
                gzip.compress(json.dumps(row).encode()),
            )
    [row] = records(buf.getvalue())
    assert row[1] == "2024-01-01" and "<" not in row[-1]
