# Family meals site — notes for any AI or person working on it

This repository is our family's weekly meal plan site: a menu with ingredient amounts, a meal tracker for Mom and Dad (as planned, different or skipped, with a Past tab for plan v actual), prep-day checklists with steps, and a shared grocery list that knows what is on hand and what each item is for. It's published with GitHub Pages. Meal logs, check-offs and on-hand amounts are saved to a Google Sheet through Google Apps Script.

The file is named `CLAUDE.md` for historical reasons. It is the guide for every assistant, whichever one you are, and `AGENTS.md` points here. Read all of it before changing anything.

**The usual job is the weekly update:** write the new `data/week.json`, run `python3 tools/build.py`, commit and push (the new archive copy and `data/archive/index.json` go with it). Most weeks nothing else changes.

## Working together

Calvin and his wife both work on this site, each with their own AI assistant, and both publish to the same repository. So that nobody undoes anyone else's work:

1. **Start from the newest copy.** Pull or re-read `main` before every change, even if you worked on it an hour ago. Read the last few commit messages to see what changed.
2. **Give every publish a version.** `version` in `data/week.json` is the week's Monday plus a counter: `2026.12.07.6` is the sixth publish for the week of December 7. Raise the counter by one each time you publish anything, and put the version in the commit message. A new week starts again at `.1`. The site shows the version under the title, so either person can see at a glance whether their phone has the latest.
3. **Run `python3 tools/build.py` before every commit.** It checks the week, copies it into `index.html` and stamps the version line. Never edit the embedded copy or the version line in `index.html` by hand.
4. **Update this file in the same commit** whenever you add a feature, change a rule or change the shape of `week.json`. If the notes and the site disagree, the next assistant will break something.
5. **Say what you changed** in the commit message, in plain words, so the other person's assistant can follow.

## Files

| File | What it is | How often it changes |
|---|---|---|
| `data/week.json` | Everything for one week: menu, targets, ingredients, prep tasks, grocery list, optional Farm Bag order | Every week |
| `index.html` | The whole site: HTML, CSS and JS in one file, plus an embedded copy of `week.json` | Rarely; the embedded copy and the version line are refreshed by `tools/build.py` |
| `tools/build.py` | Checks `week.json`, embeds it in `index.html`, stamps the version line, archives the week | Rarely |
| `data/archive/` | One dated copy of each week plus `index.json`, the list of weeks the Past tab reads. Both written by `tools/build.py` | Every week (automatic) |
| `apps-script/Code.gs` | Google Apps Script backend. It runs in Google, not from GitHub | Rarely |
| `config.js` | The Apps Script web app link, the site's only setting | Almost never |
| `README.md` | One-time setup steps for people | Rarely |
| `AGENTS.md` | One line that sends other assistants to this file | Never |

The Family HQ home page (`https://calvinproulx-ai.github.io/family-hq/`, repository `family-hq`) links to this site, reads `data/week.json` for its "Today at a glance" strip, and reads the prep check-offs and the to-do lists through the same Google script. It only reads. It has its own look (St. Augustine by the sea) and no longer follows this site's. Keep the fields it reads (`days`, `plan`, `prep`, `title`, `week_start`) in step with that repository's notes if the schema changes.

## Weekly update, step by step

1. **Get the inputs.** Some of these will be given: next week's menu or changes to it, the "Surplus for next week" list copied from the Groceries tab, a Farm Bag order confirmation if there is one, and anything new (a guest, a food someone is tired of, a schedule change). If no new menu is given, ask whether to repeat last week or plan a new one. Don't guess.
2. **Write `data/week.json`** for the new week, following the household rules and the schema below. Start from the archived previous week so the structure carries over. Set `version` to the new Monday plus `.1`.
3. **Run `python3 tools/build.py`.** It refuses to finish if a day is missing a meal, a target is missing, an id is duplicated, an ingredient or Farm Bag item points at something that isn't there, prep sessions are split up, or Mom's planned iron is below target on any day. It also prints notes, such as a grocery item no meal uses. Fix and rerun until it prints `OK`, and read the notes.
4. **Check the page.** Open `index.html` locally (for example `python3 -m http.server`) and click through Today, Week, Past, Prep and Groceries, so a bad edit never goes live.
5. **Commit and push** to `main`, with a message like `Week of Dec 14, version 2026.12.14.1`. GitHub Pages republishes in about a minute.
6. **Report back briefly:** the menu highlights, Mom's lowest iron day, grocery changes that matter (anything much bigger or smaller than usual), and anything you assumed.

Check-offs and on-hand amounts are stored per week (their keys include `week_start`), so a new week always starts with an empty grocery list and prep list. Don't clear the Google Sheet.

## Plan v actual

- On Today, every adult meal shows **a Mom row and a Dad row**, each with **As planned**, **Different** and **Skipped**, and the day shows both sets of targets. The kids' meals aren't tracked.
- **There is no "who am I" switch.** Until version 2026.12.14.2 the header had a Mom/Dad toggle and the page only showed the chosen one. Calvin had it removed on Dec 12, 2026; both are shown at once instead. Don't bring the toggle back, and don't make either person's row conditional.
- The Sheet's `Log` tab stores these as `ate`, `swap` and `skip`. Keep those values; old rows depend on them.
- Different asks what was eaten instead (`note`), with calories and macros optional. Blank means not entered, and counts as zero in the totals.
- Skipped can carry a short reason in `note`.
- The Past tab lists every day up to today, newest first. It takes the plan from `week.json` and from `data/archive/` for earlier weeks, and the marks from the Sheet. Never delete archive files, or those weeks lose their plan.
- Which meals Mom and Dad track comes from `adult_slots` in each week's file, so an older week with snacks still shows its snacks.

## Which week is on screen

- A **week picker** sits under the title: `‹`, a list of weeks, `›`. It reads `data/archive/index.json` for the earlier weeks and moves the whole page — Today, Week, Prep and Groceries all follow it. Added on Dec 12, 2026 because there was no way to look back at a week.
- `LIVE` is the week from `data/week.json`; `viewing` is the week_start on screen; `readOnly()` is true when they differ.
- **An earlier week is read-only.** After every draw, `lockEarlierWeek()` disables every button and input inside the Today, Week, Prep and Groceries panels, except picking a day and the copy/download buttons, and shows the "You are looking at an earlier week" notice with a Back to this week button. This is what stops an old grocery list being ticked by mistake. If you add a control to one of those panels that must keep working on an earlier week, add its id to the `keep` set.
- The Past tab and Week Review always work from `LIVE`, whichever week is on screen.

## Week Review

Open Week → Week Review. Each scheduled breakfast, lunch and dinner is rated separately for Mom & Dad and for Lily & Teddy. For shared dinners both columns use the family dinner. The week selector opens earlier menus. The buttons save to the shared Ticks tab under `review:<week_start>`; the item is `<meal-date>:<slot>:<group>:<yes|no>:<unique suffix>` and the last appended choice for the same meal date, slot and group wins. No Apps Script change is needed.

Before writing a future menu, read the shared review ticks or use **Copy meal preferences**, which joins ratings to their current and archived menus. Exclude meals with an effective No for the relevant group, including leftovers and the same dish under a slightly different name. Yes meals are eligible to repeat. Keep unreviewed meals eligible and let No win when separate occurrences disagree.

## Planned meal nutrition

Adult meal rows may have `nutrition` and `portions` keyed by Mom and Dad. Nutrition estimates use the measured portions and include dessert in the corresponding dinner estimate. As planned uses those estimates when present. Older weeks still use their original meal budgets. Optional `meal_notes` provides dated announcements and morning routine details on Today.

## Groceries tab

- **What each item is for.** Under every item, a "For" line lists the meals that use it; tapping it shows each meal with its day and amount. The site builds this from `ingredients`: an ingredient belongs to a grocery item when the two names are the same, or when the ingredient carries that item's `grocery_id`. So name each grocery item exactly like its ingredient. If they must differ (the list says "Boneless chicken breasts", the recipe says "Cooked chicken breast"), put `grocery_id` on the ingredient rows.
- **On hand and to order.** Each item has an "On hand" box in the item's own unit, and the site shows "To order" as the amount needed minus the amount on hand. This only works when `qty` is a number, a space, then the unit, such as `7.5 cups` or `4 each`. No fractions, ranges or "Check".
- **Save on-hand amounts** shares the numbers through the Sheet's `Stock` tab. Check marks are shared through `Ticks`. An item that is fully on hand counts as covered and its box is ticked for you.
- **Surplus for next week** is a note box kept only in the browser where it was typed. Its Copy button produces text to paste into the next meal-planning chat.
- **Farm Bag** is optional. When `farm_bag` is present, the tab shows the order and marks what it covers once "Order placed" is ticked.

## Prep tab

Prep days are Sunday, Wednesday and Friday. Every prep task has a short title, a `covers` line saying which meals it is for, and `steps`: numbered sentences that spell out what to do and how much, with amounts taken from that week's `ingredients`. The steps fold away once the task is checked.

What belongs in a session:

- **Tonight's dinner first.** Cut the vegetables, mix the sauce or marinade, measure the dry ingredients.
- **Make-ahead work for the days the session covers:** wash and chop sturdy produce, measure oats and other dry ingredients, cook grains, cook berries for a dessert, portion yogurt and fruit, set out shelf-stable items and lunch containers.
- **Thaw and ripen reminders:** "If the pork is frozen, move it to the fridge now", "Check the avocado; leave it on the counter if it is still firm".
- **A count of what the next days need** when something could run short (eggs, bread, bananas).
- **Packing and reserving:** how many lunch portions to set aside after which dinner, and for whom.

What to leave out or handle with care:

- No prep tasks for food the nanny makes (see the household rules).
- Don't cook proteins days ahead unless the plan says so. Mom eats only leftovers cooked in the last 1–2 days, so cooking early can push a later lunch past that limit.
- Raw ground meat and poultry are mixed and shaped on the day they are cooked.
- Don't pre-cut fruit that browns (apples, pears, bananas, avocado).
- Every amount in a step must match the `ingredients` rows it comes from. Check them.

Keep a task's `id` and meaning the same once it is published: check marks are saved by id. Add new tasks with new ids. Tasks of one session must sit together in the file.

## Look and feel

The site has a warm cookbook look, chosen by Calvin on Dec 1, 2026: cream paper, terracotta and deep green, Fraunces for headings and dish names, Instrument Sans for everything else.

- Colors are CSS variables at the top of the style block in `index.html` (`--paper`, `--card`, `--panel`, `--terra`, `--green`, `--gold`, `--beet`), with a dark set under `prefers-color-scheme: dark`. Change colors there, not on single rules, and keep text contrast at 4.5:1 or better in both sets.
- Terracotta is the accent (selected tab, Mom/Dad switch, labels). Green means done or on target, gold means "Different" or below target, beet means over target or a problem.
- The drawn icons live in one hidden SVG sprite at the top of `<body>`: one for each meal slot (`i-breakfast`, `i-am-snack`, `i-lunch`, `i-pm-snack`, `i-dinner`) and one for each tab. A new meal slot or tab needs its own symbol.
- Seasonal touches are automatic. `setSeason()` reads the month of the plan week's middle day and sets the small heading above the title, the ornament under it (`s-holiday`, `s-winter`, `s-spring`, `s-summer`, `s-autumn`) and the `--season` accent color. December is holiday, January and February winter, March to May spring, June to August summer, September to November autumn. Nothing in `week.json` controls it.
- **December is Christmas** (since version 2026.12.07.9, asked for by Calvin: "go heavy", dark reds, greens and gold, a 1950s Christmas mood, "maybe it's a Christmas tree"). When the season is `holiday`, the colors turn to deep red, evergreen and gold, with an evergreen night for dark mode; every panel gets a striped ribbon; a string of lights runs under the tabs; the seven day plates hang like glass ornaments; and a picture sits at the top of the page (`#yule`): a Christmas tree on a red plaid wall with tinsel, glass ornaments, presents, bottle-brush trees and a wreath. All of it is in one block at the end of the style sheet, scoped to `[data-season=holiday]`, so the page goes back to the winter look by itself in January. Beet turns to plum in December so "over target" still reads apart from the red accent.
- **The tree is the week's prep.** `trimTree()` (called by `render()`) counts the prep tasks checked off this week and lights that share of the tree's 14 bulbs, from the bottom up. The star lights only when every prep task is done, and the line under the picture says how many are done. The check-offs are the shared ones, so every device shows the same tree. Every drawing is our own: no artwork, characters or logos from any company.
- In Mom and Dad's meals and in desserts, text after the first ` · ` in a meal name shows as an italic note under the dish. Put the dish first and any note or method after it.
- The "Family HQ" button at the top of the header (`a.home`) goes back to the family home page. The nanny tracker has the same button. Keep it when the header changes.
- The tab sections carry no `id` on purpose. An id matching the `#tab` in the address would make the browser jump past the header.

## Household rules for planning

These describe the plan as published for the week of December 7, 2026. Where a rule changed that week, the old rule is noted. Ask Calvin or his wife before changing any of them.

**People**
- Mom and Dad track calories and macros.
- Lily (about 5½) and Teddy (about 3½) eat to hunger, with no targets.
- Teddy is home with the nanny for lunch. Lily takes a packed lunch on school days.

**Meals and targets** (per meal; these live in `targets`)
- Mom and Dad eat three meals: breakfast, lunch and dinner (`adult_slots`). Until the week of November 30 they also had morning and afternoon snacks; the day totals did not change when the snacks were dropped.
- The kids have breakfast, morning snack, lunch and afternoon snack, and share the family dinner and dessert.

| | Breakfast | Lunch | Dinner | Day |
|---|---|---|---|---|
| Mom kcal / protein g | 544 / 40 | 629 / 45 | 629 / 50 | 1,802 / 135 |
| Dad kcal / protein g | 733 / 53 | 811 / 58 | 956 / 74 | 2,500 / 185 |

**Leftovers and lunches**
- An adult lunch is normally the night before's dinner. Those meals' text **starts with** `Leftovers`, which is how the page and any checker tell them apart — keep that convention.
- A dinner that feeds the next day says so after the ` · `, naming who for: `reserve Tuesday lunch portions and Lily's wrap`.
- When an adult lunch is deliberately cooked instead, the dinner before it must **not** promise lunch portions, no prep step may set adult portions aside, and that dinner's ingredient `serves` must not count them. Otherwise the kitchen keeps back food nothing in the week eats.
- This went wrong in the week of December 14, 2026: Tuesday's pasta said "reserve Wednesday lunch portions" and its prep set aside two adult portions, but Wednesday's adult lunch was a salmon bowl. Two portions were cooked and shopped for a meal that did not exist. Calvin spotted it, not the tooling.
- **Check every adult lunch against the dinner before it before publishing.**

**Dessert**
- Each dinner has a small family dessert: a `Family` / `Dessert` plan row, shown under the dinner card. Fruit or yogurt based, about 4 small servings, with a step the kids can do themselves. The method goes after the first ` · `.

**Iron**
- Mom's planned iron must be at or above 18 mg every day (`iron_target`).
- Every Family and Adults plan row carries `iron_mg`, an estimate at Mom's portion size.
- Leftovers meals use `iron_mg: null` and count as zero.
- Mom's breakfast adds one labeled serving of iron-fortified cereal with 1% milk and 6 fl oz of 100% orange juice. The cereal's iron per serving is written in its ingredient name; use the number on the box the family buys.
- Other levers are beef, lentils, beans, chickpeas, edamame and cooked spinach.
- Note to pair iron foods with vitamin C, and keep big dairy, coffee and tea servings away from iron-rich meals.

**Style and safety**
- Mediterranean-style.
- Tree nuts: keep the plan tree nut-free. Pistachios and cashews in particular are never used. Check labels for tree nut cross-contact.
- Peanuts: school lunches, packaged snacks and treats are peanut-free. Peanut butter appears only in food eaten at home.
- Pasteurized dairy only.
- Fully cook meat, fish and eggs. No deli meat or refrigerated smoked fish for Mom.
- Frozen berries get cooked for Mom unless her medical team says raw is fine. Raw microgreens or sprouts need her team's OK.
- For Teddy: soft, thin-cut or mashed food — no whole nuts, hard raw apple chunks or spoonfuls of nut butter.
- The Notes tab on the site carries the family-facing wording of these rules. Change both together.

**Prep days: Sunday, Wednesday, Friday**
- Sunday covers Monday through Wednesday morning.
- Wednesday covers Wednesday dinner through Friday morning.
- Friday covers Friday dinner through Sunday.
- Prep `date` values for Sunday prep are the Sunday *before* `week_start`.
- The nanny makes Teddy’s AM snack, lunch and PM snack Monday–Friday, and the kids’ weekday snacks. Keep those meals on the plan and their ingredients on the grocery list, but give them no `prep` tasks. If the nanny’s menu uses something from a family dinner, say so on that dinner’s `serves` line and in the task that reserves the portions.
- Lily’s weekday lunchbox and all weekend kids’ food still get prep tasks.
- Monday's adult lunch has no dinner before it. If it needs cooking, Sunday prep cooks it.
- See "Prep tab" above for how to write the tasks and their steps.

**Leftovers**
- Dinners carry over into the next day's lunches. Each dinner's `serves` line says how many portions to reserve and for whom, and that adult lunch row reads `Leftovers: <dinner>`.
- After a fish dinner, Mom and Dad take the leftovers and Lily gets a separately packed school lunch.
- Saturday lunch and Sunday dinner are leftovers meals, with little or nothing new to cook.
- Mom eats only leftovers cooked in the last 1–2 days. Anything older than 3–4 days gets tossed.

**Lily's lunchbox** (school days, Monday–Friday)
- A main, one shelf-stable school snack (for example an applesauce pouch, a meat stick or yogurt melts), one small lunchbox treat (2 mini marshmallows or 2 mini chocolate candies) and one 100% juice box (4–6 oz).
- All of it is peanut-free, goes in the Kids Lunch ingredients and on the grocery list.

**Milk**
- Low-fat (1%) milk for cereal, as its own grocery item.
- Regular milk for cooking and smoothies.

**Ingredients**
- List amounts for every meal, snack and dessert, but leave out spices, salt and pepper.
- Family amounts are the whole batch, sized for the portions on the `serves` line.
- Portion guide: Dad about 1½× Mom, and each child about half of Mom.

**Grocery list**
- One grocery item for each ingredient name, named exactly the same, with `qty` as a number and a unit.
- Totals must add up from the ingredients across the week.
- Use `change` to explain any quantity that was adjusted, so the site shows an "updated" tag.

**Farm Bag** (only in weeks with an order)
- When a confirmation is pasted in, add `farm_bag` with the invoice number, order date, total and every line item.
- Match each item to a grocery row:
  - `full`: it covers the whole row.
  - `partial`: it covers part of the row; put what's still needed in `remaining`.
  - `extra`: it's not on the plan; add a short note on how to use it.
- The "Small Share" line itself is `box`.
- The site's **Order placed** checkbox then marks the list.

## `week.json` schema

```text
version      "2026.12.07.6"   the week's Monday plus a counter; raise it on every publish
week_start   "YYYY-MM-DD" (a Monday)
title        "Week of December 7 – 13, 2026"
iron_target  18
adult_slots  ["Breakfast","Lunch","Dinner"]   the meals Mom and Dad track; leave out for all five
days         [["YYYY-MM-DD","Mon","Monday, December 7"], … 7 entries]
plan         [{date, day, who, slot, meal, iron_mg?}]
             who: "Family" (Breakfast, Dinner, Dessert) | "Adults" (Lunch, and AM snack / PM snack when used)
                  | "Kids" (Breakfast, AM snack, Lunch, PM snack)
             iron_mg on Family and Adults rows only; null for leftovers meals
targets      [{person: "Mom"|"Dad", slot, kcal, protein, fat, carbs}]   one row per person for each adult slot
ingredients  [{id, date, slot, who, serves, ingredient, amount, grocery_id?}]   date, slot and who match a plan row
             grocery_id only when the ingredient's name differs from its grocery item's name
prep         [{id, session: "Sunday prep"|"Wednesday prep"|"Friday prep", date, task, covers, steps: ["…", "…"]}]
grocery      [{id, section, item, qty: "<number> <unit>", note, change}]
farm_bag     {vendor, invoice, order_date, total, items: [{name, producer, unit, qty, total, grocery_id|null, cover: "box"|"full"|"partial"|"extra", remaining|null, note}]}   optional
```

Ids only need to be unique within a week.

## Google Sheet and script

- The Sheet has three tabs made by the script: `Log` (meal marks), `Ticks` (prep and grocery check-offs) and `Stock` (on-hand amounts by week). The Family HQ adds `Links` (and `Tasks`, from the task lists it showed until 2026.12.08.2; the tab and the `task` action stay, though no page uses them now). The Thermo To Do planner (repository `thermo-to-do`) adds `Thermo` and the Family To Do planner (repository `family-to-do`) adds `Family`: one row per entry, with the entry as JSON text. Since Dec 9, 2026 the Family HQ's sealed page (`family-hq/mischief`) keeps the words of a one-season plan the same way in `Elves` (`?plan=elves`), and its check-offs in `Ticks` under the list `elves:2026-12-12`; none of those words belong in any repository.
- The site reads everything with a plain GET and writes with a POST whose body is JSON with an `action`: `log`, `tick` or `stock` for this site; `link` for the Family HQ; `plan` for the Thermo To Do and Family To Do planners, which read with `?plan=thermo` and `?plan=family` (see "shared planner lists" in the script). To give another planner page its own list, add a line to `PLAN_TABS` in the script and redeploy.
- Text that people type for the Family HQ (task titles, list names, due dates, link names) is written cell by cell as plain text (`TEXT_COLS` in the script). Google Sheets otherwise turns `12/25` or `2026-12-07` into a date, and `appendRow` does that even in a column formatted as plain text. Keep that in mind for any new tab that stores typed text.
- `apps-script/Code.gs` in this repository is the copy of record. After changing it, paste it into the Apps Script editor attached to the Sheet and redeploy with Deploy → Manage deployments → edit → New version, which keeps the same address. A new deployment would change the address and break both sites until `config.js` is updated in both.

## Don'ts

- Don't edit the embedded `<script id="week-data">` block or the version line in `index.html` by hand. `tools/build.py` writes both.
- Don't put any medical diagnosis in this repository. It's public.
- Don't add a passphrase or settings screen. The web app link lives in `config.js` on purpose, so the site works with nothing to set up on a phone. It also means anyone who has the site address can read and change the meal log, check-offs and on-hand amounts, so don't store anything more private in the Sheet.
- Don't rename the Sheet tabs or their columns. The sites depend on them.
- Don't reuse a prep or grocery `id` for a different thing within a week. Saved check marks would land on the wrong line.
