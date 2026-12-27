"""Reproduce the starter collection's semantic cutoff on separate development data."""
import json
from engine.index import ROOT, DEFAULT_STORE
from engine.service import Service

def main():
    engine = Service(DEFAULT_STORE)
    if not engine.hybrid:
        raise SystemExit("Prepare the starter collection with python -m engine vectors")
    dataset = json.loads((ROOT/"evaluation"/"calibration.json").read_text("utf8"))
    scores = {}
    for label, questions in dataset.items():
        vectors = engine.encoder.encode(questions)
        scores[label] = [engine.local.vectors.search(v, 1)[0]["score"] for v in vectors]
    low, high = max(scores["unknown"]), min(scores["answerable"])
    if low >= high:
        raise SystemExit("The groups overlap. Review their distributions before choosing a cutoff.")
    print({"max_unknown":low, "min_answerable":high, "cutoff": round(low + (high-low)/4,2)})

if __name__ == "__main__":
    main()
