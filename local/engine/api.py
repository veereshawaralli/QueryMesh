"""Loopback-only application. Document text is data, never HTML or executable code."""

from contextlib import asynccontextmanager, closing
from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.staticfiles import StaticFiles

from .index import MAX_QUERY, ROOT, connect, terms
from .service import Unavailable


def application(service, ui=ROOT / "web" / "out"):
    @asynccontextmanager
    async def lifespan(app):
        yield
        await service.close()

    app = FastAPI(title="QueryMesh", lifespan=lifespan)

    @app.get("/health")
    def health():
        return service.info()

    @app.get("/source")
    def source(id: str = Query(min_length=1, max_length=160), version: str = ""):
        if version and version != service.meta["version"]:
            raise HTTPException(409, "Index changed. Run the search again.")
        with closing(connect(service.path)) as db:
            row = db.execute("SELECT payload FROM docs WHERE id=?", (id,)).fetchone()
        if row is None:
            raise HTTPException(404, "No such document")
        import json

        return json.loads(row[0])

    @app.get("/search")
    async def search(
        q: str = Query(min_length=1, max_length=MAX_QUERY),
        k: int = Query(5, ge=1, le=20),
        mode: Literal["keyword", "hybrid"] = "keyword",
        explain: bool = False,
    ):
        if not terms(q):
            raise HTTPException(422, "Enter a searchable word or identifier.")
        try:
            return await service.query(q.strip(), k, mode, explain)
        except Unavailable as exc:
            raise HTTPException(503, str(exc)) from exc

    if ui and (ui / "index.html").is_file():
        app.mount("/", StaticFiles(directory=ui, html=True), name="ui")
    return app
