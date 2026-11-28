/* KAPOK Lite — dialogs: import, editors, workbook menu, backup/restore, settings, practice. */

/* =================== Welcome =================== */
const PRIVACY_NOTE = 'Saved on this device only. Your workbook stays in this browser and is never uploaded: no account, no server, no bank login. Open it the same way each time (a home-screen icon and a browser tab keep separate data), and save a backup file now and then so nothing is lost if the browser clears its storage.';
DIALOGS.welcome = () => ({
  title: 'Welcome to KAPOK Lite', sub: 'Feels like a spreadsheet. Works like an app.', noClose: false,
  body: '<p>A budgeting workbook with six familiar sheets: Overview, Transactions, Bills, Budget, Year and Goals. Import your bank’s CSV file and KAPOK Lite sorts it, spots duplicates, finds your bills, and keeps transfers and card payments out of your spending.</p>' +
    '<div class="lines">' + sline('info', esc(PRIVACY_NOTE)) + '</div>' +
    '<div class="welcome-actions">' +
    '<button class="btn" data-act="welcome-go" data-to="sample" data-autofocus>Explore the sample household<span>A fictional family with nine months of history. Nothing you change is saved.</span></button>' +
    '<button class="btn sec" data-act="welcome-go" data-to="personal">Start my own workbook<span>' + (books.personal && books.personal.transactions.length ? 'Open the workbook saved in this browser (' + plural(books.personal.transactions.length, 'transaction') + ').' : 'Begin empty. Import a bank file, paste rows, or type them in.') + '</span></button>' +
    '<label class="btn sec" tabindex="0" style="cursor:pointer">Returning? Restore a backup file<span>A kapok-lite-backup .json you saved earlier.</span><input type="file" accept=".json,application/json" data-file="restore-file" hidden></label>' +
    '<label class="btn ghost" tabindex="0" style="cursor:pointer;min-height:44px">Start from a KAPOK Base backup<input type="file" accept=".json,application/json" data-file="kapok-file" hidden></label></div>',
});
ACT['welcome-go'] = (el) => { meta.welcomed = true; saveMeta(); activate(el.dataset.to); closeDialog(); go(el.dataset.to === 'personal' && !wb.transactions.length ? 'transactions' : 'overview'); if (el.dataset.to === 'sample') toast('This is the sample household. Explore freely: nothing here is saved. Use the workbook menu at the top to switch to your own.'); };

/* =================== Workbook menu =================== */
DIALOGS.menu = () => {
  const sample = wb.kind !== 'personal';
  const used = (() => { try { return (localStorage.getItem(WB_KEY) || '').length; } catch (e) { return 0; } })();
  const lb = books.personal && books.personal.settings.lastBackupAt;
  const item = (act, t, d, extra) => '<button data-act="' + act + '"' + (extra || '') + '><span class="t">' + t + '</span><span class="d">' + d + '</span></button>';
  const file = (kind, t, d) => '<label class="mi" tabindex="0"><span class="t">' + t + '</span><span class="d">' + d + '</span><input type="file" accept=".json,application/json" data-file="' + kind + '" hidden></label>';
  return {
    title: sample ? 'Sample household' : 'My workbook', sub: sample ? 'Fictional data. Changes are not saved, and none of it ever goes into your workbook.' : 'Stored in this browser only.',
    body: '<div class="menu-list">' +
      (sample ? item('switch', 'Go to my workbook', books.personal && books.personal.transactions.length ? plural(books.personal.transactions.length, 'transaction') + ' saved in this browser' : 'Start your own, empty', ' data-to="personal"') + item('reset-sample', 'Reset the sample', 'Undo every change you made to the sample household')
        : item('switch', 'Open the sample household', 'Explore a fictional family. Your workbook stays untouched.', ' data-to="sample"')) +
      item('backup', 'Save a backup file', sample ? 'Only your own workbook can be backed up' : 'Last backup: ' + (lb ? fmtDateY(lb.slice(0, 10)) : 'never') + '. Keep the file somewhere private.') +
      file('restore-file', 'Restore from a backup file', 'Replaces my workbook with a kapok-lite-backup .json (you can undo)') +
      file('kapok-file', 'Start from a KAPOK Base backup', 'Bring in accounts, transactions, categories, spending priorities and rules') +
      item('export-all', 'Export all transactions (CSV)', 'Opens in Excel, Numbers or Google Sheets') +
      item('open-dlg', 'Categories and priorities', 'Rename, add, move between buckets', ' data-dlg="cats"') +
      item('open-dlg', 'Accounts', wb.accounts.map((a) => a.name).join(', '), ' data-dlg="accounts"') +
      item('open-dlg', 'Merchant rules', plural(wb.rules.length, 'rule') + ': how merchants are sorted automatically', ' data-dlg="rules"') +
      item('practice', 'Learn the three buckets', 'A two-minute sorting practice (optional)') +
      (sample ? '' : item('open-dlg', 'Clear my workbook', 'Delete everything stored in this browser', ' data-dlg="clear"')) + '</div>' +
      '<div class="lines small">' + sline('', esc(PRIVACY_NOTE)) + (sample ? '' : sline('', 'Using about ' + Math.max(1, Math.round(used / 1024)) + ' KB of this browser’s storage (most browsers allow about 5,000 KB). Safari on iPhone can clear storage for sites you haven’t opened in a while: adding KAPOK Lite to your Home Screen and keeping a backup file protects you.')) +
      (!storageOk ? sline('bad', 'This browser is not saving changes right now.') : '') + '</div>',
  };
};
ACT.menu = () => openDialog('menu', { returnFocus: '.wbbtn' });
ACT['open-dlg'] = (el) => openDialog(el.dataset.dlg, {});
ACT.switch = (el) => {
  const to = el.dataset.to;
  activate(to); meta.welcomed = true; saveMeta(); closeDialog();
  ui.month = E.monthKey(today());
  go(to === 'personal' && !wb.transactions.length ? 'transactions' : ui.tab);
  toast(to === 'personal' ? 'You’re in your own workbook. It is saved in this browser.' : 'You’re in the sample household. Nothing here is saved.');
};
ACT['reset-sample'] = () => { books.sample = null; undoStack.sample = []; activate('sample'); closeDialog(); render(); toast('The sample household is back to its original state.'); };
ACT['export-all'] = () => {
  const rows = wb.transactions.filter(E.isActive).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!rows.length) { toast('There are no transactions to export.'); return; }
  const name = 'kapok-lite-' + (wb.kind === 'personal' ? '' : 'sample-') + 'transactions-' + today() + '.csv';
  download(name, E.exportCSV(wb, rows), 'text/csv;charset=utf-8');
  toast('Exported ' + plural(rows.length, 'transaction') + '.');
};

/* =================== Backup / restore / KAPOK Base =================== */
ACT.backup = () => {
  if (ui.dialog && (ui.dialog.kind === 'menu' || ui.dialog.kind === 'clear')) closeDialog();
  if (wb.kind !== 'personal') { toast('The sample household can’t be backed up. Switch to your workbook to save a backup.'); return; }
  const data = E.makeBackup(wb);
  download('kapok-lite-backup-' + today() + '.json', JSON.stringify(data, null, 1), 'application/json');
  wb.settings.lastBackupAt = new Date().toISOString();
  save(); render();
  toast('Backup saved to your downloads: ' + plural(data.workbook.transactions.length, 'transaction') + ', your plan, bills, goals and rules. Keep the file somewhere private.');
};
function readFileText(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsText(file); }); }
ACT['restore-file'] = async (file) => {
  let res;
  try { res = E.readBackup(JSON.parse(await readFileText(file))); } catch (e) { res = { ok: false, error: 'This file doesn’t look like a KAPOK Lite backup. Nothing was changed.' }; }
  openDialog('restore', { res, name: file.name });
};
DIALOGS.restore = (d) => {
  if (!d.res.ok) return { title: 'Can’t restore this file', body: '<p class="small muted">' + esc(d.name) + '</p>' + sline('bad', esc(d.res.error)) + '<p>Your workbook was not changed.</p>', foot: '<button class="btn sec" data-act="close-dialog">Close</button>' };
  const w = d.res.workbook;
  const dates = w.transactions.map((t) => t.date).sort();
  const has = books.personal && books.personal.transactions.length;
  return { title: 'Restore this backup?', sub: esc(d.name),
    body: '<dl class="kv"><dt>Saved</dt><dd>' + (d.res.exported ? fmtDateY(d.res.exported.slice(0, 10)) : 'unknown') + '</dd><dt>Transactions</dt><dd>' + w.transactions.length.toLocaleString() + (dates.length ? ', ' + fmtDateY(dates[0]) + ' to ' + fmtDateY(dates[dates.length - 1]) : '') + '</dd>' +
      '<dt>Accounts</dt><dd>' + esc(w.accounts.map((a) => a.name).join(', ')) + '</dd><dt>Plan</dt><dd>' + plural(w.categories.filter((c) => c.planned != null).length, 'category', 'categories') + ' planned · ' + plural(w.billDecisions.filter((x) => x.status === 'confirmed').length, 'confirmed bill') + ' · ' + plural(w.goals.length, 'goal') + ' · ' + plural(w.rules.length, 'rule') + '</dd></dl>' +
      (d.res.dropped ? sline('warn', d.res.dropped + ' damaged rows will be left out.') : '') +
      sline(has ? 'warn' : '', has ? 'This replaces everything in your workbook (' + plural(books.personal.transactions.length, 'transaction') + '). You can undo it until you close this page.' : 'This becomes your workbook.'),
    foot: '<button class="btn sec" data-act="close-dialog">Cancel</button><button class="btn" data-act="restore-confirm">Replace my workbook</button>' };
};
ACT['restore-confirm'] = () => {
  const w = ui.dialog.res.workbook;
  replacePersonal(w, 'restored a backup');
  closeDialog();
  toast('Restored ' + plural(w.transactions.length, 'transaction') + ' from the backup.', { actions: [{ label: 'Undo', act: 'undo' }] });
};
function replacePersonal(w, label) {
  if (wb.kind !== 'personal') { activate('personal'); }
  meta.welcomed = true; saveMeta();
  pushUndo(label);
  w.settings.lastBackupAt = w.settings.lastBackupAt || null;
  books.personal = w; wb = w;
  saveNow();
  ui.month = E.monthKey(today()); ui.tab = 'overview';
  render();
}
ACT['kapok-file'] = async (file) => {
  let res;
  try { res = E.fromKapokBackup(JSON.parse(await readFileText(file))); } catch (e) { res = { ok: false, error: 'This file could not be read as a KAPOK Base backup.' }; }
  if (!res.ok) { try { const j = JSON.parse(await readFileText(file)); if (j && j.app === 'kapok-lite') res.error = 'This is a KAPOK Lite backup. Use “Restore from a backup file” instead.'; } catch (e) { /* ignore */ } }
  openDialog('kapok', { res, name: file.name });
};
DIALOGS.kapok = (d) => {
  if (!d.res.ok) return { title: 'Can’t use this file', body: '<p class="small muted">' + esc(d.name) + '</p>' + sline('bad', esc(d.res.error)) + '<p>Nothing was changed.</p>', foot: '<button class="btn sec" data-act="close-dialog">Close</button>' };
  const r = d.res.report;
  const has = books.personal && books.personal.transactions.length;
  const basis = { priority: 'from your KAPOK spending priorities', movement: 'money between accounts', income: 'income', savings: 'savings', name: 'by its name', guess: 'a guess: check it', added: 'added' };
  return { title: 'Start from your KAPOK Base backup', sub: esc(d.name), wide: true,
    body: '<dl class="kv"><dt>Saved</dt><dd>' + (r.exported ? fmtDateY(r.exported.slice(0, 10)) : 'unknown') + '</dd><dt>Accounts</dt><dd>' + r.accounts + '</dd><dt>Transactions</dt><dd>' + r.transactions.toLocaleString() + (r.skipped ? ' (' + r.skipped + ' unreadable rows left out)' : '') + '</dd>' +
      '<dt>Rules</dt><dd>' + r.rules + ' of your keyword rules come along</dd><dt>Not categorized</dt><dd>' + r.uncategorized + ' (they stay visible as “not sorted”)</dd></dl>' +
      '<details class="more"><summary>How each KAPOK category is placed (' + r.categories.length + ')</summary><div class="tbl-wrap"><table class="ws"><thead><tr><th scope="col">Category</th><th scope="col">Becomes</th><th scope="col">Why</th></tr></thead><tbody>' +
      r.categories.map((c) => '<tr><td class="calc">' + esc(c.name) + '</td><td class="calc">' + pill(c.kind, KIND[c.kind]) + '</td><td class="calc small ' + (c.basis === 'guess' ? 'neg' : '') + '">' + esc(basis[c.basis] || '') + '</td></tr>').join('') + '</tbody></table></div></details>' +
      '<div class="lines">' + sline('', 'One-way: KAPOK Lite reads KAPOK Base backups, but can’t write files KAPOK Base can open. Your KAPOK Base data is untouched.') +
      sline('', 'Transactions keep the category you gave them in KAPOK Base. Budgets, bills and goals start fresh.') +
      (has ? sline('warn', 'This replaces your current KAPOK Lite workbook (' + plural(books.personal.transactions.length, 'transaction') + '). Save a backup first if you may want it back. You can undo until you close this page.') : '') + '</div>',
    foot: '<button class="btn sec" data-act="close-dialog">Cancel</button>' + (has ? '<button class="btn sec" data-act="backup-personal">Back up first</button>' : '') + '<button class="btn" data-act="kapok-confirm">Use it as my workbook</button>' };
};
ACT['backup-personal'] = () => { const keep = ui.dialog; const cur = meta.active; activate('personal'); ACT.backup(); activate(cur); ui.dialog = keep; render(); };
ACT['kapok-confirm'] = () => {
  const w = ui.dialog.res.workbook;
  E.recheckTransfers(w, STARTER);
  replacePersonal(w, 'started from a KAPOK Base backup');
  closeDialog();
  toast('Your KAPOK Base history is in. Next: set planned amounts in Budget and confirm your bills.', { actions: [{ label: 'Undo', act: 'undo' }] });
};
DIALOGS.clear = () => ({ title: 'Clear my workbook?', body: '<p>This deletes every transaction, plan, bill, goal and rule stored in this browser. The sample household is not affected.</p>' + sline('warn', 'Save a backup file first if you may want any of it. You can undo this until you close the page.'),
  foot: '<button class="btn sec" data-act="close-dialog">Cancel</button><button class="btn sec" data-act="backup">Save a backup first</button><button class="btn danger" data-act="clear-confirm">Delete everything</button>' });
ACT['clear-confirm'] = () => { const w = E.blankWorkbook('personal'); replacePersonal(w, 'cleared the workbook'); closeDialog(); toast('Your workbook is empty.', { actions: [{ label: 'Undo', act: 'undo' }] }); };

/* =================== Import (CSV file or pasted rows) =================== */
ACT['open-import'] = (el) => openDialog('import', { step: 'source', accountId: (el && el.dataset && el.dataset.acct) || ui.txn.acct || wb.accounts[0].id, paste: false });
ACT['open-paste'] = () => openDialog('import', { step: 'source', accountId: ui.txn.acct || wb.accounts[0].id, paste: true });
ACT['import-file'] = async (file) => {
  let text;
  try { text = await readFileText(file); } catch (e) { toast('That file could not be read.'); return; }
  if (/\.json$/i.test(file.name) || /^\s*\{/.test(text)) {
    let j = null; try { j = JSON.parse(text); } catch (e) { /* not JSON */ }
    if (j && j.app === 'kapok-lite') { openDialog('restore', { res: E.readBackup(j), name: file.name }); return; }
    if (j && (j.schema === 2 || j.version === 1)) { openDialog('kapok', { res: E.fromKapokBackup(j), name: file.name }); return; }
  }
  if (/\.(xlsx|xls|ofx|qfx|qif|pdf)$/i.test(file.name)) { toast('KAPOK Lite reads CSV files. In your bank’s download page, choose CSV (comma separated). From Excel or Numbers, use Export → CSV, or copy the rows and use Paste rows.', { sticky: true }); return; }
  const d = ui.dialog && ui.dialog.kind === 'import' ? ui.dialog : { kind: 'import', accountId: ui.txn.acct || wb.accounts[0].id };
  if (d.accountId === '__new' && !ensureImportAccount(d)) return;
  Object.assign(d, { text, name: file.name, paste: false });
  ui.dialog = d;
  if (parseImport(d)) { d.step = 'map'; }
  renderDialog(); focusDialog();
};
ACT['imp-sample'] = () => { const d = ui.dialog; d.text = D.sampleCSV(E, wb, today()); d.name = 'sample-visa-download.csv'; d.accountId = 'card'; d.paste = false; if (parseImport(d)) d.step = 'map'; rerenderDialog(); };
function parseImport(d) {
  const p = E.parseDelimited(d.text || '');
  if (p.rows.length < 1 || (p.rows.length < 2 && E.detectHeader(p.rows) === 0)) { d.error = 'No rows found. A CSV file from your bank, or rows copied from a spreadsheet, should have one transaction per line.'; return false; }
  d.error = null;
  d.rows = p.rows; d.delimiter = p.delimiter;
  d.headerIdx = E.detectHeader(p.rows);
  return applyHeader(d, true);
}
function applyHeader(d, useSaved) {
  const width = Math.max(...d.rows.slice(0, 20).map((r) => r.length));
  d.headers = d.headerIdx >= 0 ? Array.from({ length: width }, (_, i) => (d.rows[d.headerIdx][i] || '').trim() || 'Column ' + (i + 1)) : Array.from({ length: width }, (_, i) => 'Column ' + (i + 1));
  d.data = d.rows.slice(d.headerIdx + 1);
  d.guess = E.guessMapping(d.headers, d.data);
  d.mapping = Object.assign({}, d.guess.mapping);
  d.savedUsed = false;
  const saved = useSaved && wb.mappings && wb.mappings[d.accountId];
  if (saved && saved.sig === d.headers.join('|')) { d.mapping = Object.assign({}, d.mapping, saved.mapping); d.savedUsed = true; }
  return true;
}
const colOptions = (d, sel, none) => (none ? '<option value="-1"' + (sel < 0 ? ' selected' : '') + '>' + none + '</option>' : '') + d.headers.map((h, i) => '<option value="' + i + '"' + (i === sel ? ' selected' : '') + '>' + esc(h) + (d.data[0] && d.data[0][i] ? ' — e.g. ' + esc(String(d.data[0][i]).slice(0, 24)) : '') + '</option>').join('');
DIALOGS.import = (d) => {
  const steps = '<div class="steps" aria-label="Steps"><span class="' + (d.step === 'source' ? 'on' : '') + '">1 Choose</span><span class="' + (d.step === 'map' ? 'on' : '') + '">2 Match columns</span><span class="' + (d.step === 'review' ? 'on' : '') + '">3 Review</span></div>';
  if (d.step === 'source') {
    const acctSel = '<label class="field">Which account is this from?<select class="input" data-edit="imp-acct" id="imp-acct">' + acctOptions(d.accountId) + '<option value="__new"' + (d.accountId === '__new' ? ' selected' : '') + '>New account…</option></select></label>' +
      (d.accountId === '__new' ? '<div class="form2"><label class="field">Account name<input class="input" id="imp-newname" value="' + esc(d.newName || '') + '" placeholder="e.g. Visa card"></label><label class="field">Type<select class="input" id="imp-newtype">' + Object.entries(E.ACCOUNT_TYPES).map(([k, v]) => '<option value="' + k + '"' + ((d.newType || 'credit') === k ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label></div>' : '');
    return { title: d.paste ? 'Paste rows' : 'Import a bank file', wide: true,
      body: steps + acctSel + (d.paste
        ? '<label class="field">Copy rows from your bank’s website or a spreadsheet (include the header row if there is one) and paste them here.<textarea class="input" id="imp-text" data-autofocus placeholder="Date&#9;Description&#9;Amount">' + esc(d.text || '') + '</textarea></label>'
        : '<label class="dropzone" id="dropzone" tabindex="0" style="cursor:pointer"><strong>Drop a CSV file here</strong> or choose one<br><span class="small">From your bank’s website: Download → CSV. Everything is read on this device; nothing is uploaded.</span><input type="file" accept=".csv,.txt,.tsv,text/csv,text/plain,.json" data-file="import-file" hidden></label>' +
          '<p class="small muted">Have it in Excel or Numbers? Export as CSV, or copy the rows and <button class="linkbtn" data-act="imp-to-paste">paste them instead</button>.</p>' +
          (wb.kind !== 'personal' ? '<p class="small">Trying it out? <button class="linkbtn" data-act="imp-sample">Use a sample card download</button> (it repeats some rows the sample already has, to show duplicate checking).</p>' : '')) +
        (d.error ? sline('bad', esc(d.error)) : ''),
      foot: '<button class="btn sec" data-act="close-dialog">Cancel</button>' + (d.paste ? '<button class="btn" data-act="imp-next-source">Next: match columns</button>' : '') };
  }
  if (d.step === 'map') {
    const m = d.mapping;
    const built = E.buildRows(d.data.slice(0, 6), m);
    const all = E.buildRows(d.data, m);
    const bad = all.filter((r) => r.problems.length).length;
    const signWhy = d.guess.sign && d.guess.sign.basis === 'words' ? 'Chosen because rows like “' + esc(d.guess.sign.example) + '” read the other way.' : d.guess.sign && d.guess.sign.basis === 'share' ? 'Chosen because most amounts are positive, as on most credit card files.' : '';
    const sel = (f, label, none) => '<label class="field">' + label + '<select class="input" data-edit="imp-map" data-f="' + f + '">' + colOptions(d, m[f], none) + '</select></label>';
    return { title: 'Match the columns', sub: esc(d.name || 'Pasted rows') + ' · ' + plural(d.data.length, 'row') + (d.savedUsed ? ' · using the columns you chose last time for this account' : ''), wide: true,
      body: steps +
        '<div class="form2">' + sel('date', 'Date') + sel('desc', 'Merchant or description') + '</div>' +
        '<div class="row"><span class="small muted">Amounts are in</span><div class="seg" role="group" aria-label="Amount columns"><button data-act="imp-mode" data-v="single" aria-pressed="' + (m.mode === 'single') + '">One column</button><button data-act="imp-mode" data-v="split" aria-pressed="' + (m.mode === 'split') + '">Separate money out / money in</button></div></div>' +
        (m.mode === 'single'
          ? '<div class="form2">' + sel('amount', 'Amount') + '<div class="field"><span>Money out appears as</span><div class="seg" role="group" aria-label="Money out appears as"><button data-act="imp-sign" data-v="negative" aria-pressed="' + (m.signOut === 'negative') + '">Negative (−42.10)</button><button data-act="imp-sign" data-v="positive" aria-pressed="' + (m.signOut === 'positive') + '">Positive (42.10)</button></div>' + (signWhy ? '<span class="small muted">' + signWhy + ' Check the preview below.</span>' : '') + '</div></div>'
          : '<div class="form2">' + sel('debit', 'Money out column') + sel('credit', 'Money in column') + '</div>') +
        '<div class="form2"><label class="field">Dates are written<select class="input" data-edit="imp-map" data-f="dateFormat"><option value="mdy"' + (m.dateFormat === 'mdy' ? ' selected' : '') + '>Month first (11/03/2026)</option><option value="dmy"' + (m.dateFormat === 'dmy' ? ' selected' : '') + '>Day first (03/11/2026)</option></select>' + (d.guess.dateAmbiguous ? '<span class="small muted">These dates could be read either way. Check the preview.</span>' : '') + '</label>' +
        '<label class="field">The first rows of the file are<select class="input" data-edit="imp-header">' + '<option value="-1"' + (d.headerIdx < 0 ? ' selected' : '') + '>Transactions (no header row)</option>' + d.rows.slice(0, 8).map((r, i) => '<option value="' + i + '"' + (i === d.headerIdx ? ' selected' : '') + '>Header on line ' + (i + 1) + ': ' + esc(r.slice(0, 4).join(' · ').slice(0, 50)) + '</option>').join('') + '</select></label></div>' +
        '<details class="more"><summary>More options</summary><div class="form2" style="padding:0 2px 6px">' + sel('desc2', 'Add text from another column (when the description is just numbers)', 'Don’t add') +
        (d.guess.categoryColumn >= 0 ? sel('category', 'Use the bank’s category column (your rules come second)', 'Don’t use it (recommended)') : '') + '</div></details>' +
        '<h3 class="small strong">Preview</h3><div class="tbl-wrap"><table class="ws preview"><thead><tr><th scope="col">Date</th><th scope="col">Description</th><th scope="col" class="num">Amount</th><th scope="col">Check</th></tr></thead><tbody>' +
        built.map((r) => '<tr><td class="calc">' + (r.date ? fmtDateY(r.date) : '<span class="neg">?</span>') + '</td><td class="calc">' + esc(r.description) + '</td><td class="calc num ' + (r.amountCents > 0 ? 'pos' : '') + '">' + (r.amountCents == null ? '<span class="neg">?</span>' : signed(r.amountCents) + (r.amountCents < 0 ? ' out' : ' in')) + '</td><td class="calc small ' + (r.problems.length ? 'neg' : '') + '">' + esc(r.problems.join('; ') || (r.pending ? 'Pending' : 'OK')) + '</td></tr>').join('') +
        '</tbody></table></div>' + (bad ? sline('warn', plural(bad, 'row') + ' can’t be read with these columns. They will be shown and left out unless fixed.') : sline('ok', 'Every row reads cleanly.')),
      foot: '<button class="btn sec" data-act="imp-back" data-to="source">Back</button><button class="btn" data-act="imp-stage">Next: check for duplicates</button>' };
  }
  // review
  const s = d.staged;
  const rows = d.filter === 'all' ? s.rows : s.rows.filter((r) => r.dupeOf || r.flags.length || r.twin);
  const inc = s.rows.filter((r) => r.include).length;
  const existing = (id) => wb.transactions.find((t) => t.id === id);
  return { title: 'Review before adding', sub: esc(d.name || 'Pasted rows') + ' → ' + esc(acctName(d.accountId)), wide: true,
    body: steps + '<div class="lines">' +
      sline('ok', '<strong>' + plural(s.counts.ready, 'new row') + '</strong> ready to add.') +
      (s.counts.dupes ? sline('', plural(s.counts.dupes, 'row') + ' already in your workbook (same date, amount and description). Skipped.') : '') +
      (s.counts.maybe ? sline('warn', plural(s.counts.maybe, 'row') + ' may already be in your workbook (same amount within a few days). Choose “Same one” to update the existing row, or “Different” to add it. Until you choose, they’re left out.') : '') +
      (s.counts.twins ? sline('', plural(s.counts.twins, 'row') + ' match another row in this same file. They are kept, since two identical purchases in a day happen; untick one if your bank listed it twice.') : '') +
      (s.counts.pending ? sline('', plural(s.counts.pending, 'row') + ' still pending at the bank. Left out, because pending amounts often change; your next download will have the final version. Tick one to add it anyway.') : '') +
      (s.counts.problems ? sline('warn', plural(s.counts.problems, 'row') + ' couldn’t be read and will be left out.') : '') +
      s.notes.map((n) => sline('bad', n.count + ' of these ' + n.of + ' rows are already in “' + esc(acctName(n.accountId)) + '”. If this file belongs to that account, go back and choose it, or they will be counted twice.')).join('') + '</div>' +
      '<div class="row"><div class="seg" role="group" aria-label="Rows shown"><button data-act="imp-filter" data-v="attention" aria-pressed="' + (d.filter !== 'all') + '">Need a look (' + s.rows.filter((r) => r.dupeOf || r.flags.length || r.twin).length + ')</button><button data-act="imp-filter" data-v="all" aria-pressed="' + (d.filter === 'all') + '">All rows (' + s.rows.length + ')</button></div></div>' +
      (rows.length ? '<div class="tbl-wrap"><table class="ws preview"><thead><tr><th scope="col">Add</th><th scope="col">Date</th><th scope="col">Description</th><th scope="col" class="num">Amount</th><th scope="col">Note</th></tr></thead><tbody>' + rows.slice(0, 400).map((r) => {
        const ok = r.date && r.amountCents != null;
        const e = r.maybeOf ? existing(r.maybeOf) : null;
        const note = r.dupeOf ? 'Already in your workbook' : r.flags.join('; ') + (r.twin ? (r.flags.length ? '; ' : '') + 'Same as another row in this file' : '');
        return '<tr' + (r.dupeOf ? ' class="dim"' : '') + '><td class="c"><input type="checkbox" data-edit="imp-inc" data-i="' + r.idx + '" aria-label="Add ' + esc(r.description) + '"' + (r.include ? ' checked' : '') + (ok ? '' : ' disabled') + '></td><td class="calc nowrap">' + (r.date ? fmtDateY(r.date) : '?') + '</td><td class="calc">' + esc(r.description) + '</td><td class="calc num ' + (r.amountCents > 0 ? 'pos' : '') + '">' + (r.amountCents == null ? '?' : signed(r.amountCents)) + '</td>' +
          '<td class="calc small"><span class="' + (r.dupeOf ? 'muted' : 'imp-row-flags') + '">' + esc(note || 'New') + '</span>' +
          (e ? '<div class="maybe-box">In your workbook: ' + fmtDateY(e.date) + ' · ' + esc(e.description) + ' · ' + signed(e.amountCents) + (e.pending ? ' (pending)' : '') + '<br><span class="seg" role="group" aria-label="Is it the same transaction?"><button data-act="imp-maybe" data-i="' + r.idx + '" data-v="same" aria-pressed="' + (r.decision === 'same') + '">Same one: update it</button><button data-act="imp-maybe" data-i="' + r.idx + '" data-v="new" aria-pressed="' + (r.decision === 'new') + '">Different: add it</button></span></div>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="muted">Nothing here needs a look.</p>'),
    foot: '<button class="btn sec" data-act="imp-back" data-to="map">Back</button><button class="btn" data-act="imp-commit"' + (inc ? '' : ' disabled') + '>Add ' + plural(inc, 'row') + '</button>' };
};
EDIT['imp-acct'] = (el) => { const d = ui.dialog; d.accountId = el.value; if (d.rows) applyHeader(d, true); rerenderDialog(); };
ACT['imp-to-paste'] = () => { ui.dialog.paste = true; rerenderDialog(); const t = document.getElementById('imp-text'); if (t) t.focus(); };
function ensureImportAccount(d) {
  if (d.accountId !== '__new') return true;
  const name = ((document.getElementById('imp-newname') || {}).value || d.newName || '').trim();
  const type = (document.getElementById('imp-newtype') || {}).value || d.newType || 'credit';
  if (!name) { toast('Name the new account first.'); return false; }
  const id = 'acct-' + E.slug(name) + '-' + Date.now().toString(36);
  mutate('added the account ' + name, () => { wb.accounts.push({ id, name: name.slice(0, 60), type }); }, { render: false });
  d.accountId = id;
  return true;
}
ACT['imp-next-source'] = () => {
  const d = ui.dialog;
  if (!ensureImportAccount(d)) return;
  const t = document.getElementById('imp-text');
  if (t) d.text = t.value;
  d.name = d.paste ? 'Pasted rows' : d.name;
  if (!parseImport(d)) { rerenderDialog(); return; }
  d.step = 'map'; rerenderDialog();
};
ACT['imp-back'] = (el) => { ui.dialog.step = el.dataset.to; rerenderDialog(); };
ACT['imp-mode'] = (el) => {
  const d = ui.dialog, m = d.mapping;
  m.mode = el.dataset.v;
  if (m.mode === 'split' && (m.debit < 0 || m.credit < 0)) {
    const lower = d.headers.map((h) => h.toLowerCase());
    m.debit = lower.findIndex((h) => /debit|withdraw|out|charge/.test(h)); m.credit = lower.findIndex((h) => /credit|deposit|in\b|payment/.test(h));
    if (m.debit < 0) m.debit = 0; if (m.credit < 0) m.credit = Math.min(1, d.headers.length - 1);
  }
  if (m.mode === 'single' && m.amount < 0) m.amount = d.guess.mapping.amount >= 0 ? d.guess.mapping.amount : 0;
  rerenderDialog();
};
ACT['imp-sign'] = (el) => { ui.dialog.mapping.signOut = el.dataset.v; rerenderDialog(); };
EDIT['imp-map'] = (el) => { const f = el.dataset.f; ui.dialog.mapping[f] = f === 'dateFormat' ? el.value : +el.value; if (f === 'amount') Object.assign(ui.dialog.mapping, { signOut: E.readSign(ui.dialog.data, ui.dialog.mapping).signOut }); rerenderDialog(); };
EDIT['imp-header'] = (el) => { const d = ui.dialog; d.headerIdx = +el.value; applyHeader(d, false); rerenderDialog(); };
ACT['imp-stage'] = () => {
  const d = ui.dialog;
  const m = d.mapping;
  if (m.date < 0 || m.desc < 0 || (m.mode === 'single' ? m.amount < 0 : m.debit < 0 || m.credit < 0)) { toast('Choose a column for the date, the description and the amount.'); return; }
  d.built = E.buildRows(d.data, m);
  d.staged = E.stageImport(wb, d.accountId, d.built);
  d.filter = d.staged.counts.dupes + d.staged.counts.maybe + d.staged.counts.problems + d.staged.counts.pending + d.staged.counts.twins ? 'attention' : 'all';
  d.step = 'review';
  rerenderDialog();
};
ACT['imp-filter'] = (el) => { ui.dialog.filter = el.dataset.v; rerenderDialog(); };
EDIT['imp-inc'] = (el) => { const r = ui.dialog.staged.rows.find((x) => x.idx === +el.dataset.i); if (r) { r.include = el.checked; if (r.maybeOf && el.checked && !r.decision) r.decision = 'new'; } rerenderDialog(); };
ACT['imp-maybe'] = (el) => { const r = ui.dialog.staged.rows.find((x) => x.idx === +el.dataset.i); if (r) { r.decision = el.dataset.v; r.include = true; } rerenderDialog(); };
ACT['imp-commit'] = () => {
  const d = ui.dialog;
  if (!wb.accounts.some((a) => a.id === d.accountId)) { toast('Choose which account this file is from.'); d.step = 'source'; rerenderDialog(); return; }
  let res;
  mutate('imported ' + (d.name || 'rows'), () => {
    wb.mappings = wb.mappings || {};
    wb.mappings[d.accountId] = { sig: d.headers.join('|'), mapping: d.mapping };
    res = E.commitImport(wb, d.staged, d.accountId, { name: d.name || 'Pasted rows', source: d.paste ? 'paste' : 'csv' }, STARTER);
  }, { render: false });
  const mine = wb.transactions.filter((t) => t.importId === res.importId);
  const sorted = mine.filter((t) => t.categoryId).length, sugg = mine.filter((t) => !t.categoryId && t.suggestId).length, none = mine.filter((t) => !t.categoryId && !t.suggestId).length;
  ui.dialog = null;
  const dates = mine.map((t) => t.date).sort();
  if (dates.length && E.monthKey(dates[dates.length - 1]) !== ui.month) ui.month = E.monthKey(dates[dates.length - 1]);
  ui.tab = 'transactions';
  render();
  toast('Added ' + plural(res.added, 'row') + (res.updated ? ', updated ' + res.updated : '') + (res.skipped ? ', skipped ' + res.skipped : '') + '. ' + sorted + ' sorted automatically' + (sugg ? ', ' + sugg + ' with a suggestion to confirm' : '') + (none ? ', ' + none + ' to sort' : '') + '.',
    { actions: (sugg + none ? [{ label: 'Show rows to sort', act: 'goto', primary: true, data: { tab: 'transactions', show: 'review', scope: 'all' } }] : []).concat([{ label: 'Undo import', act: 'undo' }]) });
};

/* =================== Row editor (phones, and "Add a transaction") =================== */
ACT['edit-row'] = (el) => openDialog('row', { id: el.dataset.id, returnFocus: '[data-act="edit-row"][data-id="' + el.dataset.id + '"]' });
ACT['add-row-dialog'] = () => openDialog('row', { id: null, dir: 'out' });
DIALOGS.row = (d) => {
  const t = d.id ? wb.transactions.find((x) => x.id === d.id) : null;
  if (d.id && !t) return { title: 'Transaction', body: '<p>This row no longer exists.</p>', foot: '<button class="btn sec" data-act="close-dialog">Close</button>' };
  const dir = d.dir || (t ? (t.amountCents < 0 ? 'out' : 'in') : 'out');
  const c = t && t.categoryId ? cats().get(t.categoryId) : null;
  const defDate = ui.month === E.monthKey(today()) ? today() : E.monthEnd(ui.month) < today() ? E.monthEnd(ui.month) : E.monthStart(ui.month);
  const tag = t ? SRC_TAG[t.catSource] : null;
  return { title: t ? 'Edit transaction' : 'Add a transaction', sub: t ? esc(acctName(t.accountId)) + (t.pending ? ' · pending at the bank' : '') + (tag && tag[1] ? ' · ' + esc(tag[1]) : '') : '',
    body: '<div class="form2"><label class="field">Date<input class="input" type="date" id="r-date" value="' + esc(t ? t.date : defDate) + '"></label>' +
      '<div class="field"><span>Money</span><div class="seg" role="group" aria-label="Direction"><button data-act="row-dir" data-v="out" aria-pressed="' + (dir === 'out') + '">Out</button><button data-act="row-dir" data-v="in" aria-pressed="' + (dir === 'in') + '">In</button></div></div></div>' +
      '<label class="field">Merchant or description<input class="input" id="r-desc" value="' + esc(t ? t.description : '') + '"' + (t ? '' : ' data-autofocus') + '></label>' +
      '<label class="field">Amount<input class="input" id="r-amount" inputmode="decimal" value="' + (t ? plain(t.amountCents) : '') + '" placeholder="0.00"></label>' +
      '<label class="field">Category<select class="input" id="r-cat">' + catOptions(t ? t.categoryId : '') + '</select></label>' +
      (t && !t.categoryId && t.suggestId ? '<div class="row"><button class="sugg" data-act="row-suggest">✓ Use suggestion: ' + esc(catName(t.suggestId)) + '</button><span class="small muted">' + esc(t.suggestWhy || '') + '</span></div>' : '') +
      (c && E.SPENDING.includes(c.kind) ? '<label class="field">Spending priority<select class="input" id="r-prio">' + E.SPENDING.map((p) => '<option value="' + p + '"' + (E.kindOf(t, cats()) === p ? ' selected' : '') + '>' + esc(KIND[p]) + (p === c.kind ? ' (from category)' : ' (this row only)') + '</option>').join('') + '</select></label>' : '') +
      '<div class="form2"><label class="field">Account<select class="input" id="r-acct">' + acctOptions(t ? t.accountId : ui.txn.acct || wb.accounts[0].id) + '</select></label><label class="field">Notes<input class="input" id="r-notes" value="' + esc(t ? t.notes || '' : '') + '"></label></div>',
    foot: (t ? '<button class="btn ghost" data-act="delete-row" data-id="' + esc(t.id) + '" style="margin-right:auto;color:var(--bad)">Delete</button>' : '') + '<button class="btn sec" data-act="close-dialog">Cancel</button><button class="btn" data-act="row-save">' + (t ? 'Save' : 'Add') + '</button>' };
};
ACT['row-dir'] = (el) => { ui.dialog.dir = el.dataset.v; const keep = {}; ['r-date', 'r-desc', 'r-amount', 'r-cat', 'r-acct', 'r-notes'].forEach((id) => { const e = document.getElementById(id); if (e) keep[id] = e.value; }); rerenderDialog(); Object.entries(keep).forEach(([id, v]) => { const e = document.getElementById(id); if (e) e.value = v; }); };
ACT['row-suggest'] = () => { const t = wb.transactions.find((x) => x.id === ui.dialog.id); closeDialog(); if (t) setCategory(t, t.suggestId); };
ACT['row-save'] = () => {
  const d = ui.dialog, v = (id) => (document.getElementById(id) || {}).value;
  const dir = d.dir || 'out';
  if (!d.id) {
    const ok = addRow({ date: v('r-date'), desc: (v('r-desc') || '').trim(), amountText: v('r-amount'), dir, cat: v('r-cat') || null, acct: v('r-acct'), notes: (v('r-notes') || '').trim() });
    if (ok) { closeDialog(); render(); }
    return;
  }
  const t = wb.transactions.find((x) => x.id === d.id);
  if (!t) { closeDialog(); return; }
  const c = E.toCents(String(v('r-amount') || '').replace(/^[-+−]/, ''));
  if (!E.isISO(v('r-date')) || !(v('r-desc') || '').trim() || !Number.isFinite(c)) { toast('Check the date, description and amount.'); return; }
  const cents = dir === 'in' ? Math.abs(c) : -Math.abs(c);
  const f = { date: v('r-date'), description: v('r-desc').trim(), accountId: v('r-acct'), notes: (v('r-notes') || '').slice(0, 500), prio: v('r-prio'), cat: v('r-cat') || null };
  const catChanged = f.cat !== t.categoryId;
  closeDialog();
  mutate('edited a row', () => {
    Object.assign(t, { date: f.date, description: f.description, amountCents: cents, accountId: f.accountId, notes: f.notes });
    const ck = f.cat && cats().get(f.cat);
    t.priority = !catChanged && f.prio && ck && f.prio !== ck.kind ? f.prio : null;
  }, { recheck: true });
  if (catChanged) setCategory(t, f.cat);
};

/* =================== Bill editor =================== */
DIALOGS.bill = (d) => {
  const all = currentBills().bills;
  const b = d.id ? all.find((x) => x.id === d.id) : null;
  const from = d.fromKey ? currentBills().unscheduled.find((u) => u.key === d.fromKey) : null;
  const manual = !b || b.source === 'manual';
  const cad = (sel) => E.CADENCE_ORDER.map((k) => '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + E.CADENCES[k].label + '</option>').join('');
  const defNext = from ? E.addMonths(from.lastDate, 12) : '';
  return { title: b ? 'Edit ' + esc(b.name) : 'Add a bill', sub: b && b.source !== 'manual' ? 'Found ' + b.occurrences + ' times. Saving also confirms it.' : 'A bill you schedule yourself. Its dates are yours, not estimates.',
    body: '<label class="field">Name<input class="input" id="b-name" value="' + esc(b ? b.name : from ? from.name : '') + '" data-autofocus></label>' +
      (manual ? '<label class="field">Match payments whose description starts with (optional)<input class="input" id="b-match" value="' + esc(b ? E.titleCase(b.matchKey || '') : from ? E.titleCase(from.key) : '') + '" placeholder="e.g. State Farm"><span class="small muted">When a payment like this appears, the bill shows as paid and isn’t counted twice.</span></label>' : '') +
      '<div class="form2"><label class="field">Amount<input class="input" id="b-amount" inputmode="decimal" value="' + (b ? plain(b.amountCents) : from ? plain(from.lastCents) : '') + '"></label>' +
      '<label class="field">How often<select class="input" id="b-cad">' + cad(b ? b.cadence : from ? 'annual' : 'monthly') + '</select></label>' +
      '<label class="field">Next payment date<input class="input" type="date" id="b-next" value="' + esc(b ? b.nextDate || '' : defNext) + '"><span class="small muted">' + (b && b.dateSource !== 'you' ? 'Currently estimated from your history.' : '') + '</span></label>' +
      '<label class="field">Category<select class="input" id="b-cat">' + catOptions(b ? b.categoryId : from ? from.categoryId : 'housing', { blank: 'Not sorted' }) + '</select></label></div>',
    foot: (b && b.source === 'manual' ? '<button class="btn ghost" data-act="bill-delete" data-id="' + esc(b.id) + '" style="margin-right:auto;color:var(--bad)">Delete</button>' : b ? '<button class="btn ghost" data-act="bill-dismiss-dlg" data-id="' + esc(b.id) + '" style="margin-right:auto">Not a bill</button>' : '') +
      '<button class="btn sec" data-act="close-dialog">Cancel</button><button class="btn" data-act="bill-save">' + (b ? 'Save and confirm' : 'Add bill') + '</button>' };
};
ACT['bill-dismiss-dlg'] = (el) => { closeDialog(); ACT['bill-dismiss'](el); };
ACT['bill-delete'] = (el) => { closeDialog(); mutate('deleted a bill', () => { wb.billDecisions = wb.billDecisions.filter((x) => x.id !== el.dataset.id); }); toast('Bill deleted.', { actions: [{ label: 'Undo', act: 'undo' }] }); };
ACT['bill-save'] = () => {
  const d = ui.dialog, v = (id) => (document.getElementById(id) || {}).value;
  const name = (v('b-name') || '').trim();
  const amt = E.toCents(v('b-amount'));
  const cadence = v('b-cad'), next = v('b-next'), cat = v('b-cat') || null;
  if (!name || !Number.isFinite(amt) || amt === 0) { toast('Enter a name and an amount.'); return; }
  const b = d.id ? currentBills().bills.find((x) => x.id === d.id) : null;
  if (b && b.source !== 'manual') {
    const ov = {};
    if (name !== b.name) ov.name = name;
    if (Math.abs(amt) !== b.amountCents) ov.amountCents = Math.abs(amt);
    if (cadence !== b.cadence) ov.cadence = cadence;
    if (next && next !== b.nextDate) ov.nextDate = next;
    if (cat !== b.categoryId) ov.categoryId = cat;
    closeDialog();
    mutate('edited a bill', () => decideBill(b.id, 'confirmed', ov));
    toast('Saved and confirmed ' + name + '.');
    return;
  }
  if (!E.isISO(next)) { toast('Choose the next payment date.'); return; }
  const matchKey = E.merchantKey(v('b-match') || '') || null;
  const id = b ? b.id : 'man-' + E.slug(name) + '-' + Date.now().toString(36);
  const manualBill = { id, name, matchKey, categoryId: cat, cadence, amountCents: Math.abs(amt), anchorDate: next, anchorDay: E.CADENCES[cadence].months ? +next.slice(8, 10) : null, nextDate: next, lastDate: null, accountId: null, billLike: true };
  closeDialog();
  mutate(b ? 'edited a bill' : 'added a bill', () => { wb.billDecisions = wb.billDecisions.filter((x) => x.id !== id).concat([{ id, status: 'confirmed', overrides: {}, manual: manualBill }]); });
  toast((b ? 'Saved ' : 'Added ') + name + '.');
};

/* =================== Goals: apply cuts =================== */
DIALOGS['goal-apply'] = (d) => {
  const g = wb.goals.find((x) => x.id === d.id);
  if (!g) return { title: 'Goal', body: '<p>This goal no longer exists.</p>' };
  const base = goalBaseline(g);
  const p = E.goalProjection(g, base.map, today());
  const changes = Object.keys(p.cuts).map((id) => ({ c: wb.categories.find((x) => x.id === id), to: p.revised.get(id) })).filter((x) => x.c);
  return { title: 'Apply these targets to your budget?', sub: 'Revised targets are ' + esc(base.label) + ' minus your cuts.',
    body: '<div class="tbl-wrap"><table class="ws"><thead><tr><th scope="col">Category</th><th scope="col" class="num">Plan now</th><th scope="col" class="num">New plan</th></tr></thead><tbody>' +
      changes.map((x) => '<tr><td class="calc">' + esc(x.c.name) + '</td><td class="calc num">' + (x.c.planned != null ? money0(x.c.planned) : 'none') + '</td><td class="calc num strong">' + money0(x.to) + '</td></tr>').join('') + '</tbody></table></div>' +
      sline('', 'Only these ' + plural(changes.length, 'category', 'categories') + ' change. You can undo this.'),
    foot: '<button class="btn sec" data-act="close-dialog">Cancel</button><button class="btn" data-act="goal-apply-confirm">Update my budget</button>' };
};
ACT['goal-apply-confirm'] = () => {
  const g = wb.goals.find((x) => x.id === ui.dialog.id);
  if (!g) return;
  const p = E.goalProjection(g, goalBaseline(g).map, today());
  closeDialog();
  mutate('applied goal cuts to the budget', () => { Object.keys(p.cuts).forEach((id) => { const c = wb.categories.find((x) => x.id === id); if (c) c.planned = p.revised.get(id); }); g.appliedAt = new Date().toISOString(); });
  toast('Budget updated for ' + plural(Object.keys(p.cuts).length, 'category', 'categories') + '.', { actions: [{ label: 'Undo', act: 'undo' }, { label: 'Open Budget', act: 'tab', data: { tab: 'budget' } }] });
};

/* =================== Categories, accounts, rules =================== */
ACT['cat-add'] = () => openDialog('cat-add', {});
DIALOGS['cat-add'] = () => ({ title: 'Add a category', body: '<label class="field">Name<input class="input" id="c-name" data-autofocus placeholder="e.g. Kids’ activities"></label><label class="field">Bucket<select class="input" id="c-kind">' + kindOptions('discretionary') + '</select></label>' +
  '<div class="lines small">' + E.SPENDING.map((k) => sline('', '<strong>' + esc(KIND[k]) + '</strong>: ' + esc(E.KIND_HELP[k]))).join('') + '</div>',
  foot: '<button class="btn sec" data-act="close-dialog">Cancel</button><button class="btn" data-act="cat-add-save">Add</button>' });
ACT['cat-add-save'] = () => {
  const name = (document.getElementById('c-name').value || '').trim(), kind = document.getElementById('c-kind').value;
  if (!name) { toast('Name the category.'); return; }
  if (wb.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) { toast('You already have a category with that name.'); return; }
  closeDialog();
  mutate('added the category ' + name, () => { wb.categories.push({ id: 'c-' + E.slug(name) + '-' + Date.now().toString(36).slice(-4), name: name.slice(0, 60), kind, bill: kind === 'committed', note: '', planned: null }); });
  toast('Added ' + name + ' to ' + KIND[kind] + '.');
};
DIALOGS.cats = () => {
  const counts = {}; wb.transactions.forEach((t) => { if (t.categoryId) counts[t.categoryId] = (counts[t.categoryId] || 0) + 1; });
  return { title: 'Categories and priorities', wide: true, sub: 'Each category belongs to one bucket. Changing a bucket changes it in every month.',
    body: '<div class="tbl-wrap"><table class="ws"><thead><tr><th scope="col">Name</th><th scope="col">Bucket</th><th scope="col" class="num">Rows</th><th scope="col"><span class="sr">Delete</span></th></tr></thead><tbody>' +
      wb.categories.map((c) => '<tr><td><input class="cell" data-edit="cat-name" data-id="' + esc(c.id) + '" value="' + esc(c.name) + '" aria-label="Category name"></td><td><select class="cell" data-edit="cat-kind" data-id="' + esc(c.id) + '" aria-label="Bucket for ' + esc(c.name) + '">' + kindOptions(c.kind) + '</select></td><td class="calc num">' + (counts[c.id] || 0) + '</td><td><button class="rowx" data-act="cat-delete" data-id="' + esc(c.id) + '" aria-label="Delete ' + esc(c.name) + '">×</button></td></tr>').join('') + '</tbody></table></div>',
    foot: '<button class="btn sec" data-act="cat-add">Add a category</button><button class="btn" data-act="close-dialog">Done</button>' };
};
EDIT['cat-name'] = (el) => { const c = wb.categories.find((x) => x.id === el.dataset.id); const v = el.value.trim(); if (!c || !v || v === c.name) { if (c) el.value = c.name; return; } mutate('renamed a category', () => { c.name = v.slice(0, 60); }, { render: false }); render(); };
ACT['cat-delete'] = (el) => openDialog('cat-delete', { id: el.dataset.id });
DIALOGS['cat-delete'] = (d) => {
  const c = wb.categories.find((x) => x.id === d.id);
  const n = wb.transactions.filter((t) => t.categoryId === d.id).length;
  const others = wb.categories.filter((x) => x.id !== d.id);
  return { title: 'Delete ' + esc(c ? c.name : 'category') + '?', body: (n ? '<p>' + plural(n, 'row') + ' use this category. Where should they go?</p><label class="field">Move them to<select class="input" id="cd-to"><option value="">Not sorted</option>' + others.map((x) => '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>').join('') + '</select></label>' : '<p>No rows use it.</p>') +
    sline('', 'Rules that point to it move along too. Its planned amount is removed. You can undo this.'),
    foot: '<button class="btn sec" data-act="open-dlg" data-dlg="cats">Back</button><button class="btn danger" data-act="cat-delete-confirm">Delete</button>' };
};
ACT['cat-delete-confirm'] = () => {
  const id = ui.dialog.id, to = (document.getElementById('cd-to') || {}).value || null;
  const c = wb.categories.find((x) => x.id === id);
  if (wb.categories.filter((x) => x.kind === (c && c.kind)).length <= 1 && c && ['transfer', 'income', 'savings'].includes(c.kind)) { toast('Keep at least one ' + KIND[c.kind] + ' category.'); return; }
  mutate('deleted the category ' + (c ? c.name : ''), () => {
    wb.transactions.forEach((t) => { if (t.categoryId === id) Object.assign(t, { categoryId: to, catSource: to ? 'user' : null, priority: null }); if (t.suggestId === id) t.suggestId = null; });
    wb.rules = to ? wb.rules.map((r) => (r.categoryId === id ? Object.assign(r, { categoryId: to }) : r)) : wb.rules.filter((r) => r.categoryId !== id);
    wb.categories = wb.categories.filter((x) => x.id !== id);
    (wb.goals || []).forEach((g) => { delete g.cuts[id]; });
  }, { recheck: true });
  openDialog('cats', {});
};
DIALOGS.accounts = () => {
  const counts = {}; wb.transactions.forEach((t) => { counts[t.accountId] = (counts[t.accountId] || 0) + 1; });
  return { title: 'Accounts', sub: 'The type matters: payments into a credit card or savings account are recognized as transfers, not spending.',
    body: '<div class="tbl-wrap"><table class="ws"><thead><tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col" class="num">Rows</th><th scope="col"><span class="sr">Delete</span></th></tr></thead><tbody>' +
      wb.accounts.map((a) => '<tr><td><input class="cell" data-edit="acct-name" data-id="' + esc(a.id) + '" value="' + esc(a.name) + '" aria-label="Account name"></td><td><select class="cell" data-edit="acct-type" data-id="' + esc(a.id) + '" aria-label="Type">' + Object.entries(E.ACCOUNT_TYPES).map(([k, v]) => '<option value="' + k + '"' + (a.type === k ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></td><td class="calc num">' + (counts[a.id] || 0) + '</td><td>' + (counts[a.id] || wb.accounts.length < 2 ? '' : '<button class="rowx" data-act="acct-delete" data-id="' + esc(a.id) + '" aria-label="Delete ' + esc(a.name) + '">×</button>') + '</td></tr>').join('') + '</tbody></table></div>' +
      '<div class="form2"><label class="field">New account<input class="input" id="a-name" placeholder="e.g. Visa card"></label><label class="field">Type<select class="input" id="a-type">' + Object.entries(E.ACCOUNT_TYPES).map(([k, v]) => '<option value="' + k + '">' + v + '</option>').join('') + '</select></label></div>' +
      '<p class="small muted">An account with rows can’t be deleted. Delete or move its rows first.</p>',
    foot: '<button class="btn sec" data-act="acct-add">Add account</button><button class="btn" data-act="close-dialog">Done</button>' };
};
EDIT['acct-name'] = (el) => { const a = wb.accounts.find((x) => x.id === el.dataset.id); const v = el.value.trim(); if (a && v && v !== a.name) mutate('renamed an account', () => { a.name = v.slice(0, 60); }); };
EDIT['acct-type'] = (el) => { const a = wb.accounts.find((x) => x.id === el.dataset.id); if (a) { mutate('changed an account type', () => { a.type = el.value; }, { recheck: true }); rerenderDialog(); } };
ACT['acct-add'] = () => { const n = (document.getElementById('a-name').value || '').trim(); const ty = document.getElementById('a-type').value; if (!n) { toast('Name the account.'); return; } mutate('added an account', () => { wb.accounts.push({ id: 'acct-' + E.slug(n) + '-' + Date.now().toString(36), name: n.slice(0, 60), type: ty }); }); rerenderDialog(); };
ACT['acct-delete'] = (el) => { mutate('deleted an account', () => { wb.accounts = wb.accounts.filter((a) => a.id !== el.dataset.id); }); rerenderDialog(); };
DIALOGS.rules = () => ({ title: 'Merchant rules', wide: true, sub: 'A rule sorts every transaction whose description contains its words. Your own rules always win; rows you sorted by hand are never changed by a rule.',
  body: (wb.rules.length ? '<div class="tbl-wrap"><table class="ws"><thead><tr><th scope="col">When the description contains</th><th scope="col">Sort as</th><th scope="col">From</th><th scope="col"><span class="sr">Delete</span></th></tr></thead><tbody>' +
    wb.rules.slice().sort((a, b) => a.keyword.localeCompare(b.keyword)).map((r) => '<tr><td class="calc">' + esc(r.keyword) + '</td><td><select class="cell" data-edit="rule-cat" data-id="' + esc(r.id) + '" aria-label="Category for ' + esc(r.keyword) + '">' + catOptions(r.categoryId).replace('<option value=""', '<option disabled value=""') + '</select></td><td class="calc small">' + (r.source === 'kapok' ? 'KAPOK Base' : 'You') + '</td><td><button class="rowx" data-act="rule-delete" data-id="' + esc(r.id) + '" aria-label="Delete rule ' + esc(r.keyword) + '">×</button></td></tr>').join('') + '</tbody></table></div>'
    : '<p class="muted">No rules yet. When you sort a row, KAPOK Lite offers to make a rule for that merchant.</p>') +
    '<div class="form2"><label class="field">New rule: description contains<input class="input" id="ru-k" placeholder="e.g. harris teeter"></label><label class="field">Sort as<select class="input" id="ru-c">' + catOptions('', { blank: 'Choose…' }) + '</select></label></div>' +
    '<p class="small muted">There is also a built-in list of about 900 well-known merchants (from KAPOK Base). It sorts what it recognizes, and only suggests when a name could mean more than one thing.</p>',
  foot: '<button class="btn sec" data-act="rule-add">Add rule</button><button class="btn" data-act="close-dialog">Done</button>' });
EDIT['rule-cat'] = (el) => { const r = wb.rules.find((x) => x.id === el.dataset.id); if (!r || !el.value) return; let n = []; mutate('changed a rule', () => { r.categoryId = el.value; n = E.applyRuleToExisting(wb, r, STARTER); }); rerenderDialog(); toast('Rule updated' + (n.length ? '; ' + plural(n.length, 'row') + ' re-sorted' : '') + '.'); };
ACT['rule-delete'] = (el) => { mutate('deleted a rule', () => { wb.rules = wb.rules.filter((r) => r.id !== el.dataset.id); }); rerenderDialog(); toast('Rule deleted. Rows it sorted keep their category.', { actions: [{ label: 'Undo', act: 'undo' }] }); };
ACT['rule-add'] = () => {
  const k = E.normText(document.getElementById('ru-k').value), c = document.getElementById('ru-c').value;
  if (!k || !c) { toast('Enter the words and choose a category.'); return; }
  let n = [];
  mutate('added a rule', () => { const ex = wb.rules.find((r) => r.keyword === k); const r = ex ? Object.assign(ex, { categoryId: c }) : { id: E.newId('r'), keyword: k, categoryId: c, source: 'user', createdAt: new Date().toISOString() }; if (!ex) wb.rules.push(r); n = E.applyRuleToExisting(wb, r, STARTER); });
  rerenderDialog(); toast('Rule added' + (n.length ? '; ' + plural(n.length, 'row') + ' sorted' : '') + '.');
};

/* =================== Sorting practice (from Three Bucket Budget) =================== */
const PRACTICE = [
  ['Rent', 125000, 'committed', 'Set by your lease and the same every month.'],
  ['Grocery store', 14218, 'adjustable', 'You need food, but the total changes with what you buy.'],
  ['Streaming service', 1549, 'discretionary', 'Nice to have. You could pause it next month and be fine. Predictable is not the same as necessary.'],
  ['Electric bill', 11840, 'adjustable', 'You need power, but the bill moves with the weather and how much you use.'],
  ['Car insurance', 9600, 'committed', 'Set by your policy and due whether money is tight or not.'],
  ['Drive-thru lunch', 2375, 'discretionary', 'Eating out is a choice. Groceries are the essential version.'],
  ['Gas for the car', 4820, 'adjustable', 'You need it to get to work, but how much you buy changes.'],
  ['Phone bill', 6500, 'committed', 'Your plan price is the same each month.'],
  ['Coffee shop', 685, 'discretionary', 'Small, but it adds up, and you could skip it.'],
  ['Car payment', 38900, 'committed', 'Set by your loan until it’s paid off.'],
  ['Prescription refill', 2500, 'adjustable', 'Needed, but the cost can change with the plan or pharmacy.'],
  ['Concert tickets', 12000, 'discretionary', 'A treat you choose. Fun, and optional.'],
  ['Daycare', 90000, 'committed', 'Set by an agreement, and rarely changed month to month.'],
  ['Laundry detergent and paper towels', 3200, 'adjustable', 'Household supplies are needed, but brands and amounts can change.'],
  ['Gym membership', 3900, 'discretionary', 'The same every month, but you could cancel it. Steady is not the same as essential.'],
  ['Water bill', 5800, 'adjustable', 'Needed, and it moves with how much you use.'],
];
ACT.practice = () => openDialog('practice', { i: 0, answers: [] });
DIALOGS.practice = (d) => {
  const done = d.i >= PRACTICE.length;
  const score = d.answers.filter((a, i) => a === PRACTICE[i][2]).length;
  if (done) return { title: 'Sorting practice', body: '<p class="strong">You sorted ' + score + ' of ' + PRACTICE.length + ' the same way most budgets would.</p><div class="lines">' + E.SPENDING.map((k) => sline('', '<strong>' + esc(KIND[k]) + '</strong>: ' + esc(E.KIND_HELP[k]))).join('') + '</div><p class="small muted">Two questions sort almost anything. Could you stop it next month without hurting your housing, health, job or a contract? If yes, it is Discretionary. If no: is it about the same amount every month, set by a bill or contract? If yes, Fixed essential; if no, Flexible essential.</p>',
    foot: '<button class="btn sec" data-act="practice">Start over</button><button class="btn" data-act="close-dialog">Done</button>' };
  const q = PRACTICE[d.i];
  const ans = d.answers[d.i];
  const opts = E.SPENDING.map((k) => '<button data-act="practice-pick" data-v="' + k + '" class="' + (ans ? (k === q[2] ? 'right' : k === ans ? 'wrong' : '') : '') + '"' + (ans ? ' disabled' : '') + '>' + esc(KIND[k]) + '</button>').join('');
  return { title: 'Which bucket?', sub: 'Optional practice · ' + (d.i + 1) + ' of ' + PRACTICE.length + ' · ' + score + ' right so far',
    body: '<div class="practice-q"><p style="font-size:20px"><strong>' + esc(q[0]) + '</strong> <span class="muted">' + money(q[1]) + '</span></p><div class="opts" role="group" aria-label="Choose a bucket">' + opts + '</div>' +
      (ans ? sline(ans === q[2] ? 'ok' : 'warn', (ans === q[2] ? 'Right. ' : 'Most budgets put this in ' + esc(KIND[q[2]]) + '. ') + esc(q[3])) : '') + '</div>',
    foot: '<button class="btn sec" data-act="close-dialog">Close</button>' + (ans ? '<button class="btn" data-act="practice-next" data-autofocus>' + (d.i + 1 < PRACTICE.length ? 'Next' : 'See results') + '</button>' : '') };
};
ACT['practice-pick'] = (el) => { ui.dialog.answers[ui.dialog.i] = el.dataset.v; renderDialog(); const n = document.querySelector('[data-act="practice-next"]'); if (n) n.focus(); };
ACT['practice-next'] = () => { ui.dialog.i++; renderDialog(); focusDialog(); };
