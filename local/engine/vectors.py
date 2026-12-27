"""Opt-in local embeddings. Only prepare() can access the network."""

import logging
import os
import sqlite3
import tempfile
from contextlib import closing
from hashlib import file_digest, sha256
from importlib import import_module
from itertools import batched
from pathlib import Path
from shutil import copyfileobj
from urllib.request import urlopen

import numpy as np

from .index import Article, connect, metadata
from .ranking import ordered

MODEL = "sentence-transformers/all-MiniLM-L6-v2"
REVISION = "1110a243fdf4706b3f48f1d95db1a4f5529b4d41"
PIPELINE = f"{MODEL}@{REVISION}/mean256-v1"
TAG = sha256(PIPELINE.encode()).hexdigest()[:16]
DIM = 384
FILES = {
    "onnx/model.onnx": "6fd5d72fe4589f189f8ebc006442dbb529bb7ce38f8082112682524616046452",
    "tokenizer.json": "be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037",
}


def valid(path, expected):
    if not path.is_file():
        return False
    with path.open("rb") as f:
        return file_digest(f, "sha256").hexdigest() == expected


def model_dir(store, download=False):
    folder = store / "model"
    for name, checksum in FILES.items():
        target = folder / Path(name).name
        if valid(target, checksum):
            continue
        if not download:
            raise FileNotFoundError(f"Missing or inconsistent model file {target}")
        folder.mkdir(parents=True, exist_ok=True)
        url = f"https://huggingface.co/{MODEL}/resolve/{REVISION}/{name}"
        with tempfile.TemporaryDirectory(dir=folder) as tmp:
            staged = Path(tmp) / "download"
            with urlopen(url, timeout=120) as src, staged.open("wb") as f:
                copyfileobj(src, f)
            if not valid(staged, checksum):
                raise ValueError(f"Checksum mismatch for {name}")
            os.replace(staged, target)
    return folder


class Encoder:
    def __init__(self, folder):
        import onnxruntime as ort
        from tokenizers import Tokenizer

        self.tokenizer = Tokenizer.from_file(str(folder / "tokenizer.json"))
        self.tokenizer.enable_truncation(max_length=256)
        self.tokenizer.enable_padding(pad_id=0, pad_token="[PAD]")
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = opts.inter_op_num_threads = 1
        self.session = ort.InferenceSession(
            str(folder / "model.onnx"),
            sess_options=opts,
            providers=["CPUExecutionProvider"],
        )

    def encode(self, texts):
        batch = self.tokenizer.encode_batch(texts)
        args = {
            name: np.array([getattr(t, field) for t in batch], dtype=np.int64)
            for name, field in (
                ("input_ids", "ids"),
                ("attention_mask", "attention_mask"),
                ("token_type_ids", "type_ids"),
            )
        }
        states = self.session.run(None, args)[0]
        mask = args["attention_mask"].astype(np.float32)[:, :, None]
        mean = (states * mask).sum(axis=1) / mask.sum(axis=1)
        return mean / np.maximum(np.linalg.norm(mean, axis=1, keepdims=True), 1e-12)


def matrix_path(path):
    return path.with_suffix(f".{TAG}.npy")


def prepare(path):
    # Confirm all optional packages before downloading.
    for package in ("faiss", "tokenizers", "onnxruntime"):
        import_module(package)
    encoder = Encoder(model_dir(path.parent, download=True))
    size = metadata(path)["documents"]
    encoded = 0
    target = matrix_path(path)
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        staging = Path(tmp) / "vectors.npy"
        output = np.lib.format.open_memmap(
            staging, mode="w+", dtype="<f4", shape=(size, DIM)
        )
        with (
            closing(connect(path)) as docs,
            closing(sqlite3.connect(path.parent / "embeddings.db")) as db,
        ):
            db.execute(
                "CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, embedding BLOB)"
            )
            for chunk in batched(
                docs.execute("SELECT num,payload FROM docs ORDER BY num"), 16
            ):
                todo = []
                for n, raw in chunk:
                    text = Article.model_validate_json(raw).text()
                    key = sha256((PIPELINE + "\0" + text).encode()).hexdigest()
                    cached = db.execute(
                        "SELECT embedding FROM cache WHERE key=?", (key,)
                    ).fetchone()
                    if cached and len(cached[0]) == DIM * 4:
                        output[n] = np.frombuffer(cached[0], dtype="<f4")
                    else:
                        todo.append((n, key, text))
                if todo:
                    encoded += len(todo)
                    batch = encoder.encode([item[2] for item in todo])
                    for (n, key, _), vector in zip(todo, batch, strict=True):
                        if not np.isfinite(vector).all():
                            raise ValueError("Invalid embedding")
                        output[n] = vector
                        db.execute(
                            "INSERT OR REPLACE INTO cache VALUES (?,?)",
                            (key, output[n].tobytes()),
                        )
                    db.commit()
        output.flush()
        del output
        os.replace(staging, target)
    return dict(
        version=path.stem,
        model=PIPELINE,
        documents=size,
        encoded=encoded,
        reused=size - encoded,
    )


def load_encoder(path):
    if matrix_path(path).is_file():
        try:
            import_module("faiss")
            return Encoder(model_dir(path.parent))
        except (OSError, ImportError, RuntimeError, ValueError) as exc:
            logging.warning("Keyword mode only. %s", exc)
    return None


class Vectors:
    def __init__(self, path, ids, size):
        import faiss

        values = np.load(matrix_path(path), mmap_mode="r", allow_pickle=False)
        if values.shape != (size, DIM) or values.dtype != "<f4":
            raise ValueError("Vector matrix does not match snapshot")
        self.ids = ids
        self.index = faiss.IndexFlatIP(DIM)
        if len(ids):
            self.index.add(values[ids])

    def search(self, vector, limit):
        if not len(self.ids):
            return []
        query = np.array([vector], dtype=np.float32)
        distances, positions = self.index.search(query, min(len(self.ids), limit + 1))
        scores, rows = distances[0], positions[0]
        if len(scores) > limit and scores[limit] == scores[limit - 1]:
            # FAISS can discard lower stable IDs on a tie. Retrieve the full boundary.
            threshold = float(np.nextafter(scores[limit], np.float32(-np.inf)))
            _, scores, rows = self.index.range_search(query, threshold)
        return ordered(
            [
                (
                    {"num": int(self.ids[i]), "score": float(s)}
                    for s, i in zip(scores, rows, strict=True)
                )
            ],
            limit,
        )


def load_vectors(index):
    if matrix_path(index.path).is_file():
        try:
            return Vectors(index.path, index.ids, index.meta["documents"])
        except (OSError, ImportError, RuntimeError, ValueError, EOFError) as exc:
            logging.warning("Cannot load vectors. %s", exc)
    return None
