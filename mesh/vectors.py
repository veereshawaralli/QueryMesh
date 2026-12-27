"""Version-checked, compact read-only semantic vector store."""

import json, struct, zlib
from functools import lru_cache
from mesh.index import ROOT


class Store:
    def __init__(self, name):
        buf = zlib.decompress((ROOT / (name + ".vec")).read_bytes())
        pos = 4 + struct.unpack_from("<I", buf)[0]
        self.version, sizes, terms = json.loads(buf[4:pos])
        self.vocab = {w: i for i, w in enumerate(terms)}
        count = len(terms)
        self.scales = struct.unpack_from(f"<{count}f", buf, pos)
        pos += 4 * count
        self.projection = memoryview(buf)[pos : pos + 128 * count].cast("b")
        pos += 128 * count
        self.groups = []
        for size in sizes:
            self.groups.append(
                [
                    int.from_bytes(buf[i : i + 16], "big")
                    for i in range(pos, pos + size * 16, 16)
                ]
            )
            pos += size * 16
        if pos != len(buf):
            raise ValueError("Corrupt vector store")

    def rank(self, terms, version, group):
        if version != self.version:
            return {}
        values = [0.0] * 128
        for t in terms:
            i = self.vocab.get(t)
            if i is None:
                continue
            for j, w in enumerate(self.projection[i * 128 : i * 128 + 128]):
                values[j] += w * self.scales[i]
        if not any(values):
            return {}
        mask = 0
        for v in values:
            mask = (mask << 1) | int(v > 0)
        return {
            i: (128 - distance) / 128
            for i, vec in enumerate(self.groups[group])
            if vec and (distance := (vec ^ mask).bit_count()) <= 44
        }


@lru_cache(maxsize=2)
def store(name):
    return Store(name)
