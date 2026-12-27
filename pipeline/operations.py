"""Build the offline autocomplete vocabulary from the indexed operations."""

from mesh.index import Shard, PARTS, coded
from pathlib import Path


def operations():
    names = []
    for n in range(PARTS):
        part = Shard(n)
        for i, (service, _, kind) in enumerate(part.labels):
            if kind == "operation":
                names.append(service + " " + part.article(i)[3])
    return sorted(names, key=lambda name: (len(name), name))


if __name__ == "__main__":
    Path("web/public/operations.json").write_bytes(coded(operations()))
