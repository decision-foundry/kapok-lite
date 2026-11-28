/* KAPOK Lite — interface core: state, storage, undo, shell, events. Every number comes from engine.js. */
const E = window.KLEngine, D = window.KLDemo, STARTER = window.KL_STARTER;
const META_KEY = 'kapok_lite_meta_v1', WB_KEY = 'kapok_lite_workbook_v1';
const TABS = [['overview', 'Overview'], ['transactions', 'Transactions'], ['bills', 'Bills'], ['budget', 'Budget'], ['year', 'Year'], ['goals', 'Goals']];

/* ---------------- formatting ---------------- */
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const money = (c) => (c == null ? '—' : (c < 0 ? '−' : '') + usd.format(Math.abs(c) / 100));
const money0 = (c) => (c == null ? '—' : (c < 0 ? '−' : '') + usd0.format(Math.abs(c) / 100));
const signed = (c) => (c > 0 ? '+' : c < 0 ? '−' : '') + usd.format(Math.abs(c) / 100);
const plain = (c) => (c == null ? '' : (Math.abs(c) / 100).toFixed(2));
const grouped = (c) => (c == null ? '' : (Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const amtCell = (c) => (c < 0 ? '−' : '+') + (Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dObj = (iso) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)));
const fmtDate = (iso) => (iso ? dObj(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '—');
const fmtDateY = (iso) => (iso ? dObj(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '—');
const fmtDay = (iso) => dObj(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const fmtMonth = (key) => dObj(key + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const fmtMon = (key) => dObj(key + '-01').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const isoText = (t) => String(t).replace(/\d{4}-\d{2}-\d{2}/g, (m) => fmtDateY(m));
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
const agoDays = (n) => (n === 0 ? 'today' : n === 1 ? 'yesterday' : n + ' days ago');
const pct = (a, b) => (b > 0 ? Math.round((a * 100) / b) : null);
const KIND = E.KIND_LABEL, SHORT = E.KIND_SHORT;
const pill = (k, label) => '<span class="pill"><i class="p-' + k + '" aria-hidden="true"></i>' + esc(label || SHORT[k] || k) + '</span>';
const today = () => E.localToday();

/* ---------------- state ---------------- */
let meta = { active: null, welcomed: false };
const books = { sample: null, personal: null };
let wb = null;
let storageOk = true;
const undoStack = { sample: [], personal: [] };
const ui = {
  tab: 'overview', month: E.monthKey(E.localToday()), dialog: null, toasts: [],
  txn: { q: '', cat: '', prio: '', acct: '', show: 'all', scope: 'month', sort: { k: 'date', dir: -1 }, limit: 150, newDir: 'out' },
  goalId: null, billOpen: {}, open: {}, focusKey: null, narrow: false,
};

function readJSON(key) { try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
function loadAll() {
  meta = Object.assign({ active: null, welcomed: false }, readJSON(META_KEY) || {});
  const raw = readJSON(WB_KEY);
  if (raw && raw.app === 'kapok-lite') books.personal = E.normalizeWorkbook(raw, 'personal');
  try { localStorage.setItem('kapok_lite_probe', '1'); localStorage.removeItem('kapok_lite_probe'); } catch (e) { storageOk = false; }
}
function saveMeta() { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) { /* reported by the workbook save */ } }
let saveTimer = null;
function save() { if (!wb || wb.kind !== 'personal') return; clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 150); }
function saveNow() {
  clearTimeout(saveTimer);
  if (!books.personal) return true;
  try {
    localStorage.setItem(WB_KEY, JSON.stringify(books.personal));
    if (!storageOk) { storageOk = true; render(); }
    return true;
  } catch (e) {
    const full = /quota|exceed/i.test((e && e.name) + ' ' + (e && e.message));
    if (storageOk) toast(full ? 'This browser’s storage is full, so recent changes were not saved. Save a backup file now.' : 'This browser is blocking storage (private browsing?), so changes will be lost when the page closes. Save a backup file.', { sticky: true, actions: [{ label: 'Back up', act: 'backup', primary: true }] });
    storageOk = false;
    return false;
  }
}
function getSample() { if (!books.sample) books.sample = D.generate(E, today(), STARTER); return books.sample; }
function activate(which) {
  if (which === 'personal' && !books.personal) { books.personal = E.blankWorkbook('personal'); saveNow(); }
  meta.active = which; saveMeta();
  wb = which === 'personal' ? books.personal : getSample();
  ui.goalId = null; ui.billOpen = {};
  Object.assign(ui.txn, { q: '', cat: '', prio: '', acct: '', show: 'all', scope: 'month', limit: 150, draft: null });
}

/* ---------------- undo ---------------- */
function pushUndo(label) {
  const st = undoStack[wb.kind === 'personal' ? 'personal' : 'sample'];
  st.push({ label, snap: JSON.stringify(wb) });
  if (st.length > 30) st.shift();
}
function canUndo() { return wb && undoStack[wb.kind === 'personal' ? 'personal' : 'sample'].length > 0; }
function undo() {
  const kind = wb.kind === 'personal' ? 'personal' : 'sample';
  const st = undoStack[kind];
  const last = st.pop();
  if (!last) return;
  wb = JSON.parse(last.snap);
  books[kind] = wb;
  save();
  toast('Undone: ' + last.label + '.');
  render();
}
/** Every change goes through here: snapshot for undo, change, re-pair transfers if asked, save, redraw. */
function mutate(label, fn, opts) {
  pushUndo(label);
  const res = fn(wb);
  if (opts && opts.recheck) E.recheckTransfers(wb, STARTER);
  wb.updatedAt = new Date().toISOString();
  save();
  if (!opts || opts.render !== false) render();
  return res;
}

/* ---------------- toasts ---------------- */
let toastSeq = 0;
function toast(msg, opts) {
  const o = opts || {};
  const t = { id: ++toastSeq, msg, actions: o.actions || [], sticky: !!o.sticky || !!(o.actions && o.actions.length), data: o.data || null };
  ui.toasts = ui.toasts.filter((x) => x.sticky && !(o.replace && x.kind === o.replace)).slice(-1).concat([Object.assign(t, { kind: o.kind || null })]);
  renderToasts();
  if (!t.sticky) setTimeout(() => { ui.toasts = ui.toasts.filter((x) => x.id !== t.id); renderToasts(); }, 5200);
  return t.id;
}
function dismissToast(id) { ui.toasts = ui.toasts.filter((x) => x.id !== +id); renderToasts(); }
function renderToasts() {
  const root = document.getElementById('toasts');
  if (!root) return;
  root.innerHTML = ui.toasts.map((t) => '<div class="toast" role="status"><span class="msg">' + esc(t.msg) + '</span>' +
    t.actions.map((a, i) => '<button data-act="toast-action" data-id="' + t.id + '" data-i="' + i + '"' + (a.primary ? ' class="primary"' : '') + '>' + esc(a.label) + '</button>').join('') +
    (t.sticky ? '<button class="tx" data-act="toast-close" data-id="' + t.id + '" aria-label="Dismiss">×</button>' : '') + '</div>').join('');
}

/* ---------------- shared pieces ---------------- */
function cats() { return E.catMap(wb); }
function catName(id) { const c = id && cats().get(id); return c ? c.name : ''; }
function acctName(id) { const a = (wb.accounts || []).find((x) => x.id === id); return a ? a.name : '—'; }
function spendingCats() { return wb.categories.filter((c) => E.SPENDING.includes(c.kind)); }
function catOptions(selected, opts) {
  const o = opts || {};
  const groups = E.KINDS.map((k) => {
    const list = wb.categories.filter((c) => c.kind === k);
    if (!list.length) return '';
    return '<optgroup label="' + esc(KIND[k]) + '">' + list.map((c) => '<option value="' + esc(c.id) + '"' + (c.id === selected ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</optgroup>';
  }).join('');
  return '<option value=""' + (!selected ? ' selected' : '') + '>' + esc(o.blank || 'Not sorted') + '</option>' + groups;
}
function acctOptions(selected) { return wb.accounts.map((a) => '<option value="' + esc(a.id) + '"' + (a.id === selected ? ' selected' : '') + '>' + esc(a.name) + '</option>').join(''); }
function kindOptions(selected, list) { return (list || E.KINDS).map((k) => '<option value="' + k + '"' + (k === selected ? ' selected' : '') + '>' + esc(KIND[k]) + '</option>').join(''); }
function monthOptions() {
  const cov = E.coverage(wb, today());
  const tk = E.monthKey(today());
  let first = cov.start ? E.monthKey(cov.start) : E.shiftMonth(tk, -2);
  if (first > E.shiftMonth(tk, -2)) first = E.shiftMonth(tk, -2);
  if (ui.month < first) first = ui.month;
  let last = E.shiftMonth(tk, 6);
  if (ui.month > last) last = ui.month;
  const out = [];
  for (let k = last; k >= first; k = E.shiftMonth(k, -1)) out.push(k);
  return out;
}
const sline = (cls, html) => '<div class="sline ' + cls + '"><span>' + html + '</span></div>';
const dotk = (k) => '<i class="dotk c-' + k + '" aria-hidden="true"></i>';
function download(name, text, type) {
  const blob = new Blob([text], { type: type || 'application/octet-stream' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function readMoneyInput(v) {
  const s = String(v || '').trim();
  if (!s) return null;
  const c = E.toCents(s);
  return Number.isFinite(c) ? c : NaN;
}
/** The month's place in time, said plainly. */
function monthStatusText(mi, cov) {
  const t = today();
  if (mi.status === 'future') return fmtMonth(mi.key) + ' hasn’t started. Only your plan and expected bills show.';
  if (mi.status === 'none') return 'No transactions recorded for ' + fmtMonth(mi.key) + '.';
  const bits = [];
  if (mi.inProgress) bits.push(fmtMonth(mi.key) + ' is in progress (day ' + (+t.slice(8, 10)) + ' of ' + (+E.monthEnd(mi.key).slice(8, 10)) + ')');
  if (cov.through && (mi.inProgress || cov.through < mi.end)) bits.push('recorded through ' + fmtDate(cov.through) + ' (' + agoDays(cov.daysSince) + ')');
  if (mi.status === 'partial' && !mi.inProgress) bits.push('only part of this month is in your data');
  return bits.length ? bits.join(', ') + '.' : fmtMonth(mi.key) + ' is complete in your data.';
}
function accountBehindLines(cov) {
  return cov.behind.map((b) => sline('warn', esc(acctName(b.accountId)) + ' only reaches ' + fmtDate(b.through) + ', so newer transactions may be missing. <button class="linkbtn" data-act="open-import" data-acct="' + esc(b.accountId) + '">Import a newer file</button>'));
}

/* ---------------- shell ---------------- */
const ICON = {
  gear: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  undo: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  left: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
  right: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
  down: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  cal: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
  alert: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.01"/></svg>',
  check: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
};
function renderTop() {
  const sample = wb.kind !== 'personal';
  const needsBackup = !sample && wb.transactions.length > 0 && (!wb.settings.lastBackupAt || Date.now() - Date.parse(wb.settings.lastBackupAt) > 14 * 86400000);
  document.getElementById('top').innerHTML = '<div class="top-in">' +
    '<span class="brand" aria-label="KAPOK Lite">kapok <span>lite.</span></span>' +
    '<button class="wb-ind" data-act="menu" aria-label="' + (sample ? 'Sample household: fictional, changes are not saved. Open workbook menu' : 'My workbook, saved on this device. Open workbook menu') + '">' +
    (sample ? '<span class="dot" aria-hidden="true"></span><span>Sample<span class="lbl"> household · not saved</span></span>' : '<span>My workbook</span>') + '</button>' +
    '<span class="spacer"></span>' +
    '<button class="iconbtn" data-act="undo"' + (canUndo() ? ' title="Undo (Ctrl+Z)" aria-label="Undo"' : ' disabled aria-label="Nothing to undo"') + '>' + ICON.undo + '</button>' +
    '<button class="iconbtn wbbtn" data-act="menu" aria-haspopup="dialog" aria-label="Workbook and settings' + (needsBackup ? ' (backup recommended)' : '') + '" title="Workbook and settings">' + ICON.gear +
    (needsBackup || !storageOk ? '<span class="dot" aria-hidden="true"></span>' : '') + '</button></div>';
}
/** Sheet heading: a small sheet label, the period as the title (pick it, or step with the arrows), and tools. */
function pageHead(o) {
  let title = '<h1>' + esc(o.title) + '</h1>', nav = '';
  if (o.period === 'month') {
    const months = monthOptions();
    const i = months.indexOf(ui.month);
    title = '<div class="title-pick"><h1>' + esc(fmtMonth(ui.month)) + '</h1><span class="chev">' + ICON.down + '</span>' +
      '<select data-edit="month" aria-label="Choose month">' + months.map((k) => '<option value="' + k + '"' + (k === ui.month ? ' selected' : '') + '>' + fmtMonth(k) + '</option>').join('') + '</select></div>';
    nav = '<span class="period" role="group" aria-label="Month"><button data-act="month-step" data-step="1" aria-label="Previous month"' + (i >= months.length - 1 ? ' disabled' : '') + '>' + ICON.left + '</button>' +
      '<button data-act="month-step" data-step="-1" aria-label="Next month"' + (i <= 0 ? ' disabled' : '') + '>' + ICON.right + '</button></span>';
  } else if (o.period === 'year') {
    nav = '<span class="period" role="group" aria-label="Year"><button data-act="year-step" data-step="-1" aria-label="Previous year">' + ICON.left + '</button><button data-act="year-step" data-step="1" aria-label="Next year">' + ICON.right + '</button></span>';
  }
  return '<div class="phead"><div>' + (o.kicker ? '<div class="kicker">' + esc(o.kicker) + '</div>' : '') + title + (o.cap ? '<p class="cap">' + o.cap + '</p>' : '') + '</div>' +
    '<div class="phead-r">' + (o.tools || '') + nav + '</div></div>';
}
/** A remembered expandable section (stays open across redraws). */
function xp(key, title, body, o) {
  const opts = o || {};
  const open = ui.open[key] != null ? ui.open[key] : !!opts.open;
  return '<details class="xp" data-keep="' + esc(key) + '"' + (open ? ' open' : '') + '><summary>' + title + (opts.meta ? '<span class="meta">' + opts.meta + '</span>' : '') + '</summary><div class="xp-b' + (opts.flush ? ' flush' : '') + '">' + body + '</div></details>';
}
function badgeCount() { return wb.transactions.filter((t) => E.isActive(t) && !t.categoryId).length; }
function renderTabs() {
  const n = badgeCount();
  document.getElementById('tabs').innerHTML = '<div class="tabs-in" role="tablist" aria-label="Worksheets">' + TABS.map(([id, label]) =>
    '<button class="tab" role="tab" id="tab-' + id + '" aria-controls="sheet" aria-selected="' + (ui.tab === id) + '" tabindex="' + (ui.tab === id ? 0 : -1) + '" data-act="tab" data-tab="' + id + '">' + label +
    (id === 'transactions' && n ? '<span class="badge" aria-label="' + n + ' not sorted">' + n + '</span>' : '') + '</button>').join('') + '</div>';
}
const VIEWS = {};
function renderSheet() {
  const el = document.getElementById('sheet');
  el.setAttribute('aria-labelledby', 'tab-' + ui.tab);
  el.innerHTML = (VIEWS[ui.tab] || VIEWS.overview)();
}
function render() {
  if (!wb) return;
  ui.narrow = window.matchMedia('(max-width: 760px)').matches;
  const ae = document.activeElement;
  const fk = ui.focusKey || (ae && ae.dataset && ae.dataset.fk && !ae.closest('.scrim') ? ae.dataset.fk : null);
  const scrollY = window.scrollY;
  document.body.classList.toggle('wide', ui.tab === 'transactions' || ui.tab === 'year' || ui.tab === 'budget');
  renderTop(); renderTabs(); renderSheet(); renderDialog(); renderToasts();
  if (!ui.dialog) {
    if (fk) { const t = document.querySelector('[data-fk="' + CSS.escape(fk) + '"]'); if (t) { try { t.focus({ preventScroll: true }); if (ui.focusKey && t.select && t.type === 'text') t.select(); } catch (e) { /* ignore */ } } }
    window.scrollTo(0, scrollY);
  }
  ui.focusKey = null;
}
function go(tab, extra) {
  ui.tab = tab;
  if (extra) Object.assign(ui.txn, extra);
  ui.dialog = null;
  render();
  window.scrollTo(0, 0);
  const t = document.getElementById('tab-' + tab);
  if (t && document.activeElement && document.activeElement.classList.contains('tab')) t.focus();
}

/* ---------------- dialogs (rendered by dialogs.js) ---------------- */
const DIALOGS = {};
function openDialog(kind, data) { ui.dialog = Object.assign({ kind }, data || {}); renderDialog(); focusDialog(); }
function closeDialog() { const back = ui.dialog && ui.dialog.returnFocus; ui.dialog = null; renderDialog(); if (back) { const el = document.querySelector(back); if (el) el.focus(); } }
function renderDialog() {
  const root = document.getElementById('dialog-root');
  if (!ui.dialog) { root.innerHTML = ''; document.body.style.overflow = ''; return; }
  const d = DIALOGS[ui.dialog.kind];
  if (!d) { root.innerHTML = ''; return; }
  const r = d(ui.dialog);
  root.innerHTML = '<div class="scrim" data-act="scrim"><div class="dlg' + (r.wide ? ' wide' : '') + '" role="dialog" aria-modal="true" aria-labelledby="dlg-title">' +
    '<div class="dlg-h"><div><h2 id="dlg-title">' + r.title + '</h2>' + (r.sub ? '<p class="muted small" style="margin-top:4px">' + r.sub + '</p>' : '') + '</div>' +
    (r.noClose ? '' : '<button class="x" data-act="close-dialog" aria-label="Close">×</button>') + '</div>' +
    '<div class="dlg-b">' + r.body + '</div>' + (r.foot ? '<div class="dlg-f">' + r.foot + '</div>' : '') + '</div></div>';
  document.body.style.overflow = 'hidden';
}
function focusDialog() {
  const dlg = document.querySelector('.dlg');
  if (!dlg) return;
  const first = dlg.querySelector('[data-autofocus]') || dlg.querySelector('.dlg-b input, .dlg-b select, .dlg-b textarea, .dlg-b button, .dlg-f button');
  if (first) { try { first.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
}
function rerenderDialog() {
  const ae = document.activeElement;
  const id = ae && ae.id;
  const dlgB = document.querySelector('.dlg-b');
  const st = dlgB ? dlgB.scrollTop : 0;
  renderDialog();
  const nb = document.querySelector('.dlg-b');
  if (nb) nb.scrollTop = st;
  if (id) { const el = document.getElementById(id); if (el) try { el.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
}

/* ---------------- events ---------------- */
const ACT = {};      // click actions: data-act
const EDIT = {};     // change handlers: data-edit
ACT.tab = (el) => go(el.dataset.tab);
ACT.undo = () => undo();
ACT['month-step'] = (el) => { const m = monthOptions(); const i = m.indexOf(ui.month); const n = m[i + +el.dataset.step]; if (n) { ui.month = n; ui.txn.limit = 150; render(); } };
EDIT.month = (el) => { ui.month = el.value; ui.txn.limit = 150; render(); };
ACT['close-dialog'] = () => closeDialog();
ACT.scrim = (el, ev) => { if (ev.target === el && !(ui.dialog && ui.dialog.modal)) closeDialog(); };
ACT['toast-close'] = (el) => dismissToast(el.dataset.id);
ACT['toast-action'] = (el) => {
  const t = ui.toasts.find((x) => x.id === +el.dataset.id);
  const a = t && t.actions[+el.dataset.i];
  dismissToast(el.dataset.id);
  if (a && ACT[a.act]) ACT[a.act]({ dataset: Object.assign({}, a.data || {}) }, null, t);
};
ACT.goto = (el) => { const extra = {}; if (el.dataset.show) { extra.show = el.dataset.show; extra.scope = el.dataset.scope || ui.txn.scope; } if (el.dataset.cat != null) extra.cat = el.dataset.cat; go(el.dataset.tab, extra); };

function bindEvents() {
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = ACT[el.dataset.act];
    if (!fn) return;
    if (el.tagName === 'A' || el.tagName === 'BUTTON') ev.preventDefault();
    fn(el, ev);
  });
  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.type === 'file') { const fn = ACT[el.dataset.file]; if (fn && el.files && el.files[0]) fn(el.files[0], el); el.value = ''; return; }
    const fn = el.dataset && EDIT[el.dataset.edit];
    if (fn) fn(el, ev);
  });
  document.addEventListener('input', (ev) => { const el = ev.target; const fn = el.dataset && el.dataset.live && EDIT[el.dataset.live]; if (fn) fn(el, ev); });
  document.addEventListener('keydown', (ev) => {
    const el = ev.target;
    if ((ev.key === 'Enter' || ev.key === ' ') && el.tagName === 'LABEL' && el.querySelector('input[type="file"]')) { ev.preventDefault(); el.querySelector('input[type="file"]').click(); return; }
    if (ev.key === 'Escape') {
      if (ui.dialog && !ui.dialog.modal) { ev.preventDefault(); closeDialog(); return; }
      if (el.dataset && el.dataset.edit && 'defaultValue' in el && el.tagName === 'INPUT') { el.value = el.defaultValue; el.blur(); return; }
    }
    if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && ev.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(el.tagName) && !ui.dialog) { ev.preventDefault(); undo(); return; }
    // Spreadsheet keys inside a worksheet table: Enter commits and moves down; arrows move between rows.
    if (el.dataset && el.dataset.fk && el.closest('table.ws') && !ui.dialog) {
      const isText = el.tagName === 'INPUT' && el.type === 'text';
      if (ev.key === 'Enter' && el.tagName === 'INPUT') { ev.preventDefault(); if (el.dataset.enter && ACT[el.dataset.enter]) { ACT[el.dataset.enter](el); return; } moveFocus(el, ev.shiftKey ? -1 : 1, true); return; }
      if (isText && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) { ev.preventDefault(); moveFocus(el, ev.key === 'ArrowDown' ? 1 : -1, true); }
    }
    if (el.classList && el.classList.contains('tab') && (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft')) {
      const i = TABS.findIndex((t) => t[0] === ui.tab);
      const n = TABS[(i + (ev.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length][0];
      ev.preventDefault(); go(n); const t = document.getElementById('tab-' + n); if (t) t.focus();
    }
    if (ev.key === 'Tab' && ui.dialog) trapFocus(ev);
  });
  // Drag a bank file anywhere to import it.
  let dragDepth = 0;
  document.addEventListener('dragenter', (ev) => { if (hasFiles(ev)) { dragDepth++; document.body.classList.add('dragging'); } });
  document.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) document.body.classList.remove('dragging'); });
  document.addEventListener('dragover', (ev) => { if (hasFiles(ev)) ev.preventDefault(); });
  document.addEventListener('drop', (ev) => {
    if (!hasFiles(ev)) return;
    ev.preventDefault(); dragDepth = 0; document.body.classList.remove('dragging');
    const f = ev.dataTransfer.files[0];
    if (f) ACT['import-file'](f);
  });
  window.matchMedia('(max-width: 760px)').addEventListener('change', () => render());
  // Remember which expandable sections are open, so a redraw doesn't close them.
  document.addEventListener('toggle', (ev) => {
    const el = ev.target;
    if (!el || el.tagName !== 'DETAILS') return;
    if (el.dataset.keep) ui.open[el.dataset.keep] = el.open;
    if (el.dataset.bill) ui.billOpen[el.dataset.bill] = el.open;
  }, true);
  window.addEventListener('pagehide', () => saveNow());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
}
const hasFiles = (ev) => ev.dataTransfer && Array.from(ev.dataTransfer.types || []).includes('Files');
/** Move to the same column in the next/previous row (data-fk = "<rowKey>:<field>", rows listed in data-rows order). */
function moveFocus(el, dir, commit) {
  const [rk, field] = el.dataset.fk.split(':');
  const table = el.closest('table');
  const keys = Array.from(table.querySelectorAll('[data-fk$=":' + field + '"]')).map((x) => x.dataset.fk.split(':')[0]);
  const i = keys.indexOf(rk);
  const next = keys[i + dir];
  if (!next) { if (commit) el.blur(); return; }
  ui.focusKey = next + ':' + field;
  if (commit && el.value !== el.defaultValue) { el.dispatchEvent(new Event('change', { bubbles: true })); if (ui.focusKey) { const t = document.querySelector('[data-fk="' + CSS.escape(ui.focusKey) + '"]'); if (t) { t.focus(); if (t.select) t.select(); } ui.focusKey = null; } }
  else { const t = document.querySelector('[data-fk="' + CSS.escape(next + ':' + field) + '"]'); ui.focusKey = null; if (t) { t.focus(); if (t.select) t.select(); } }
}
function trapFocus(ev) {
  const dlg = document.querySelector('.dlg');
  if (!dlg) return;
  const f = Array.from(dlg.querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter((x) => !x.disabled && x.offsetParent !== null);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
  else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
}

function boot() {
  loadAll();
  bindEvents();
  const which = meta.active === 'personal' && books.personal ? 'personal' : 'sample';
  activate(which);
  render();
  if (!meta.welcomed) openDialog('welcome', { modal: true });
  if (!storageOk) toast('This browser won’t let KAPOK Lite save (private browsing or storage turned off). You can explore, but nothing will be kept.', { sticky: true });
}
