"""Collect a CPU profile of retrieval without HTTP, disk or materialization costs."""

import sys
from cProfile import Profile
from pathlib import Path
from pstats import Stats
from tempfile import TemporaryDirectory

from engine import ranking
from engine.index import active, build
from tools.bench import MIX, synthetic
from tools.node import heap_only


def main():
    with TemporaryDirectory() as work:
        path = Path(work)
        build(path, synthetic(100000))
        index = ranking.Lexical(active(path))
        if "--heap-only" in sys.argv:
            ranking.top = heap_only
        profiler = Profile()
        profiler.enable()
        for _ in range(4):
            for q in MIX:
                index.search(q, 10)
        profiler.disable()
        Stats(profiler).strip_dirs().sort_stats("cumulative").print_stats(10)


if __name__ == "__main__":
    main()
