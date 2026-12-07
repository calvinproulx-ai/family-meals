#!/usr/bin/env python3
"""Check data/week.json and copy it into index.html.

Run from the repository root after every change to data/week.json:
    python3 tools/build.py
It stops with a list of problems if anything is off, so nothing broken gets pushed.
It also prints notes: things worth a look that don't stop the build.
"""
import json, re, shutil, sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEEK = ROOT / "data" / "week.json"
PAGE = ROOT / "index.html"

ALL_ADULT_SLOTS = ["Breakfast", "AM snack", "Lunch", "PM snack", "Dinner"]
KID_SLOTS = ["Breakfast", "AM snack", "Lunch", "PM snack"]
SESSIONS = ["Sunday prep", "Wednesday prep", "Friday prep"]

w = json.loads(WEEK.read_text(encoding="utf-8"))
problems, notes = [], []

need = ["week_start", "title", "iron_target", "days", "plan", "targets", "grocery", "ingredients", "prep"]
problems += [f"week.json is missing '{k}'" for k in need if k not in w]
if problems:
    sys.exit("\n".join(problems))

dates = [d[0] for d in w["days"]]
if len(dates) != 7:
    problems.append(f"expected 7 days, found {len(dates)}")
if dates[0] != w["week_start"]:
    problems.append("week_start must equal the first day in 'days'")

# Which meals Mom and Dad track this week. Leave adult_slots out for all five.
adult_slots = w.get("adult_slots", ALL_ADULT_SLOTS)
unknown = [s for s in adult_slots if s not in ALL_ADULT_SLOTS]
if unknown:
    problems.append(f"adult_slots has unknown meals {unknown}; use only {ALL_ADULT_SLOTS}")


def owner(slot):
    """Who a Mom-and-Dad meal belongs to in the plan."""
    return "Family" if slot in ("Breakfast", "Dinner") else "Adults"


plan_keys = Counter((r["date"], r["slot"], r["who"]) for r in w["plan"])
for d in dates:
    for slot in adult_slots:
        if (d, slot, owner(slot)) not in plan_keys:
            problems.append(f"plan has no {owner(slot)} {slot} on {d}")
    for slot in KID_SLOTS:
        if (d, slot, "Kids") not in plan_keys:
            problems.append(f"plan has no Kids {slot} on {d}")
for (d, slot, who), n in plan_keys.items():
    if n > 1:
        problems.append(f"plan has {n} rows for {who} {slot} on {d}")
    ok = (who == "Kids" and slot in KID_SLOTS) or (slot in ALL_ADULT_SLOTS and who == owner(slot)) \
        or (slot == "Dessert" and who == "Family")
    if not ok:
        problems.append(f"plan row {who} {slot} on {d} is not a meal the site shows")
bad = sorted({r["date"] for r in w["plan"] + w["ingredients"]} - set(dates))
if bad:
    problems.append(f"rows dated outside the week: {bad}")

# Mom and Dad each need a target for every meal they track
for person in ("Mom", "Dad"):
    have = {r["slot"] for r in w["targets"] if r["person"] == person}
    for slot in adult_slots:
        if slot not in have:
            problems.append(f"targets has no {slot} row for {person}")

# Mom's planned iron must reach the target every day
for d in dates:
    iron = sum(float(r["iron_mg"]) for r in w["plan"] if r["date"] == d and r["who"] != "Kids" and r.get("iron_mg") is not None)
    if iron < w["iron_target"]:
        problems.append(f"Mom's planned iron on {d} is {iron:.1f} mg, below {w['iron_target']}")

for name in ("grocery", "ingredients", "prep"):
    dup = [i for i, n in Counter(r["id"] for r in w[name]).items() if n > 1]
    if dup:
        problems.append(f"duplicate {name} ids: {dup}")

# Every ingredient belongs to a meal on the plan
for r in w["ingredients"]:
    if (r["date"], r["slot"], r["who"]) not in plan_keys:
        problems.append(f"ingredient {r['id']} ({r['ingredient']}) has no plan row for {r['who']} {r['slot']} on {r['date']}")

gids = {g["id"] for g in w["grocery"]}
for r in w["ingredients"]:
    if r.get("grocery_id") and r["grocery_id"] not in gids:
        problems.append(f"ingredient {r['id']} points at missing grocery id {r['grocery_id']}")
for item in (w.get("farm_bag") or {}).get("items", []):
    if item.get("grocery_id") and item["grocery_id"] not in gids:
        problems.append(f"Farm Bag item '{item['name']}' points at missing grocery id {item['grocery_id']}")
    if item.get("cover") == "partial" and not item.get("remaining"):
        problems.append(f"Farm Bag item '{item['name']}' is partial but has no 'remaining'")

# Prep: known sessions, grouped together, steps written as a list of sentences
order = [r["session"] for r in w["prep"]]
for r in w["prep"]:
    if r["session"] not in SESSIONS:
        problems.append(f"prep {r['id']} has session '{r['session']}'; use one of {SESSIONS}")
    steps = r.get("steps")
    if steps is not None and not (isinstance(steps, list) and all(isinstance(s, str) and s.strip() for s in steps)):
        problems.append(f"prep {r['id']}: 'steps' must be a list of sentences")
if [s for i, s in enumerate(order) if i == 0 or s != order[i - 1]] != list(dict.fromkeys(order)):
    problems.append("prep tasks of the same session must sit together, or the site repeats the session heading")

if "version" in w and not re.fullmatch(r"[0-9A-Za-z.\-]{1,24}", str(w["version"])):
    problems.append("version must be a short code such as 2026.12.07.6")

if problems:
    sys.exit("Fix these before publishing:\n- " + "\n- ".join(problems))

# ---- notes: worth a look, but they don't stop the build
norm = lambda s: re.sub(r"\s+", " ", str(s)).strip().lower()
by_id = {r["grocery_id"] for r in w["ingredients"] if r.get("grocery_id")}
by_name = {norm(r["ingredient"]) for r in w["ingredients"] if not r.get("grocery_id")}
unused = [g["item"] for g in w["grocery"] if g["id"] not in by_id and norm(g["item"]) not in by_name]
if unused:
    notes.append("no meal uses these grocery items, so the site can't say what they are for "
                 "(name the item exactly like its ingredient, or give the ingredient a grocery_id): " + ", ".join(unused))
no_box = [g["item"] for g in w["grocery"] if not re.match(r"^\d+(?:\.\d+)?\s+\S", str(g["qty"]))]
if no_box:
    notes.append("these grocery amounts are not 'number unit' (for example '7.5 cups'), so they get no On hand box: " + ", ".join(no_box))
no_steps = [r["id"] for r in w["prep"] if not r.get("steps")]
if no_steps:
    notes.append("prep tasks without steps: " + ", ".join(no_steps))
if "version" not in w:
    notes.append("week.json has no version, so the site shows no version line")

# Embed a copy in the page so it still opens if data/week.json can't be fetched
html = PAGE.read_text(encoding="utf-8")
blob = json.dumps(w, ensure_ascii=False).replace("</", "<\\/")
new, n = re.subn(r'(<script id="week-data" type="application/json">).*?(</script>)',
                 lambda m: m.group(1) + blob + m.group(2), html, count=1, flags=re.S)
if n != 1:
    sys.exit("Couldn't find the week-data block in index.html")

# The version line under the title comes from week.json, so the number lives in one place
label = ("Version " + str(w["version"])) if "version" in w else ""
new, n = re.subn(r'(<p class="muted small" id="planner-version"[^>]*>)[^<]*(</p>)',
                 lambda m: m.group(1) + label + m.group(2), new, count=1)
if n != 1:
    sys.exit("Couldn't find the planner-version line in index.html")
PAGE.write_text(new, encoding="utf-8")

# Keep a dated copy of every week
arch = ROOT / "data" / "archive" / f"week-{w['week_start']}.json"
arch.parent.mkdir(parents=True, exist_ok=True)
shutil.copyfile(WEEK, arch)

# List the archived weeks so the Past tab can find earlier plans
weeks = sorted(p.stem[len("week-"):] for p in arch.parent.glob("week-*.json"))
(arch.parent / "index.json").write_text(json.dumps({"weeks": weeks}) + "\n", encoding="utf-8")
for note in notes:
    print("Note: " + note)
print(f"OK: {w['title']}" + (f" (version {w['version']})" if "version" in w else "")
      + f" checked, embedded in index.html, archived to {arch.relative_to(ROOT)}")
