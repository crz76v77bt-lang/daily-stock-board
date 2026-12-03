import json
import re
import sys
from datetime import date
from pathlib import Path


source, output = map(Path, sys.argv[1:])
raw = source.read_bytes()
if len(raw) > 1_500_000:
    raise ValueError("Snapshot is too large")
data = json.loads(raw)
signal_date = date.fromisoformat(data["date"])
if data["schema"] != 1 or not data["stocks"] or not data["boards"]:
    raise ValueError("Unexpected ranking schema")
if output.exists() and date.fromisoformat(json.loads(output.read_bytes())["date"]) > signal_date:
    raise ValueError("Refusing to publish an older trading day")

stocks = {}
for code, stock in data["stocks"].items():
    if not re.fullmatch(r"\d{6}", code) or not all(isinstance(stock[field], str) for field in ("name", "industry")):
        raise ValueError("Invalid stock")
    stocks[code] = {field: stock[field] for field in ("name", "industry")}

boards = []
keys = set()
for board in data["boards"]:
    key, kind, label, ranked = (board[field] for field in ("key", "kind", "label", "ranked"))
    if not isinstance(key, str) or not isinstance(label, str) or kind not in ("market", "industry", "index"):
        raise ValueError("Invalid board information")
    if key in keys or not isinstance(ranked, list) or len(set(ranked)) != len(ranked) or any(code not in stocks for code in ranked):
        raise ValueError("Invalid board ranking")
    keys.add(key)
    public_board = {"key": key, "kind": kind, "label": label, "ranked": ranked}
    if kind == "index":
        members = board["members"]
        if not isinstance(members, list) or any(not re.fullmatch(r"\d{6}", code) for code in members):
            raise ValueError("Invalid index membership")
        public_board["members"] = members
        public_board["snapshot_date"] = date.fromisoformat(board["snapshot_date"]).isoformat()
    boards.append(public_board)

if not any(board["key"] == "market" and board["kind"] == "market" and board["ranked"] for board in boards):
    raise ValueError("Market ranking is missing")
snapshot = {"schema": 1, "date": signal_date.isoformat(), "stocks": stocks, "boards": boards}
output.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"Prepared {signal_date} with {len(boards)} public boards")
