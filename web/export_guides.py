"""Build both browser indexes from the same ordered documents, offline."""
import json
import sys
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

WEB = Path(__file__).resolve().parent
LOCAL = WEB.parent / "local"
sys.path.insert(0, str(LOCAL))
from engine.index import STOP, build, fetch_docs, read_articles
from engine.ranking import Lexical
from engine.vectors import Encoder, model_dir


def export(model_store):
    records = [*read_articles(LOCAL / "data/articles.jsonl"),
               *read_articles(WEB / "guides.jsonl")]
    with TemporaryDirectory() as tmp:
        meta = build(Path(tmp), records)
        if meta.pop("duplicates") or meta["documents"] != len(records):
            raise ValueError("Duplicate guide")
        db = Path(tmp) / (meta["version"] + ".sqlite")
        docs = fetch_docs(db, range(len(records)))
        ordered = [docs[i] for i in range(len(records))]
        postings = {
            term: sorted([int(n), round(float(weight), 8)]
                         for ids, weights in lists for n, weight in zip(ids, weights))
            for term, lists in sorted(Lexical(db).lists.items())
        }

    encoder = Encoder(model_dir(model_store))
    texts = [doc.text() for doc in sorted(records, key=lambda doc: doc.id)]
    matrix = np.vstack([encoder.encode(texts[i:i+8]) for i in range(0, len(texts), 8)])
    if matrix.shape != (len(ordered), 384) or not np.allclose(np.linalg.norm(matrix, axis=1), 1):
        raise ValueError("Invalid guide vectors")
    data = matrix.astype("<f4").tobytes()
    meta["vectorHash"] = sha256(data).hexdigest()
    snapshot = dict(meta=meta, stop=sorted(STOP), docs=ordered, postings=postings)
    (WEB / "public/ai/guides.bin").write_bytes(data)
    (WEB / "app/snapshot.json").write_text(json.dumps(snapshot, ensure_ascii=False), encoding="utf8")
    print(meta)


if __name__ == "__main__":
    export(Path(sys.argv[1]) if len(sys.argv) > 1 else LOCAL / ".querymesh")
