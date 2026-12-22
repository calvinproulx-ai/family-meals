/**
 * @OnlyCurrentDoc Limits this script to the spreadsheet it lives in, so Google asks for access to this one sheet only.
 */

/**
 * Family Meals — Google Apps Script backend.
 * Paste into Extensions > Apps Script on a new Google Sheet, then
 * Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone)
 * and put the web app URL in config.js.
 *
 * There is no passphrase, the same as the nanny planner: anyone who has the
 * web app link can read and change the tabs below, and nothing else.
 *
 * Sheets created automatically:
 *   Log   — one row per person, day and meal slot. status is ate (as planned),
 *           swap (different; note says what was eaten instead) or skip (skipped; note says why)
 *   Ticks — shared check-offs for the grocery list and prep sessions
 *   Stock — shared on-hand quantities for the weekly grocery list
 *   Tasks — the task lists the Family HQ used to show (one row per task; kept, no page shows them now)
 *   Links — the Family HQ's quick links
 *   Thermo — the Thermo To Do planner's shared list (one row per entry; see "shared planner lists" below)
 *   Family — the Family To Do planner's shared list, kept the same way
 *   Elves  — the words of the December plan shown by the Family HQ's "Mischief Dept." page (family-hq/mischief), kept the same way
 *
 * The Family HQ home page (repository family-hq), the Thermo To Do page (repository thermo-to-do) and the Family To Do page
 * (repository family-to-do) use this same web app.
 */
const LOG_H = ['id', 'date', 'person', 'slot', 'status', 'kcal', 'protein', 'fat', 'carbs', 'note', 'updated'];
const TICK_H = ['id', 'list', 'item', 'done', 'updated'];
const STOCK_H = ['id', 'week', 'key', 'quantity', 'updated'];
const TASK_H = ['id', 'list', 'due', 'owner', 'title', 'done', 'done_at', 'created', 'updated'];
const LINK_H = ['id', 'label', 'url', 'updated'];
const OWNERS = ['Mom', 'Dad', 'Either'];
const HQ_MAX_ROWS = 1000;
// Columns that must stay exactly as typed. Without this, Sheets turns a title such as 12/25 or a due date such as 2026-12-07 into a date
const TEXT_COLS = { Tasks: ['id', 'list', 'due', 'owner', 'title'], Links: ['id', 'label', 'url'] };
const PEOPLE = ['Mom', 'Dad'];
const PLAN_H = ['id', 'json', 'updated'];
const PLAN_TABS = { thermo: 'Thermo', family: 'Family', elves: 'Elves' };   // the name a page asks for -> the tab that holds its list
const PLAN_MAX_ROWS = 2000;
// Goals. The wording in the Goals tab NEVER leaves this script: goalsState_ answers counts only.
// The tab is deliberately absent from PLAN_TABS, because that service returns whole lists including their text.
const GOALS_TAB = 'Goals';
const GOALS_DONE = 'Done';
const GOALS_UNDONE = 'Not started';   // what unticking writes back, and already the status the 2027 rows carry
const GOALS_MAX_ROWS = 2000;
// The ONLY boards whose goal wording may leave this script. Everything else answers counts alone, however it is asked.
// Add a board name here, and redeploy, only once the person whose board it is has said their goals may go on a public page.
const GOALS_WORDS = ['Proulx', 'Tay'];
const SLOTS = ['Breakfast', 'AM snack', 'Lunch', 'PM snack', 'Dinner'];
const STATUSES = ['ate', 'swap', 'skip'];

function doGet(e) {
  if (e && e.parameter && e.parameter.stock) {
    const week = e.parameter.stock;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return out_({ ok: false, error: 'bad_request' });
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try { return out_(stockState_(week)); } finally { lock.releaseLock(); }
  }
  if (e && e.parameter && e.parameter.hq) return out_(hqState_());
  if (e && e.parameter && e.parameter.goals) return out_(goalsState_(e.parameter.words === '1'));
  if (e && e.parameter && e.parameter.plan) {
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try { return out_(planState_(String(e.parameter.plan))); } finally { lock.releaseLock(); }
  }
  return out_(state_());
}

// How many goals each board has in each area, and how many are done. No goal wording is read into the reply:
// the only text that leaves is the area label, and a row may carry its own label in "Shown as" to keep even that
// off the page. A row with an empty Goal is a placeholder for an area and is not counted.
function goalsState_(wantWords) {
  const sh = SpreadsheetApp.getActive().getSheetByName(GOALS_TAB);
  if (!sh) return { ok: true, goals: [] };
  const last = Math.min(sh.getLastRow(), GOALS_MAX_ROWS + 1);
  if (last < 2) return { ok: true, goals: [] };
  const rows = sh.getRange(2, 1, last - 1, 9).getValues();
  const seen = {}, out = [];
  for (let i = 0; i < rows.length; i++) {
    const board = String(rows[i][0] == null ? '' : rows[i][0]).trim();
    const year = String(rows[i][1] == null ? '' : rows[i][1]).trim().slice(0, 4);
    const area = String(rows[i][2] == null ? '' : rows[i][2]).trim();
    const hasGoal = String(rows[i][3] == null ? '' : rows[i][3]).trim() !== '';
    const status = String(rows[i][4] == null ? '' : rows[i][4]).trim();
    const shown = String(rows[i][8] == null ? '' : rows[i][8]).trim();
    if (!board || !/^\d{4}$/.test(year) || !area || !hasGoal) continue;
    const label = (shown || area).slice(0, 40);
    const key = board + '|' + year + '|' + label;
    let row = seen[key];
    if (!row) { row = seen[key] = { board: board.slice(0, 20), year: Number(year), area: label, done: 0, total: 0 }; out.push(row); }
    row.total++;
    if (status === GOALS_DONE) row.done++;
    // Wording travels only when asked for AND only for a board on the list above.
    if (wantWords && GOALS_WORDS.indexOf(board) >= 0) {
      if (!row.items) row.items = [];
      if (row.items.length < 200) row.items.push({ goal: String(rows[i][3]).trim().slice(0, 160), done: status === GOALS_DONE });
    }
  }
  return { ok: true, goals: out, worded: GOALS_WORDS.slice(0) };
}

/* ---------- ticking one goal off, from the goals page ----------
 * { action: 'goal', board, year, area, i, goal: '<its wording>', done: true | false }
 * Only a board on GOALS_WORDS can be ticked here: those are the only boards whose goals the page shows, so a
 * request naming any other board is refused rather than written blind. "i" is the goal's place within its area,
 * counted exactly as goalsState_ counts it, and the wording must still match that row before anything is written
 * -- so a goal reordered or reworded in the sheet since the page loaded is left alone and the page is told.
 * The reply is the whole goals state, so the page redraws from the sheet rather than from its own guess.
 */
function saveGoal_(b) {
  const board = String(b.board == null ? '' : b.board).trim();
  const year = String(b.year == null ? '' : b.year).trim().slice(0, 4);
  const area = String(b.area == null ? '' : b.area).trim();
  const goal = String(b.goal == null ? '' : b.goal).trim();
  const i = b.i;
  if (!board || !/^\d{4}$/.test(year) || !area || !goal) return { ok: false, error: 'bad_request' };
  if (typeof i !== 'number' || i < 0 || i > 1000 || i !== Math.floor(i)) return { ok: false, error: 'bad_request' };
  if (typeof b.done !== 'boolean') return { ok: false, error: 'bad_request' };
  if (GOALS_WORDS.indexOf(board) < 0) return { ok: false, error: 'not_allowed' };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(GOALS_TAB);
    if (!sh) return { ok: false, error: 'not_found' };
    const last = Math.min(sh.getLastRow(), GOALS_MAX_ROWS + 1);
    if (last < 2) return { ok: false, error: 'not_found' };
    const rows = sh.getRange(2, 1, last - 1, 9).getValues();
    let n = -1;
    for (let r = 0; r < rows.length; r++) {
      const rb = String(rows[r][0] == null ? '' : rows[r][0]).trim();
      const ry = String(rows[r][1] == null ? '' : rows[r][1]).trim().slice(0, 4);
      const ra = String(rows[r][2] == null ? '' : rows[r][2]).trim();
      const rg = String(rows[r][3] == null ? '' : rows[r][3]).trim();
      const shown = String(rows[r][8] == null ? '' : rows[r][8]).trim();
      if (!rb || !/^\d{4}$/.test(ry) || !ra || !rg) continue;   // the same rows goalsState_ skips
      if (rb !== board || ry !== year || (shown || ra).slice(0, 40) !== area) continue;
      n++;
      if (n !== i) continue;
      if (rg.slice(0, 160) !== goal) return { ok: false, error: 'moved' };
      sh.getRange(r + 2, 5).setValue(b.done ? GOALS_DONE : GOALS_UNDONE);
      return goalsState_(true);
    }
    return { ok: false, error: 'not_found' };
  } finally {
    lock.releaseLock();
  }
}

/* ---------- adding, rewording and removing a goal, from the goals page ----------
 * { action: 'goalEdit', op: 'add',    board, year, area, text }
 * { action: 'goalEdit', op: 'edit',   board, year, area, i, goal, text }
 * { action: 'goalEdit', op: 'delete', board, year, area, i, goal }
 * Same gate as a tick: only a board on GOALS_WORDS, because those are the only boards the page shows.
 * edit and delete name the goal's place in its area AND its wording, and both must still match the row,
 * so a list that has moved since the page loaded is left alone rather than written over.
 * A goal added to an area that exists copies that area's own Area and "Shown as" cells from a row already
 * there -- never the label the page sent -- so a renamed area cannot be split in two, and an area whose real
 * name is kept off the page stays off it.
 */
function editGoal_(b) {
  const board = String(b.board == null ? '' : b.board).trim();
  const year = String(b.year == null ? '' : b.year).trim().slice(0, 4);
  const area = String(b.area == null ? '' : b.area).trim().slice(0, 40);
  const op = String(b.op == null ? '' : b.op);
  const text = String(b.text == null ? '' : b.text).replace(/\s+/g, ' ').trim().slice(0, 160);
  if (!board || !/^\d{4}$/.test(year) || !area) return { ok: false, error: 'bad_request' };
  if (op !== 'add' && op !== 'edit' && op !== 'delete') return { ok: false, error: 'bad_request' };
  if ((op === 'add' || op === 'edit') && !text) return { ok: false, error: 'bad_request' };
  if (GOALS_WORDS.indexOf(board) < 0) return { ok: false, error: 'not_allowed' };
  let i = -1, goal = '';
  if (op !== 'add') {
    i = b.i; goal = String(b.goal == null ? '' : b.goal).trim();
    if (typeof i !== 'number' || i < 0 || i > 1000 || i !== Math.floor(i) || !goal) return { ok: false, error: 'bad_request' };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(GOALS_TAB);
    if (!sh) return { ok: false, error: 'not_found' };
    const last = Math.min(sh.getLastRow(), GOALS_MAX_ROWS + 1);
    const rows = last < 2 ? [] : sh.getRange(2, 1, last - 1, 9).getValues();
    let n = -1, sib = null;
    for (let r = 0; r < rows.length; r++) {
      const rb = String(rows[r][0] == null ? '' : rows[r][0]).trim();
      const ry = String(rows[r][1] == null ? '' : rows[r][1]).trim().slice(0, 4);
      const ra = String(rows[r][2] == null ? '' : rows[r][2]).trim();
      const rg = String(rows[r][3] == null ? '' : rows[r][3]).trim();
      const shown = String(rows[r][8] == null ? '' : rows[r][8]).trim();
      if (!rb || !/^\d{4}$/.test(ry) || !ra || !rg) continue;   // the same rows goalsState_ skips
      if (rb !== board || ry !== year || (shown || ra).slice(0, 40) !== area) continue;
      if (!sib) sib = { area: ra, shown: shown, owner: rows[r][6] };
      n++;
      if (op === 'add' || n !== i) continue;
      if (rg.slice(0, 160) !== goal) return { ok: false, error: 'moved' };
      if (op === 'edit') sh.getRange(r + 2, 4).setValue(text);
      else sh.deleteRow(r + 2);
      return goalsState_(true);
    }
    if (op !== 'add') return { ok: false, error: 'not_found' };
    if (sh.getLastRow() > GOALS_MAX_ROWS) return { ok: false, error: 'full' };
    sh.appendRow([board, year, sib ? sib.area : area, text, GOALS_UNDONE, '', sib ? sib.owner : '', '', sib ? sib.shown : '']);
    return goalsState_(true);
  } finally {
    lock.releaseLock();
  }
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad_json' }); }
  if (!b || typeof b !== 'object') return out_({ ok: false, error: 'bad_json' });
  if (b.action === 'stock') return out_(saveStock_(b));
  if (b.action === 'task' || b.action === 'link') return out_(saveHq_(b));
  if (b.action === 'plan') return out_(savePlan_(b));
  if (b.action === 'goal') return out_(saveGoal_(b));
  if (b.action === 'goalEdit') return out_(editGoal_(b));
  // Only accept writes shaped like the ones the site sends
  if (b.action === 'log') {
    if (PEOPLE.indexOf(b.person) < 0 || SLOTS.indexOf(b.slot) < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.date)) ||
        (b.status && STATUSES.indexOf(b.status) < 0)) return out_({ ok: false, error: 'bad_request' });
  } else if (b.action === 'tick') {
    if (!/^[a-z]{1,20}:\d{4}-\d{2}-\d{2}$/.test(String(b.list)) || !/^[^\x00-\x1f|]{1,60}$/.test(String(b.item))) return out_({ ok: false, error: 'bad_request' });
  } else {
    return out_({ ok: false, error: 'bad_action' });
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (b.action === 'log') {
      const id = [b.person, b.date, b.slot].join('|');
      upsert_('Log', LOG_H, id, b.status ? {
        id: id, date: b.date, person: b.person, slot: b.slot, status: b.status,
        kcal: num_(b.kcal), protein: num_(b.protein), fat: num_(b.fat), carbs: num_(b.carbs), note: text_(b.note)
      } : null);
    } else {
      const id = b.list + '|' + b.item;
      upsert_('Ticks', TICK_H, id, b.done ? { id: id, list: String(b.list), item: String(b.item), done: true } : null);
    }
    return out_(state_());
  } finally {
    lock.releaseLock();
  }
}

function stockState_(week) {
  const items = rows_('Stock', STOCK_H).filter(function (row) { return String(row.week) === week; })
    .map(function (row) { return [row.key, Number(row.quantity)]; });
  return { ok: true, week: week, stock: items };
}

function validStockKey_(key) {
  if (typeof key !== 'string' || key.length > 240 || /[\x00-\x1f]/.test(key)) return false;
  try {
    const parts = JSON.parse(key);
    return Array.isArray(parts) && parts.length === 2 &&
      parts.every(function (part) { return typeof part === 'string' && part.trim().length > 0; });
  } catch (err) { return false; }
}

function saveStock_(b) {
  if (typeof b.week !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.week) ||
      !Array.isArray(b.changes) || b.changes.length < 1 || b.changes.length > 250 ||
      !b.changes.every(function (row) {
        return Array.isArray(row) && row.length === 2 && validStockKey_(row[0]) &&
          typeof row[1] === 'number' && isFinite(row[1]) && row[1] >= 0 && row[1] <= 100000;
      })) return { ok: false, error: 'bad_request' };

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = sheet_('Stock', STOCK_H);
    if (sheet.getLastRow() === 1) sheet.getRange('D:D').setNumberFormat('0.###');
    const values = sheet.getDataRange().getValues().slice(1);
    const indexes = new Map(values.map(function (row, i) { return [String(row[0]), i]; }));
    const now = new Date();
    b.changes.forEach(function (change) {
      const id = b.week + '|' + change[0];
      const row = [id, b.week, change[0], change[1], now];
      if (indexes.has(id)) values[indexes.get(id)] = row;
      else { indexes.set(id, values.length); values.push(row); }
    });
    const needed = values.length + 1 - sheet.getMaxRows();
    if (needed > 0) sheet.insertRowsAfter(sheet.getMaxRows(), needed);
    sheet.getRange(2, 1, values.length, STOCK_H.length).setValues(values);
    SpreadsheetApp.flush();
    return stockState_(b.week);
  } finally { lock.releaseLock(); }
}

/* ---- Family HQ: shared task lists and quick links ---- */

// Everything the HQ page needs in one reply. Ticks are included so it can show how much prep is done
function hqState_() {
  return { ok: true, hq: true, tasks: rows_('Tasks', TASK_H), links: rows_('Links', LINK_H), ticks: rows_('Ticks', TICK_H) };
}

// One line of plain text, trimmed to a length
function hqText_(v, max) {
  return text_(v).replace(/[\x00-\x1f]/g, ' ').trim().slice(0, max);
}

// Tasks and links are kept as text (see TEXT_COLS). The column format set here covers rows typed into the Sheet by hand;
// rows the script writes get the text format cell by cell in upsert_, because appendRow ignores the column's format
function hqSheet_(name, headers) {
  const sh = sheet_(name, headers);
  if (sh.getLastRow() === 1) sh.getRange(name === 'Tasks' ? 'A:E' : 'A:C').setNumberFormat('@');
  return sh;
}

/**
 * { action: 'task', op: 'save', id, list, title, owner: Mom|Dad|Either, due: 'YYYY-MM-DD' or '', done: true|false }
 * { action: 'link', op: 'save', id, label, url: 'https://…' }
 * { action: 'task' | 'link', op: 'delete', id }
 * The page makes up the id (lowercase letters and digits). Every reply is the full HQ state.
 */
function saveHq_(b) {
  if (typeof b.id !== 'string' || !/^[a-z0-9]{6,24}$/.test(b.id) || (b.op !== 'save' && b.op !== 'delete')) return { ok: false, error: 'bad_request' };
  const isTask = b.action === 'task';
  const name = isTask ? 'Tasks' : 'Links', headers = isTask ? TASK_H : LINK_H;
  let row = null;
  if (b.op === 'save' && isTask) {
    const title = hqText_(b.title, 200), list = hqText_(b.list, 40);
    const due = b.due === undefined || b.due === null ? '' : String(b.due);
    if (!title || !list || OWNERS.indexOf(b.owner) < 0 || !/^(\d{4}-\d{2}-\d{2})?$/.test(due) || typeof b.done !== 'boolean') return { ok: false, error: 'bad_request' };
    row = { id: b.id, list: list, due: due, owner: b.owner, title: title, done: b.done };
  } else if (b.op === 'save') {
    const label = hqText_(b.label, 40), url = String(b.url === undefined || b.url === null ? '' : b.url).trim();
    // https only, so a link can never run a script or open a file
    if (!label || url.length > 300 || !/^https:\/\/[^\s"'<>\\]+$/.test(url)) return { ok: false, error: 'bad_request' };
    row = { id: b.id, label: label, url: url };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = hqSheet_(name, headers);
    if (row) {
      // the row as it is now, if the task or link already exists, so its dates carry over untouched
      const head = head_(sh, headers);
      const old = sh.getDataRange().getValues().filter(function (r, i) { return i > 0 && String(r[0]) === b.id; })[0];
      const was = function (k) { return old && head.indexOf(k) >= 0 ? old[head.indexOf(k)] : ''; };
      if (!old && sh.getLastRow() > HQ_MAX_ROWS) return { ok: false, error: 'full' };
      if (isTask) {
        const now = new Date();
        const wasDone = was('done') === true || String(was('done')).toUpperCase() === 'TRUE';
        row.created = was('created') !== '' ? was('created') : now;
        row.done_at = row.done ? (wasDone && was('done_at') !== '' ? was('done_at') : now) : '';
      }
    }
    upsert_(name, headers, b.id, row);
    return hqState_();
  } finally {
    lock.releaseLock();
  }
}

/* ---------- shared planner lists (the Thermo To Do and Family To Do pages) ----------
 * One tab per planner, one row per entry: the page's own id for the entry, and the entry itself as JSON text.
 * The page decides what is inside an entry; this script only keeps the rows and their order.
 *
 * GET  ?plan=thermo (or family, elves)               -> { ok, plan, items: [{ id, json }] }, in the order of the rows
 * POST { action: 'plan', plan: 'thermo', ops: [ { op: 'save', id, json }, { op: 'delete', id } ] }
 *                                                    -> the same reply, as the list stands after the changes
 * A save for an id that is already there replaces that row where it is; a new id is added at the end.
 */
function planState_(name) {
  const tab = PLAN_TABS[name];
  if (!tab) return { ok: false, error: 'bad_request' };
  const sh = sheet_(tab, PLAN_H);
  const last = sh.getLastRow();
  const rows = last > 1 ? sh.getRange(2, 1, last - 1, 2).getValues() : [];
  return { ok: true, plan: name, items: rows.filter(function (r) { return r[0] !== ''; }).map(function (r) { return { id: String(r[0]), json: String(r[1]) }; }) };
}

function savePlan_(b) {
  const tab = PLAN_TABS[b.plan];
  if (!tab || !Array.isArray(b.ops) || b.ops.length > 500) return { ok: false, error: 'bad_request' };
  for (let i = 0; i < b.ops.length; i++) {
    const o = b.ops[i];
    // ids start with a letter, so Sheets can never read one as a number or a date
    if (!o || typeof o.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(o.id) || (o.op !== 'save' && o.op !== 'delete')) return { ok: false, error: 'bad_request' };
    if (o.op === 'save') {
      if (typeof o.json !== 'string' || o.json.length > 40000 || o.json.charAt(0) !== '{') return { ok: false, error: 'bad_request' };
      try { JSON.parse(o.json); } catch (err) { return { ok: false, error: 'bad_request' }; }
    }
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_(tab, PLAN_H);
    const last = sh.getLastRow();
    const rows = (last > 1 ? sh.getRange(2, 1, last - 1, 3).getValues() : []).filter(function (r) { return r[0] !== ''; })
      .map(function (r) { return [String(r[0]), String(r[1]), String(r[2])]; });
    const now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss");
    b.ops.forEach(function (o) {
      let at = -1;
      for (let i = 0; i < rows.length; i++) if (rows[i][0] === o.id) { at = i; break; }
      if (o.op === 'delete') { if (at >= 0) rows.splice(at, 1); }
      else if (at < 0) rows.push([o.id, o.json, now]);
      else if (rows[at][1] !== o.json) rows[at] = [o.id, o.json, now];
    });
    if (rows.length > PLAN_MAX_ROWS) return { ok: false, error: 'full' };
    // the new rows are written over the old ones in one go, and only what is left below them is cleared, so the list is never empty in between
    if (rows.length) {
      if (rows.length + 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 1 - sh.getMaxRows());
      sh.getRange(2, 1, rows.length, 3).setNumberFormat('@').setValues(rows);
    }
    if (last - 1 > rows.length) sh.getRange(rows.length + 2, 1, last - 1 - rows.length, 3).clearContent();
    return planState_(b.plan);
  } finally {
    lock.releaseLock();
  }
}

function state_() {
  return { ok: true, log: rows_('Log', LOG_H), ticks: rows_('Ticks', TICK_H) };
}

// Blank stays blank, so "calories not entered" is different from zero
function num_(v) {
  if (v === '' || v === null || v === undefined) return '';
  const n = Number(v);
  return isFinite(n) && n >= 0 && n < 100000 ? n : '';
}

// Short free text. Leading = + @ are dropped so a note can never run as a formula
function text_(v) {
  return String(v === null || v === undefined ? '' : v).replace(/^[=+@\s]+/, '').slice(0, 300);
}

function sheet_(name, headers) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.getRange('A:D').setNumberFormat('@'); // keep ids and dates as plain text
    plainNote_(sh, headers);
    sh.setFrozenRows(1);
  }
  return sh;
}

// The sheet's own header row. Columns added to the script later are appended at the end
function head_(sh, headers) {
  const head = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0]
    .map(String).filter(function (h) { return h !== ''; });
  let added = false;
  headers.forEach(function (h) {
    if (head.indexOf(h) < 0) {
      head.push(h);
      sh.getRange(1, head.length).setValue(h).setFontWeight('bold');
      added = true;
    }
  });
  if (added) plainNote_(sh, head);
  return head;
}

function plainNote_(sh, head) {
  const at = head.indexOf('note');
  if (at >= 0) sh.getRange(1, at + 1, sh.getMaxRows(), 1).setNumberFormat('@');
}

function rows_(name, headers) {
  const sh = sheet_(name, headers);
  const v = sh.getDataRange().getValues();
  const h = v.shift() || [];
  const tz = Session.getScriptTimeZone();
  return v.filter(function (r) { return r[0] !== ''; }).map(function (r) {
    const o = {};
    h.forEach(function (k, i) {
      o[k] = r[i] instanceof Date ? Utilities.formatDate(r[i], tz, "yyyy-MM-dd'T'HH:mm:ss") : r[i];
    });
    if (name === 'Log' && /T/.test(String(o.date))) o.date = String(o.date).slice(0, 10);
    if (name === 'Tasks' && /T/.test(String(o.due))) o.due = String(o.due).slice(0, 10);   // a due date typed into the Sheet by hand
    return o;
  });
}

function upsert_(name, headers, id, obj) {
  const sh = sheet_(name, headers);
  const head = head_(sh, headers);
  const ids = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).getValues().map(function (r) { return String(r[0]); });
  const at = ids.indexOf(id); // 0-based; row = at + 1
  if (!obj) {
    if (at > 0) sh.deleteRow(at + 1);
    return;
  }
  obj.updated = new Date();
  const row = head.map(function (k) { return obj[k] === undefined ? '' : obj[k]; });
  const keep = TEXT_COLS[name];
  if (keep) {
    // mark the text cells as plain text first, then write; appendRow would read "12/25" or "2026-12-07" as a date
    const rowNo = at > 0 ? at + 1 : sh.getLastRow() + 1;
    if (rowNo > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 1);
    head.forEach(function (k, i) { if (keep.indexOf(k) >= 0) sh.getRange(rowNo, i + 1).setNumberFormat('@'); });
    sh.getRange(rowNo, 1, 1, row.length).setValues([row]);
  } else if (at > 0) sh.getRange(at + 1, 1, 1, row.length).setValues([row]);
  else sh.appendRow(row);
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
