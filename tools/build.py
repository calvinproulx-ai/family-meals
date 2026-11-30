#!/usr/bin/env python3
"""Check data/week.json and copy it into index.html.

Run from the repository root after every change to data/week.json:
    python3 tools/build.py
It stops with a list of problems if anything is off, so nothing broken gets pushed.
"""
import json, re, shutil, sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEEK = ROOT / "data" / "week.json"
PAGE = ROOT / "index.html"

w = json.loads(WEEK.read_text(encoding="utf-8"))
problems = []

need = ["week_start", "title", "iron_target", "days", "plan", "targets", "grocery", "ingredients", "prep"]
problems += [f"week.json is missing '{k}'" for k in need if k not in w]
if problems:
    sys.exit("\n".join(problems))

dates = [d[0] for d in w["days"]]
if len(dates) != 7:
    problems.append(f"expected 7 days, found {len(dates)}")
if dates[0] != w["week_start"]:
    problems.append("week_start must equal the first day in 'days'")

slots_adult = ["Breakfast", "AM snack", "Lunch", "PM snack", "Dinner"]
for d in dates:
    for slot in slots_adult:
        who = "Family" if slot in ("Breakfast", "Dinner") else "Adults"
        if not any(r["date"] == d and r["slot"] == slot and r["who"] == who for r in w["plan"]):
            problems.append(f"plan has no {who} {slot} on {d}")
    for slot in slots_adult[:4]:
        if not any(r["date"] == d and r["slot"] == slot and r["who"] == "Kids" for r in w["plan"]):
            problems.append(f"plan has no Kids {slot} on {d}")
bad = sorted({r["date"] for r in w["plan"] + w["ingredients"]} - set(dates))
if bad:
    problems.append(f"rows dated outside the week: {bad}")

# Mom's planned iron must reach the target every day
for d in dates:
    iron = sum(float(r["iron_mg"]) for r in w["plan"] if r["date"] == d and r["who"] != "Kids" and r.get("iron_mg") is not None)
    if iron < w["iron_target"]:
        problems.append(f"Mom's planned iron on {d} is {iron:.1f} mg, below {w['iron_target']}")

for name in ("grocery", "ingredients", "prep"):
    dup = [i for i, n in Counter(r["id"] for r in w[name]).items() if n > 1]
    if dup:
        problems.append(f"duplicate {name} ids: {dup}")

gids = {g["id"] for g in w["grocery"]}
for item in (w.get("farm_bag") or {}).get("items", []):
    if item.get("grocery_id") and item["grocery_id"] not in gids:
        problems.append(f"Farm Bag item '{item['name']}' points at missing grocery id {item['grocery_id']}")
    if item.get("cover") == "partial" and not item.get("remaining"):
        problems.append(f"Farm Bag item '{item['name']}' is partial but has no 'remaining'")

if problems:
    sys.exit("Fix these before publishing:\n- " + "\n- ".join(problems))

# Embed a copy in the page so it still opens if data/week.json can't be fetched
html = PAGE.read_text(encoding="utf-8")
blob = json.dumps(w, ensure_ascii=False).replace("</", "<\\/")
new, n = re.subn(r'(<script id="week-data" type="application/json">).*?(</script>)',
                 lambda m: m.group(1) + blob + m.group(2), html, count=1, flags=re.S)
if n != 1:
    sys.exit("Couldn't find the week-data block in index.html")
PAGE.write_text(new, encoding="utf-8")

# Keep a dated copy of every week
arch = ROOT / "data" / "archive" / f"week-{w['week_start']}.json"
arch.parent.mkdir(parents=True, exist_ok=True)
shutil.copyfile(WEEK, arch)

# List the archived weeks so the Past tab can find earlier plans
weeks = sorted(p.stem[len("week-"):] for p in arch.parent.glob("week-*.json"))
(arch.parent / "index.json").write_text(json.dumps({"weeks": weeks}) + "\n", encoding="utf-8")
print(f"OK: {w['title']} checked, embedded in index.html, archived to {arch.relative_to(ROOT)}")
