"""Train latent semantic vectors from local TF-IDF co-occurrence. Offline only."""

from collections import Counter
import json, zlib, gzip, hashlib, struct, sys
import numpy as np
from scipy.sparse import csr_matrix
from mesh.index import ROOT, Shard, words, PARTS


def train(name, version, groups, minimum):
    vocab = {}
    indices = []
    values = []
    ends = [0]
    sizes = []
    for group in groups:
        start = len(ends)
        for text in group:
            for term, count in Counter(words(text)).items():
                indices.append(vocab.setdefault(term, len(vocab)))
                values.append(1 + np.log(count))
            ends.append(len(indices))
        sizes.append(len(ends) - start)
    x = csr_matrix(
        (np.array(values, dtype="f"), indices, ends), shape=(len(ends) - 1, len(vocab))
    )
    df = x.getnnz(axis=0)
    keep = (df >= minimum) & (df < len(ends) * (0.9 if name == "docs" else 0.42))
    vocab = [w for w, i in vocab.items() if keep[i]]
    idf = np.log((1 + x.shape[0]) / (1 + df[keep])).astype("f")
    x = x[:, keep].multiply(idf).tocsr()
    x = x.multiply(1 / np.maximum(1e-6, np.sqrt(x.multiply(x).sum(axis=1)))).tocsr()
    rng = np.random.default_rng(417)
    dim = 64
    basis = rng.standard_normal((x.shape[1], dim), dtype="f")
    for _ in range(4):
        basis = np.linalg.qr(x.T @ (x @ basis), mode="reduced")[0]
    # Random hyperplane signatures approximate cosine by Hamming distance.
    proj = basis @ rng.standard_normal((dim, 128), dtype="f")
    bits = np.packbits((x @ proj) > 0, axis=1)
    terms = proj * idf[:, None]
    scale = np.maximum(np.abs(terms).max(axis=1), 1e-8) / 127
    encoded = np.round(terms / scale[:, None]).astype("int8")
    header = json.dumps([version, sizes, vocab]).encode()
    payload = (
        struct.pack("<I", len(header))
        + header
        + scale.astype("<f4").tobytes()
        + encoded.tobytes()
        + bits.tobytes()
    )
    path = ROOT / (name + ".vec")
    path.write_bytes(zlib.compress(payload, 6))
    print(name, sizes, len(vocab), path.stat().st_size, flush=True)


def aws(i):
    shard = Shard(i)
    for j in range(len(shard.labels)):
        service, _, _, title, body = shard.article(j)
        yield f"{service} {title} {title} {body}"


if __name__ == "__main__":
    if "--docs-only" not in sys.argv:
        train(
            "aws",
            json.loads((ROOT / "manifest.json").read_text())["version"],
            [aws(i) for i in range(PARTS)],
            16,
        )
    if "--aws-only" in sys.argv:
        sys.exit(0)
    data = gzip.decompress((ROOT / "catalog.gz").read_bytes())
    train(
        "docs",
        hashlib.sha256(data).hexdigest()[:16],
        [(f + " " + t for f, t, _ in json.loads(data))],
        1,
    )
