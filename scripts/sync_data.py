#!/usr/bin/env python3
"""Sync data/ch1.json..ch8.json into data/questions_data.js and verify integrity."""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "data")

chapters = []
total = 0
for i in range(1, 9):
    path = os.path.join(DATA_DIR, f"ch{i}.json")
    with open(path, encoding="utf-8") as f:
        ch = json.load(f)
    qs = ch["questions"]
    for q in qs:
        assert len(q["options"]) >= 4, f"Missing options in {q['id']}"
        assert 0 <= q["answer"] < len(q["options"]), f"Invalid answer in {q['id']}"
        assert len(q["explanation_ar"].strip()) > 30, f"Short explanation in {q['id']}"
    chapters.append(ch)
    total += len(qs)
    print(f"Ch {i}: {len(qs)} questions OK")

out_js = os.path.join(DATA_DIR, "questions_data.js")
with open(out_js, "w", encoding="utf-8") as f:
    f.write("// Auto-generated from data/ch1.json .. data/ch8.json\n")
    f.write("window.CHEM101_CHAPTERS = " + json.dumps(chapters, ensure_ascii=False, separators=(",", ":")) + ";\n")

print(f"Synced {total} questions -> {out_js}")
