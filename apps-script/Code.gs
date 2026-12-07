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
 *   Tasks — the Family HQ's shared task lists (one row per task)
 *   Links — the Family HQ's quick links
 *
 * The Family HQ home page (repository family-hq) uses this same web app.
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
  return out_(state_());
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad_json' }); }
  if (!b || typeof b !== 'object') return out_({ ok: false, error: 'bad_json' });
  if (b.action === 'stock') return out_(saveStock_(b));
  if (b.action === 'task' || b.action === 'link') return out_(saveHq_(b));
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
