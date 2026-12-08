# Family meals

A weekly meal plan, tracker, prep list and shared grocery list for our family. Mom and Dad mark each meal as planned, different or skipped, and the Past tab shows plan v actual for every day. The Prep tab lists each task's steps with amounts, and the grocery list shows what each item is for, what is on hand and what is left to order.
The page runs on GitHub Pages. Meal logs, check-offs and on-hand amounts are saved to a Google Sheet through Google Apps Script, so both of us see the same record from any phone or computer.

It is one part of our Family HQ: https://calvinproulx-ai.github.io/family-hq/

## What's in this repository

- `index.html`: the whole site
- `config.js`: the link to the Google Sheet's web app, the site's only setting
- `data/week.json`: this week's menu, targets, ingredients, prep tasks and grocery list
- `apps-script/Code.gs`: the Google Apps Script backend (paste it into the Sheet; it doesn't run from GitHub)
- `tools/build.py`: checks the week and copies it into the page
- `CLAUDE.md`: the working notes for whoever updates the site, person or AI assistant (`AGENTS.md` points to it)

## One-time setup

### 1. Publish the site on GitHub Pages
1. Create a new repository, for example `family-meals`.
2. Upload `index.html`, `config.js`, `README.md` and the `data` and `apps-script` folders.
3. Go to Settings > Pages. Under "Build and deployment", choose "Deploy from a branch", pick `main` and `/ (root)`, and save.
4. After a minute the site is live at `https://<your-username>.github.io/family-meals/`.

### 2. Create the Google Sheet and Apps Script
1. Create a new Google Sheet named "Family meals".
2. Go to Extensions > Apps Script. Delete the starter code, paste in all of `apps-script/Code.gs`, and save.
3. Click Deploy > New deployment. Choose type "Web app", set "Execute as" to **Me** and "Who has access" to **Anyone**, then Deploy. Approve the permission prompt.
4. Copy the web app URL. It ends in `/exec`. Paste it between the quotes in `config.js` and commit.

The Sheet gets its tabs on first use: **Log** for meals marked As planned, Different or Skipped, **Ticks** for grocery and prep check-offs, and **Stock** for on-hand grocery amounts. The Family HQ adds **Links** (and **Tasks**, from the task lists it used to show), the Thermo To Do planner adds **Thermo** and the Family To Do planner adds **Family**.

### 3. On each phone
Nothing to set up. Open the site and tap Mom or Dad at the top; the site remembers it on that device. Tip: add the site to your home screen.

## Each week
Ask your AI assistant to update the week in this repository. `CLAUDE.md` tells it how, whichever assistant it is. It writes `data/week.json`, raises the version, runs `python3 tools/build.py` (which checks the file and copies it into `index.html`), then commits and pushes. Grocery and prep check-offs start fresh each week; the Google Sheet keeps every week's log.

Two of us work on this, each with our own assistant. The version under the site's title tells you whether your phone is showing the latest publish.

## If you change Code.gs later
Use Deploy > Manage deployments > edit (pencil) > Version: New version. This keeps the same URL. A brand-new deployment gets a new URL, which you'd have to paste into `config.js` here and in the Family HQ repository.

## Privacy
- A public repository means anyone with the link can see the menu, notes and grocery list. Make the repository private if you prefer; GitHub Pages on a private repository needs a paid GitHub plan.
- Logs, check-offs, on-hand amounts, the Family HQ's quick links and the Thermo To Do and Family To Do lists live in your Google Sheet, reached through the link in `config.js`. There is no passphrase, the same as the nanny planner, so anyone who has the site address can read and change them. The script can touch only that one spreadsheet.
