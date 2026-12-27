"""Run a complete cluster locally, or a single service in a container."""

import os
from contextlib import contextmanager, ExitStack
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
from mesh.server import Endpoint, PARTS


class Site(Endpoint, SimpleHTTPRequestHandler):
    def __init__(self, *args):
        super().__init__(
            *args, directory=str(Path(__file__).resolve().parents[1] / "public")
        )

    def do_GET(self):
        path = urlsplit(self.path).path
        if path in ("/api/search", "/api/health", "/api/docs", "/api/config"):
            self.role = path.split("/")[-1]
            return Endpoint.do_GET(self)
        return SimpleHTTPRequestHandler.do_GET(self)


@contextmanager
def serve(role):
    with ThreadingHTTPServer(
        ("127.0.0.1", 0), type("Worker", (Endpoint,), {"role": role})
    ) as server:
        worker = Thread(
            target=server.serve_forever, kwargs=dict(poll_interval=0.05), daemon=True
        )
        worker.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/api/shard{role}"
        finally:
            server.shutdown()
            worker.join()


if __name__ == "__main__":
    address = (os.getenv("HOST", "127.0.0.1"), int(os.getenv("PORT", "8080")))
    with ExitStack() as stack:
        if "SHARD" in os.environ:
            handler = Endpoint
            handler.role = int(os.environ["SHARD"])
        else:
            handler = Site
            if os.getenv("MESH_NODES"):
                Site.nodes = tuple(os.environ["MESH_NODES"].split(","))
            else:
                Site.nodes = tuple(stack.enter_context(serve(i)) for i in range(PARTS))
        with ThreadingHTTPServer(address, handler) as app:
            app.serve_forever()
