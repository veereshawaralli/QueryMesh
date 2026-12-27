"""Search entry point shared by the CLI, FastAPI and relevance checks."""

import asyncio
from time import perf_counter

from .cluster import Remote, Request, Retriever
from .index import SHARDS, active, fetch_docs, metadata, terms
from .ranking import DEPTH, fuse, materialize, ordered
from .vectors import TAG, load_encoder


# Lower quarter of the score gap measured by tools.calibrate on the starter set.
MIN_SIMILARITY = 0.31


class Unavailable(Exception):
    """The requested snapshot has no responding worker."""


class Service:
    def __init__(self, store, base_port=None, deadline_ms=400, min_similarity=MIN_SIMILARITY):
        self.min_similarity = min_similarity
        self.path = active(store)
        self.meta = metadata(self.path)
        self.deadline = deadline_ms / 1000
        self.encoder = load_encoder(self.path)
        self.workers = list(range(SHARDS)) if base_port else [0]
        self.remote = Remote(base_port) if base_port else None
        self.local = None if base_port else Retriever(self.path)
        self.hybrid = self.encoder is not None and (
            not self.local or self.local.vectors is not None
        )

    def info(self):
        return {**self.meta, "hybrid": self.hybrid, "workers": self.workers}

    async def close(self):
        if self.remote:
            await self.remote.client.aclose()

    async def query(self, q, k=5, mode="keyword", explain=False):
        started = perf_counter()
        use_vectors = mode == "hybrid" and self.hybrid
        vector = None
        if use_vectors:
            try:
                async with asyncio.timeout(self.deadline if self.remote else None):
                    vector = (await asyncio.to_thread(self.encoder.encode, [q]))[
                        0
                    ].tolist()
            except TimeoutError as exc:
                raise Unavailable(
                    "Embedding timed out. Retry or use keyword search."
                ) from exc
        request = Request(
            q=q,
            version=self.meta["version"],
            limit=DEPTH if use_vectors else k,
            explain=explain,
            vector=vector,
            model=TAG if use_vectors else None,
        )
        if self.remote:
            groups = await self.remote.collect(
                request, self.deadline - (perf_counter() - started)
            )
        else:
            groups = [await asyncio.to_thread(self.local.search, request)]
        if not groups:
            raise Unavailable(
                "No workers answered with the current index in time. Check workers and retry."
            )
        responded = sorted(g["part"] for g in groups)
        missing = sorted(set(self.workers) - set(responded))
        hits = ordered([g["keyword"] for g in groups], request.limit)
        decision = None
        if use_vectors:
            semantic = ordered([g["semantic"] for g in groups], DEPTH)
            best = semantic[0]["score"] if semantic else None
            weak = best is None or best < self.min_similarity
            # A curated identifier can be more reliable than a sentence embedding.
            # Check only globally ranked candidates, after merging the shards.
            exact = []
            if hits and self.min_similarity > -1:
                docs = await asyncio.to_thread(fetch_docs, self.path, [h["num"] for h in hits])
                exact = [h for h in hits if docs[h["num"]]["api"] and
                         docs[h["num"]]["api"].casefold().removesuffix("()") ==
                         q.casefold().removesuffix("()")]
            decision = {"best_cosine": best, "threshold": self.min_similarity,
                        "abstained": weak and not exact, "exact_api": bool(exact)}
            hits = fuse(exact, [], k) if exact or weak else fuse(hits, semantic, k)
        results = await asyncio.to_thread(materialize, self.path, hits, q, explain)
        return dict(
            query=q,
            tokens=terms(q),
            mode="hybrid" if use_vectors else "keyword",
            requested_mode=mode,
            version=self.meta["version"],
            results=results,
            semantic_check=decision,
            complete=not missing,
            responded=responded,
            missing=missing,
            elapsed_ms=round(1000 * (perf_counter() - started), 3),
        )
