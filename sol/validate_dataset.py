#!/usr/bin/env python3
"""Validate and merge SOL conversation files.  Usage: validate_dataset.py OUT_DIR FILE..."""
import json, re, sys, collections, pathlib

CATS = ["everyday_conversations","emotional_support","daily_routines","learning_education",
 "work_career","technology","health_wellness","relationships","entertainment_hobbies",
 "travel_local","problem_solving","creative_conversations"]
FIELDS = ["id","category","subcategory","language","difficulty","source","conversation_type","messages"]
MALE = re.compile(r"\b(sakta hoon|sakta hu|karta hoon|karunga|dunga|sochu)\b|सकता हूँ|करूँगा|दूँगा", re.I)

def check(rec):
    errors, warnings = [], []
    for f in FIELDS:
        if not rec.get(f): errors.append(f"missing {f}")
    msgs = rec.get("messages") or []
    if len(msgs) < 6: errors.append(f"only {len(msgs)} messages (need 6)")
    for i, m in enumerate(msgs):
        if m.get("role") != ("user" if i % 2 == 0 else "assistant"): errors.append("roles do not alternate"); break
    if any(not str(m.get("content","")).strip() for m in msgs): errors.append("empty message")
    if rec.get("category") not in CATS: warnings.append(f"category not in the 12: {rec.get('category')}")
    for m in msgs:
        t = m.get("content","")
        if m.get("role") == "assistant":
            # quoted text is example wording for the user, not SOL speaking
            if MALE.search(re.sub(r"'[^']{8,}'", "", t)): warnings.append("SOL uses a male verb form")
            if "\\n" in t: warnings.append("literal \\n in text")
        if t.count("[") != t.count("]"): warnings.append("unbalanced [ ] in text")
    return errors, sorted(set(warnings))

def main(out, files):
    out = pathlib.Path(out); out.mkdir(parents=True, exist_ok=True)
    records = []
    for f in files: records += json.loads(pathlib.Path(f).read_text(encoding="utf-8"))
    records.sort(key=lambda r: r.get("id",""))
    good, rejected, warned, seen_id, seen_text, first = [], [], [], set(), set(), {}
    for r in records:
        errors, warnings = check(r)
        if r.get("id") in seen_id: errors.append("duplicate id")
        seen_id.add(r.get("id"))
        key = json.dumps([m.get("content") for m in r.get("messages",[])], ensure_ascii=False)
        if key in seen_text: errors.append("exact duplicate conversation")
        seen_text.add(key)
        opener = re.sub(r"\W+"," ", r["messages"][0]["content"].lower()).strip()
        if opener in first: warnings.append(f"same opening line as {first[opener]}")
        first.setdefault(opener, r["id"])
        if warnings: warned.append({"id": r["id"], "warnings": warnings})
        (rejected.append({"id": r["id"], "reasons": errors, "record": r}) if errors else good.append(r))
    def dump(name, data): (out/name).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    report = {"checked": len(records), "passed": len(good), "rejected": len(rejected),
      "language": collections.Counter(r["language"] for r in records),
      "category": collections.Counter(r["category"] for r in records),
      "categories_missing": [c for c in CATS if not any(r["category"]==c for r in records)],
      "reasons": collections.Counter(re.sub(r"only \d+","fewer than 6",e) for x in rejected for e in x["reasons"]),
      "warning_counts": collections.Counter(w.split(":")[0].split(" as ")[0] for x in warned for w in x["warnings"]),
      "warnings": warned}
    dump("sol_conversations.json", good); dump("rejected_records.json", rejected); dump("validation_report.json", report)
    print(json.dumps({k:v for k,v in report.items() if k!="warnings"}, ensure_ascii=False, indent=1))

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
