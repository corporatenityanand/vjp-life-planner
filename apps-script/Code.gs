/**
 * VJP Life Planner – Google Sheet backend.
 * Paste this into the Sheet: Extensions > Apps Script, replace everything in Code.gs, save,
 * then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 *
 * Data lives in the "Store" tab: one row per record (key, updated at, JSON split across columns).
 */
const TOKEN = 'CHANGE-ME';   // set your own secret; the planner asks for the same value once per device
const SHEET = 'Store';
const CHUNK = 40000;         // Sheets cells hold up to 50,000 characters

function doGet(e) {
  if (!ok_(e.parameter.token)) return out_({ ok: false, error: 'Wrong token' });
  return out_({ ok: true, docs: readAll_() });
}

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'Bad request' }); }
  if (!ok_(body.token)) return out_({ ok: false, error: 'Wrong token' });
  if (body.upload) return out_({ ok: true, file: upload_(body.upload) });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (body.health) return out_(health_(body));
    const sh = sheet_();
    const keys = keys_(sh);
    const saved = [];
    const now = new Date();
    Object.keys(body.docs || {}).forEach(k => {
      if (k === HEALTH) return; // only the iPhone Shortcuts write health data
      write_(sh, keys, k, body.docs[k], now);
      saved.push(k);
    });
    SpreadsheetApp.flush();
    return out_({ ok: true, saved: saved, at: now.toISOString() });
  } finally {
    lock.releaseLock();
  }
}

function keys_(sh) { return sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0])) : []; }
function write_(sh, keys, k, doc, now) {
  const json = JSON.stringify(doc);
  const parts = [];
  for (let i = 0; i < json.length; i += CHUNK) parts.push(json.slice(i, i + CHUNK));
  let row = keys.indexOf(k) + 2;
  if (row < 2) { row = sh.getLastRow() + 1; keys.push(k); }
  const width = Math.max(sh.getLastColumn(), parts.length + 2);
  const values = [k, now].concat(parts);
  while (values.length < width) values.push('');
  sh.getRange(row, 1, 1, width).setNumberFormat('@').setValues([values]);
  sh.getRange(row, 2).setNumberFormat('yyyy-mm-dd hh:mm:ss').setValue(now);
}

/**
 * iPhone Shortcuts post here (see HEALTH-SETUP.md). Body is flat so it's easy to build in Shortcuts:
 *   { token, health: "sleep", samples: "start|end|value\n..." }   sleep samples from Apple Health (ISO 8601 dates)
 *   { token, health: "open" | "close", app: "Instagram" }          an app was opened / closed
 *   { token, health: "focus-on" | "focus-off", app: "Fitness" }    the workout Focus turned on / off
 * Everything is kept in one Store row, "hlog", which the planner reads but never writes.
 */
const HEALTH = 'hlog';
function health_(b) {
  const sh = sheet_(), keys = keys_(sh), now = new Date();
  const row = keys.indexOf(HEALTH) + 2;
  let h = {};
  if (row >= 2) { try { h = JSON.parse(sh.getRange(row, 3, 1, Math.max(1, sh.getLastColumn() - 2)).getDisplayValues()[0].join('')).v || {}; } catch (err) { h = {}; } }
  h.sleep = h.sleep || []; h.ev = h.ev || [];
  const kind = String(b.health);
  let added = 0;
  if (kind === 'sleep') {
    const seen = {}; h.sleep.forEach(s => { seen[s.join('|')] = 1; });
    String(b.samples || '').split(/\r?\n/).forEach(line => {
      const p = line.split('|').map(x => x.trim());
      if (p.length < 3) return;
      const a = date_(p[0]), z = date_(p[1]);
      if (!a || !z) return;
      const s = [a.toISOString(), z.toISOString(), p.slice(2).join(' ')];
      if (seen[s.join('|')]) return; seen[s.join('|')] = 1; h.sleep.push(s); added++;
    });
    const cut = new Date(now.getTime() - 180 * 864e5).toISOString();
    h.sleep = h.sleep.filter(s => s[1] >= cut).sort((a, c) => a[0] < c[0] ? -1 : 1);
    h.sleepAt = now.toISOString();
  } else if (/^(open|close|focus-on|focus-off)$/.test(kind)) {
    const at = (b.at && date_(b.at)) || now;
    h.ev.push([at.toISOString(), kind, String(b.app || '').slice(0, 60)]); added = 1;
    const cut = new Date(now.getTime() - 90 * 864e5).toISOString();
    h.ev = h.ev.filter(e => e[0] >= cut).slice(-6000);
    h.evAt = now.toISOString();
  } else return { ok: false, error: 'Unknown health kind: ' + kind };
  write_(sh, keys, HEALTH, { v: h }, now);
  SpreadsheetApp.flush();
  return { ok: true, kind: kind, added: added };
}

/** Saves an attached document to Google Drive: My Drive > VJP Life Planner > <folder>. */
function upload_(u) {
  let dir = folder_(DriveApp.getRootFolder(), 'VJP Life Planner');
  String(u.folder || 'Files').split('/').forEach(function (p) { if (p) dir = folder_(dir, p.slice(0, 80)); });
  const blob = Utilities.newBlob(Utilities.base64Decode(u.data), u.mime || 'application/octet-stream', u.name || 'file');
  const f = dir.createFile(blob);
  return { id: f.getId(), url: f.getUrl(), name: f.getName(), size: f.getSize() };
}
function folder_(parent, name) { const it = parent.getFoldersByName(name); return it.hasNext() ? it.next() : parent.createFolder(name); }

function readAll_() {
  const sh = sheet_();
  const docs = {};
  if (sh.getLastRow() < 2) return docs;
  sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getDisplayValues().forEach(r => {
    if (!r[0]) return;
    const json = r.slice(2).join('');
    if (json) { try { docs[r[0]] = JSON.parse(json); } catch (err) { /* skip a damaged row */ } }
  });
  return docs;
}

function sheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SHEET);
  if (!sh) { const first = ss.getSheets()[0]; if (String(first.getRange(1, 1).getValue()) === 'key') { first.setName(SHEET); sh = first; } }
  if (!sh) { sh = ss.insertSheet(SHEET); sh.getRange(1, 1, 1, 3).setValues([['key', 'updated', 'json']]); }
  return sh;
}
/** Shortcuts dates: ISO 8601 ("2026-11-28T07:02:11+05:30" or "+0530"), or the default "28 Nov 2026 at 7:02 AM" style. */
function date_(x) {
  let t = String(x || '').trim().replace(/([+-]\d\d)(\d\d)$/, '$1:$2').replace(/\s+at\s+/i, ' ').replace(/\u202f/g, ' ');
  let d = new Date(t);
  return isNaN(d.getTime()) ? null : d;
}
function ok_(t) { return TOKEN !== 'CHANGE-ME' && t === TOKEN; }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
