# Family meals

A weekly meal plan, tracker, prep list and shared grocery list for our family. Mom and Dad mark each meal as planned, different or skipped, and the Past tab shows plan v actual for every day.
The page runs on GitHub Pages. Meal logs and check-offs are saved to a Google Sheet through Google Apps Script, so both of us see the same record from any phone or computer.

## What's in this repository

- `index.html`: the whole site
- `config.js`: the link to the Google Sheet's web app, the site's only setting
- `data/week.json`: this week's menu, targets, ingredients, prep tasks and grocery list
- `apps-script/Code.gs`: the Google Apps Script backend (paste it into the Sheet; it doesn't run from GitHub)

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

The Sheet gets two tabs on first use: **Log** for meals marked As planned, Different or Skipped, and **Ticks** for grocery and prep check-offs.

### 3. On each phone
Nothing to set up. Open the site and tap Mom or Dad at the top; the site remembers it on that device. Tip: add the site to your home screen.

## Each week
Open Claude Code in this repository and ask it to update the week. `CLAUDE.md` tells it how. It writes `data/week.json`, runs `python3 tools/build.py` (which checks the file and copies it into `index.html`), then commits and pushes. Grocery and prep check-offs start fresh each week; the Google Sheet keeps every week's log.

## If you change Code.gs later
Use Deploy > Manage deployments > edit (pencil) > Version: New version. This keeps the same URL. A brand-new deployment gets a new URL, which you'd have to paste into Settings again.

## Privacy
- A public repository means anyone with the link can see the menu, notes and grocery list. Make the repository private if you prefer; GitHub Pages on a private repository needs a paid GitHub plan.
- Logs and check-offs live in your Google Sheet, reached through the link in `config.js`. There is no passphrase, the same as the nanny planner, so anyone who has the site address can read and change them. The script can touch only that one spreadsheet.
