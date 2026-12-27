"""Launch the production server, optionally swapping only the top-k selector for comparison."""

import sys
from heapq import nsmallest

from engine import ranking
from engine.__main__ import main


def heap_only(ids, scores, k):
    return nsmallest(k, ((-float(scores[n]), int(n)) for n in ids))


if __name__ == "__main__":
    if "--heap-only" in sys.argv:
        sys.argv.remove("--heap-only")
        ranking.top = heap_only
    main()
