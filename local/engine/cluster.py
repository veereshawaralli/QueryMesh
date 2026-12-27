"""A set of independent local processes. No cluster administration over HTTP."""

import asyncio
import subprocess
import sys
import time
from contextlib import contextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from .index import MAX_QUERY, SHARDS, active
from .ranking import DEPTH, Lexical
from .vectors import DIM, TAG, load_vectors


class Request(BaseModel):
    q: str = Field(min_length=1, max_length=MAX_QUERY)
    version: str
    limit: int = Field(ge=1, le=DEPTH)
    explain: bool
    vector: list[float] | None = Field(None, min_length=DIM, max_length=DIM)
    model: str | None = None


class Retriever:
    def __init__(self, path, part=None):
        self.index = Lexical(path, part)
        self.part = part if part is not None else 0
        self.version = self.index.meta["version"]
        self.vectors = load_vectors(self.index)

    def search(self, req):
        semantic = []
        if req.vector is not None:
            if self.vectors is None or req.model != TAG:
                raise HTTPException(409, "Vector index is unavailable or stale")
            semantic = self.vectors.search(req.vector, req.limit)
        return dict(
            part=self.part,
            version=self.version,
            semantic=semantic,
            keyword=self.index.search(req.q, req.limit, req.explain),
        )


def worker(store: Path, part: int):
    app = FastAPI(title=f"QueryMesh worker {part}")
    reader = Retriever(active(store), part)

    @app.get("/ready")
    def ready():
        return dict(version=reader.version, part=part)

    @app.post("/candidates")
    def candidates(req: Request):
        if req.version != reader.version:
            raise HTTPException(409, "Stale index")
        return reader.search(req)

    return app


class Remote:
    def __init__(self, base_port):
        self.base_port = base_port
        self.client = httpx.AsyncClient(timeout=None, trust_env=False)

    async def send(self, part, req):
        try:
            url = f"http://127.0.0.1:{self.base_port + part}/candidates"
            res = await self.client.post(url, json=req.model_dump())
            res.raise_for_status()
            data = res.json()
            if (
                data["part"] == part
                and data["version"] == req.version
                and isinstance(data["keyword"], list)
                and isinstance(data["semantic"], list)
            ):
                return data
        except (httpx.HTTPError, ValueError, TypeError, KeyError):
            pass
        return None

    async def collect(self, req, remaining):
        # Start every request before waiting. A slow peer cannot use a new deadline.
        tasks = [asyncio.create_task(self.send(i, req)) for i in range(SHARDS)]
        try:
            done, _ = await asyncio.wait(tasks, timeout=max(0, remaining))
            return [t.result() for t in tasks if t in done and t.result() is not None]
        finally:
            for task in tasks:
                if not task.done():
                    task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)


def spawn(store, base, part):
    return subprocess.Popen(
        [
            sys.executable,
            "-m",
            "engine",
            "--store",
            str(store),
            "worker",
            str(part),
            "--base-port",
            str(base),
        ]
    )


def stop(proc):
    if proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=4)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()


def wait_ready(proc, port, endpoint="/ready", timeout=60):
    end = time.monotonic() + timeout
    with httpx.Client(timeout=0.5, trust_env=False) as client:
        while time.monotonic() < end and proc.poll() is None:
            try:
                r = client.get(f"http://127.0.0.1:{port}{endpoint}")
                if r.status_code == 200:
                    return r.json()
            except httpx.HTTPError:
                pass
            time.sleep(0.05)
    raise RuntimeError(
        f"Process {proc.pid} did not start on port {port}. Check for port conflicts."
    )


@contextmanager
def workers(store, base):
    procs = []
    try:
        for part in range(SHARDS):
            procs.append(spawn(store, base, part))
        for part, proc in enumerate(procs):
            if wait_ready(proc, base + part) != dict(
                part=part, version=active(store).stem
            ):
                raise RuntimeError(f"Unexpected worker on port {base + part}")
        yield procs
    finally:
        for proc in procs:
            stop(proc)
