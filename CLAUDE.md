# Family meals site — notes for Claude

This repository is our family's weekly meal plan site: a menu with ingredient amounts, a meal tracker for Mom and Dad (as planned, different or skipped, with a Past tab for plan v actual), prep-day checklists and a shared grocery list. It's published with GitHub Pages. Meal logs and check-offs are saved to a Google Sheet through Google Apps Script.

**The usual job is the weekly update:** write the new `data/week.json`, run `python3 tools/build.py`, commit and push (the new archive copy and `data/archive/index.json` go with it). Most weeks nothing else changes.

## Files

| File | What it is | How often it changes |
|---|---|---|
| `data/week.json` | Everything for one week: menu, targets, ingredients, prep tasks, grocery list, Farm Bag order | Every week |
| `index.html` | The whole site: HTML, CSS and JS in one file, plus an embedded copy of `week.json` | Rarely; the embedded copy is refreshed by `tools/build.py` |
| `tools/build.py` | Checks `week.json`, embeds it in `index.html`, archives it | Rarely |
| `data/archive/` | One dated copy of each past week plus `index.json`, the list of weeks the Past tab reads. Both written by `tools/build.py` | Every week (automatic) |
| `apps-script/Code.gs` | Google Apps Script backend. It runs in Google, not from GitHub | Rarely |
| `README.md` | One-time setup steps for people | Rarely |
| `config.js` | The Apps Script web app link, the site's only setting | Almost never |

## Weekly update, step by step

1. **Get the inputs.** Calvin will give some of these: next week's menu or changes to it, the Sunday Farm Bag order confirmation (pasted text), and anything new (a guest, a food someone is tired of, a schedule change). If no new menu is given, ask whether to repeat last week or plan a new one. Don't guess.
2. **Write `data/week.json`** for the new week, following the household rules and the schema below. Start from the archived previous week so the structure carries over.
3. **Run `python3 tools/build.py`.** It refuses to finish if a day is missing a meal, an id is duplicated, a Farm Bag item points at a missing grocery item, or Mom's planned iron is below target on any day. Fix and rerun until it prints `OK`.
4. **Check the page.** Open `index.html` locally (for example `python3 -m http.server`) and click through Today, Week, Past, Prep and Groceries, so a bad edit never goes live.
5. **Commit and push** to `main`, with a message like `Week of Dec 7`. GitHub Pages republishes in about a minute.
6. **Report back briefly:** the menu highlights, Mom's lowest iron day, grocery changes that matter (anything much bigger or smaller than usual), and anything you assumed.

Check-offs are stored per week (the list name includes `week_start`), so a new week always starts with an empty grocery list and prep list. Don't clear the Google Sheet.

## Plan v actual

- On Today, Mom and Dad each mark their own meals: **As planned**, **Different** or **Skipped**. The kids' meals aren't tracked.
- The Sheet's `Log` tab stores these as `ate`, `swap` and `skip`. Keep those values; old rows depend on them.
- Different asks what was eaten instead (`note`), with calories and macros optional. Blank means not entered, and counts as zero in the totals.
- Skipped can carry a short reason in `note`.
- The Past tab lists every day up to today, newest first. It takes the plan from `week.json` and from `data/archive/` for earlier weeks, and the marks from the Sheet. Never delete archive files, or those weeks lose their plan.

## Look and feel

The site has a warm cookbook look, chosen by Calvin on Dec 1, 2026: cream paper, terracotta and deep green, Fraunces for headings and dish names, Instrument Sans for everything else.

- Colors are CSS variables at the top of the style block in `index.html` (`--paper`, `--card`, `--panel`, `--terra`, `--green`, `--gold`, `--beet`), with a dark set under `prefers-color-scheme: dark`. Change colors there, not on single rules, and keep text contrast at 4.5:1 or better in both sets.
- Terracotta is the accent (selected tab, Mom/Dad switch, labels). Green means done or on target, gold means "Different" or below target, beet means over target or a problem.
- The drawn icons live in one hidden SVG sprite at the top of `<body>`: one for each meal slot (`i-breakfast`, `i-am-snack`, `i-lunch`, `i-pm-snack`, `i-dinner`) and one for each tab. A new meal slot or tab needs its own symbol.
- Seasonal touches are automatic. `setSeason()` reads the month of the plan week's middle day and sets the small heading above the title, the ornament under it (`s-holiday`, `s-winter`, `s-spring`, `s-summer`, `s-autumn`) and the `--season` accent color. December is holiday, January and February winter, March to May spring, June to August summer, September to November autumn. Nothing in `week.json` controls it.
- In Mom and Dad's meals, text after the first ` · ` in a meal name shows as an italic note under the dish. Put the dish first and any note after it.

## Household rules for planning

**People**
- Mom and Dad track calories and macros.
- Lily (about 5½) and Teddy (about 3½) eat to hunger, with no targets.
- Teddy is home with the nanny for lunch. Lily takes a packed lunch on school days.

**Targets** (per meal; these live in `targets`)

| | Breakfast | AM snack | Lunch | PM snack | Dinner | Day |
|---|---|---|---|---|---|---|
| Mom kcal / protein g | 395 / 30 | 222 / 15 | 480 / 35 | 230 / 15 | 475 / 40 | 1,802 / 135 |
| Dad kcal / protein g | 542 / 40 | 290 / 20 | 620 / 45 | 290 / 20 | 758 / 60 | 2,500 / 185 |

**Iron**
- Mom's planned iron must be at or above 18 mg every day (`iron_target`).
- Every Family and Adults plan row carries `iron_mg`, an estimate at Mom's portion size.
- Leftovers meals use `iron_mg: null` and count as zero.
- Iron-fortified cereal (at least 8 mg per serving) is the main lever, along with beef, lentils, beans, chickpeas, edamame and cooked spinach.
- Note to pair iron foods with vitamin C, and keep big dairy, coffee and tea servings away from iron-rich meals.

**Style and safety**
- Mediterranean-style, tree nut-free.
- Check labels for tree nut cross-contact.
- Peanut butter only if tolerated and verified tree nut-safe.
- Pasteurized dairy only.
- Fully cook meat, fish and eggs. No deli meat or refrigerated smoked fish for Mom.
- Frozen berries get cooked for Mom unless her medical team says raw is fine. Raw microgreens or sprouts need her team's OK.
- For Teddy: soft, thin-cut or mashed food — no whole nuts, hard raw apple chunks or spoonfuls of nut butter.

**Prep days: Sunday, Wednesday, Friday**
- Sunday covers Monday through Wednesday morning.
- Wednesday covers Wednesday dinner through Friday morning.
- Friday covers Friday dinner through Sunday.
- Prep `date` values for Sunday prep are the Sunday *before* `week_start`.
- The nanny makes Teddy’s AM snack, lunch and PM snack Monday–Friday, and the kids’ weekday snacks. Keep those meals on the plan and their ingredients on the grocery list, but give them no `prep` tasks. If the nanny’s menu uses something from a family dinner, note it on that dinner’s `serves` line instead.
- Lily’s weekday lunchbox and all weekend kids’ food still get prep tasks.

**Leftovers**
- Monday–Thursday and Saturday dinners make 3 extra portions (Mom, Dad, Lily) for the next day's lunch. Those adult lunch rows read `Leftovers: <dinner>`.
- Saturday lunch and Sunday dinner are leftovers meals ("clean out the fridge"), with no ingredients.
- Monday lunch has no dinner before it, so plan it as its own meal.
- Mom eats only leftovers cooked in the last 1–2 days. Anything older than 3–4 days gets tossed.

**Lily's lunchbox** (school days, Monday–Friday)
- One small 100% juice box (4–6 oz) and one single-serve snack (chips, crackers or fruit punch).
- These go in the Kids Lunch ingredients and on the grocery list.

**Milk**
- Low-fat (1%) milk for cereal, as its own grocery item.
- Regular milk for cooking and smoothies.

**Ingredients**
- List amounts for every meal and snack, but leave out spices, salt and pepper.
- Family amounts are the whole batch, and dinners are sized for 7 portions when they carry over.
- Adult snacks show both amounts, as `Mom … · Dad …`.
- Portion guide: Dad about 1½× Mom, and each child about half of Mom.

**Grocery list**
- Totals must add up from the ingredients across the week. Round up to purchase sizes.
- Pantry staples go in "Pantry — buy only if needed".
- Use `change` to explain any quantity that differs from the usual, so the site shows an "updated" tag.

**Farm Bag**
- We order from Farm Bag on Sundays.
- When Calvin pastes a confirmation, add `farm_bag` with the invoice number, order date, total and every line item.
- Match each item to a grocery row:
  - `full`: it covers the whole row.
  - `partial`: it covers part of the row; put what's still needed in `remaining`.
  - `extra`: it's not on the plan; add a short note on how to use it.
- The "Small Share" line itself is `box`.
- The site's **Order placed** checkbox then marks the list.

## `week.json` schema

```text
week_start   "YYYY-MM-DD" (a Monday)
title        "Week of December 7 – 13, 2026"
iron_target  18
days         [["YYYY-MM-DD","Mon","Monday, December 7"], … 7 entries]
plan         [{date, day, who, slot, meal, iron_mg?}]
             who: "Family" (Breakfast, Dinner) | "Adults" (AM snack, Lunch, PM snack) | "Kids" (Breakfast, AM snack, Lunch, PM snack)
             iron_mg on Family and Adults rows only; null for leftovers meals
targets      [{person: "Mom"|"Dad", slot, kcal, protein, fat, carbs}]
ingredients  [{id, date, slot, who, serves, ingredient, amount}]   who matches the plan row it belongs to
prep         [{id, session: "Sunday prep"|"Wednesday prep"|"Friday prep", date, task, covers}]
grocery      [{id, section, item, qty, note, change}]
farm_bag     {vendor, invoice, order_date, total, items: [{name, producer, unit, qty, total, grocery_id|null, cover: "box"|"full"|"partial"|"extra", remaining|null, note}]}   optional
```

Ids only need to be unique within a week (`g01…` for grocery, `i001…` for ingredients, `p01…` for prep).

## Don'ts

- Don't edit the embedded `<script id="week-data">` block by hand. `tools/build.py` writes it.
- Don't put any medical diagnosis in this repository. It's public.
- The Apps Script web app link lives in `config.js` and there is no passphrase. Calvin chose this so the site works like the nanny planner, with nothing to set up on a phone. It means anyone who has the site address can read and change the meal log and check-offs, so don't store anything more private in the Sheet.
- Don't change `apps-script/Code.gs` unless asked. If you do, tell Calvin to redeploy with Deploy → Manage deployments → edit → New version, which keeps the same URL.
- Don't rename the Sheet tabs (`Log`, `Ticks`) or their columns. The site depends on them.
