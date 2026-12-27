"""Run extra queries kept separate from threshold selection."""
import asyncio
import json
from engine.service import Service
from engine.index import DEFAULT_STORE, ROOT


async def check():
    s = Service(DEFAULT_STORE)
    if not s.hybrid:
        raise SystemExit("Load the sample collection and run python -m engine vectors")
    questions = json.loads((ROOT/"evaluation"/"check.json").read_text("utf8"))
    rows = []
    for q, expected in questions.items():
        result = await s.query(q, 5, "hybrid")
        ids = [d["id"] for d in result["results"]]
        rows.append(dict(q=q, expected=expected, returned=ids,
                         decision=result["semantic_check"]))
    await s.close()
    print(json.dumps(rows, indent=2))


if __name__ == "__main__":
    asyncio.run(check())
