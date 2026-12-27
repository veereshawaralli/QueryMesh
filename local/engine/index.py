"""Deterministic local imports, packed posting lists and immutable SQLite snapshots."""

import json
import os
import re
import sqlite3
import tempfile
import unicodedata
from collections import Counter, defaultdict
from contextlib import closing
from hashlib import sha256
from pathlib import Path

import numpy as np
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, TypeAdapter, field_validator

ROOT = Path(__file__).resolve().parents[1]
SAMPLES = ROOT / "data" / "articles.jsonl"
DEFAULT_STORE = ROOT / ".querymesh"
SHARDS = 3
SCHEMA = "qm-bm25-v3"
MAX_QUERY = 180
WORD = re.compile(r"[\w]+(?:\.[\w]+)*(?:\+\+|#)?", re.UNICODE)
STOP = frozenset(
    (
        "a an are as at be by can do does for from how i in is it my of on or "
        "the this to using what when where which with you your and"
    ).split()
)


def words(text: str) -> list[str]:
    normalized = unicodedata.normalize("NFKC", text).casefold()
    normalized = re.sub(r"\btime[ -]+out\b", "timeout", normalized)
    return [w for w in WORD.findall(normalized) if w not in STOP]


def terms(text: str) -> list[str]:
    return list(dict.fromkeys(words(text)))


def partition(key: str) -> int:
    return int.from_bytes(sha256(key.encode()).digest()[:8], "big") % SHARDS


class Article(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    id: str = Field(min_length=1, max_length=160, pattern=r"^[\w./+-]+$")
    title: str = Field(min_length=1, max_length=250)
    body: str = Field(min_length=1, max_length=200_000)
    topic: str = Field(default="Local", max_length=80)
    api: str = Field(default="", max_length=100)
    code: str = Field(default="", max_length=4000)
    source: str = Field(default="", max_length=2048)

    @field_validator("source")
    @classmethod
    def web_only(cls, value: str) -> str:
        if not value:
            return ""
        url = TypeAdapter(HttpUrl).validate_python(value)
        if url.username or url.password:
            raise ValueError("Links cannot contain credentials")
        return str(url)

    def text(self) -> str:
        return "\n".join([self.title, self.body, self.api, self.code])


def read_articles(path: Path):
    """Each run is a full snapshot. Removed input files disappear on reindex."""
    if not path.exists():
        raise ValueError(f"No input at {path}")
    files = sorted(path.rglob("*")) if path.is_dir() else [path]
    for file in files:
        if not file.is_file() or file.is_symlink():
            continue
        if file.suffix.lower() == ".md":
            content = file.read_text("utf-8-sig").strip()
            title, _, rest = content.partition("\n")
            rel = file.relative_to(path).as_posix() if path.is_dir() else file.name
            yield Article(
                id="md-" + sha256(rel.encode()).hexdigest()[:24],
                title=title.lstrip("# ")[:250] or file.stem,
                body=rest.strip() or content,
                topic="Markdown",
            )
        elif file.suffix.lower() == ".jsonl":
            with file.open(encoding="utf-8-sig") as stream:
                for n, line in enumerate(stream, 1):
                    if line.strip():
                        try:
                            yield Article.model_validate_json(line)
                        except ValueError as exc:
                            raise ValueError(
                                f"{file.name}:{n} invalid article: {exc}"
                            ) from exc


def active(store: Path) -> Path:
    version = (store / "CURRENT").read_text("ascii").strip()
    if not re.fullmatch("[0-9a-f]{24}", version):
        raise ValueError("Invalid index pointer")
    return store / f"{version}.sqlite"


def connect(path):
    return sqlite3.connect(path.resolve().as_uri() + "?mode=ro&immutable=1", uri=True)


def build(store: Path, records) -> dict:
    store.mkdir(parents=True, exist_ok=True)
    if store.name == ".querymesh" and not (store / ".gitignore").exists():
        (store / ".gitignore").write_text("*\n", encoding="utf8")
    by_id = {}
    for doc in records:
        if doc.id in by_id and doc != by_id[doc.id]:
            raise ValueError(f"Conflicting records for {doc.id}")
        by_id[doc.id] = doc
    if not by_id:
        raise ValueError("Refusing to publish an empty index")
    digest = sha256(SCHEMA.encode())
    seen = set()
    postings = [defaultdict(bytearray) for _ in range(SHARDS)]
    df = Counter()
    total = count = 0
    with tempfile.TemporaryDirectory(dir=store) as tmp:
        staging = Path(tmp) / "staging.db"
        with closing(sqlite3.connect(staging)) as db, db:
            db.executescript("""
            CREATE TABLE docs (num INTEGER PRIMARY KEY, id TEXT UNIQUE, part INTEGER, length INTEGER, payload TEXT);
            CREATE TABLE lists (part INTEGER, term TEXT, df INTEGER, pairs BLOB,
                                PRIMARY KEY(part,term)) WITHOUT ROWID;
            CREATE TABLE meta (data TEXT);
            """)
            for key in sorted(by_id):
                doc = by_id[key]
                identity = sha256(" ".join(doc.text().split()).encode()).digest()
                if identity in seen:
                    continue
                seen.add(identity)
                counts = Counter(words(doc.text()))
                if not counts:
                    raise ValueError(f"{doc.id} has no indexable text")
                part = partition(key)
                payload = doc.model_dump_json()
                digest.update(payload.encode() + b"\n")
                length = counts.total()
                db.execute(
                    "INSERT INTO docs VALUES (?,?,?,?,?)",
                    (count, doc.id, part, length, payload),
                )
                df.update(counts.keys())
                packed_id = count.to_bytes(4, "little")
                for term, tf in counts.items():
                    postings[part][term].extend(packed_id + tf.to_bytes(4, "little"))
                count += 1
                total += length
            meta = dict(
                version=digest.hexdigest()[:24],
                documents=count,
                average=total / count,
                vocabulary=len(df),
                shards=SHARDS,
            )
            for part, lists in enumerate(postings):
                db.executemany(
                    "INSERT INTO lists VALUES (?,?,?,?)",
                    ((part, t, df[t], raw) for t, raw in sorted(lists.items())),
                )
            db.execute("INSERT INTO meta VALUES (?)", (json.dumps(meta),))
            db.commit()
            if db.execute("PRAGMA quick_check").fetchone()[0] != "ok":
                raise ValueError("Index integrity check failed")
            if db.execute("SELECT COUNT(*) FROM docs").fetchone()[0] != count:
                raise ValueError("Document count mismatch")
        version = meta["version"]
        target = store / f"{version}.sqlite"
        if not target.exists():
            os.replace(staging, target)
        with closing(connect(target)) as check:
            if json.loads(check.execute("SELECT data FROM meta").fetchone()[0]) != meta:
                raise ValueError("Snapshot metadata mismatch")
        pointer = Path(tmp) / "CURRENT"
        pointer.write_text(version, encoding="ascii")
        os.replace(pointer, store / "CURRENT")
    return {**meta, "duplicates": len(by_id) - count}


def metadata(path):
    with closing(connect(path)) as db:
        return json.loads(db.execute("SELECT data FROM meta").fetchone()[0])


def fetch_docs(path, ids):
    if not ids:
        return {}
    args = ",".join("?" for _ in ids)
    with closing(connect(path)) as db:
        return {
            n: json.loads(raw)
            for n, raw in db.execute(
                f"SELECT num,payload FROM docs WHERE num IN ({args})", list(ids)
            )
        }


def rows(path, part=None):
    with closing(connect(path)) as db:
        query = "SELECT num, length FROM docs"
        if part is None:
            return db.execute(query + " ORDER BY num").fetchall()
        return db.execute(query + " WHERE part=? ORDER BY num", (part,)).fetchall()


def posting_lists(path, part=None):
    with closing(connect(path)) as db:
        sql = "SELECT term,df,pairs FROM lists"
        data = (
            db.execute(sql)
            if part is None
            else db.execute(sql + " WHERE part=?", (part,))
        )
        for term, freq, buf in data:
            yield term, freq, np.frombuffer(buf, dtype="<u4").reshape(-1, 2)
