"""Run a complete cluster locally, or a single service in a container."""

import os
from contextlib import contextmanager, ExitStack
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
from mesh.server import Endpoint, PARTS


class Nodes(tuple):
    def __new__(cls, primary, replicas):
        nodes = super().__new__(cls, primary)
        nodes.replicas = tuple(replicas)
        return nodes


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
def serve(role, replica=False):
    with ThreadingHTTPServer(
        ("127.0.0.1", 0),
        type("Worker", (Endpoint,), {"role": role, "replica": replica}),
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
            handler.replica = os.getenv("REPLICA") == "1"
        else:
            handler = Site
            if os.getenv("MESH_NODES"):
                Site.nodes = Nodes(
                    os.environ["MESH_NODES"].split(","),
                    os.environ["MESH_REPLICAS"].split(",")
                    if os.getenv("MESH_REPLICAS")
                    else (),
                )
            else:
                Site.nodes = Nodes(
                    *[
                        tuple(
                            stack.enter_context(serve(i, replica)) for i in range(PARTS)
                        )
                        for replica in (False, True)
                    ]
                )
        with ThreadingHTTPServer(address, handler) as app:
            app.serve_forever()
