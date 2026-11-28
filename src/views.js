/* KAPOK Lite — the six worksheets. */

/* =================== Overview =================== */
const amt = (c) => (c != null && c % 100 === 0 ? money0(c) : money(c));
function overviewData() {
  const t = today(), key = ui.month;
  const cov = E.coverage(wb, t);
  const mi = E.monthInfo(key, cov, t);
  const s = E.monthSummary(wb, key);
  const plan = E.planTotals(wb);
  const bills = E.billsForMonth(wb, key, t, cov);
  return { t, key, cov, mi, s, plan, bills };
}
/** Warnings that change how the figures should be read. Shown, briefly, above the figures. */
function headsUp(key, s, cov, mi) {
  const lines = [];
  if (cov.through && cov.daysSince > 7) lines.push(sline(cov.daysSince > 14 ? 'bad' : 'warn', 'Your data stops on ' + fmtDate(cov.through) + ' (' + agoDays(cov.daysSince) + '). Anything after that is missing. <button class="linkbtn" data-act="open-import">Import a newer file</button>'));
  lines.push(...accountBehindLines(cov));
  if (mi.status === 'partial' && !mi.inProgress) lines.push(sline('warn', 'Only part of ' + fmtMonth(key) + ' is in your data, so its totals run low.'));
  if (s.counts.cardPaymentsOneLeg && !wb.accounts.some((a) => a.type === 'credit')) lines.push(sline('warn', 'You paid a credit card ' + money0(s.cardPayments) + ', but the card’s purchases aren’t imported, so that spending is missing. <button class="linkbtn" data-act="open-import">Import the card file</button>'));
  if (!storageOk) lines.push(sline('bad', 'This browser isn’t saving changes. <button class="linkbtn" data-act="backup">Save a backup file</button>'));
  if (wb.kind === 'personal' && wb.transactions.length && !wb.settings.lastBackupAt) lines.push(sline('warn', 'Your workbook lives only in this browser and has never been backed up. <button class="linkbtn" data-act="backup">Save a backup file</button>'));
  return lines.length ? '<div class="heads" role="status">' + lines.join('') + '</div>' : '';
}
function kpi(label, value, sub, o) {
  const opts = o || {};
  return '<div class="kpi"><span class="l">' + label + '</span><span class="v' + (opts.neg ? ' neg' : '') + '">' + value + '</span>' + (sub ? '<span class="s' + (opts.warn ? ' warn' : '') + '">' + sub + '</span>' : '') + '</div>';
}
function occLabel(o) {
  const d = fmtDay(o.date);
  if (o.state === 'not-seen') return { text: 'Expected ' + fmtDate(o.date) + ' · not seen yet', warn: true };
  if (o.state === 'not-in-data') return { text: 'Expected ' + fmtDate(o.date) + ' · not in your data yet', warn: false };
  if (o.state === 'due') return { text: d + ' · due about now', warn: false };
  return { text: d + ' · ' + (o.source === 'manual' ? 'Scheduled' : 'Estimated'), warn: false };
}
function billTileClass(categoryId) { const k = (cats().get(categoryId) || {}).kind; return k === 'adjustable' ? ' gold' : k === 'discretionary' ? ' blue' : ''; }
function upcomingRow(o, showState) {
  const lab = occLabel(o);
  return '<button class="urow" data-act="open-bill" data-id="' + esc(o.billId) + '"><span class="tile' + (lab.warn ? ' warn' : billTileClass(o.categoryId)) + '">' + (lab.warn ? ICON.alert : ICON.cal) + '</span>' +
    '<span style="min-width:0"><span class="t">' + esc(o.name) + '</span><span class="sub' + (lab.warn ? ' warn' : '') + '">' + esc(lab.text) + (o.status !== 'confirmed' ? ' · not confirmed' : '') + '</span></span>' +
    '<span class="amt">' + amt(o.expectedCents) + '</span></button>';
}
VIEWS.overview = function () {
  const { t, key, cov, mi, s, plan, bills } = overviewData();
  const discLeft = plan.discretionary - s.discretionary;
  const unpaid = bills.occurrences.filter((o) => !o.txnId).sort((a, b) => (a.date < b.date ? -1 : 1));
  let html = '<div class="narrow">' + pageHead({ kicker: 'Overview', title: fmtMonth(key), period: 'month', cap: mi.inProgress ? '' : esc(monthStatusText(mi, cov)) }) + headsUp(key, s, cov, mi);
  // Four figures that answer the main questions.
  html += '<div class="kpis">' +
    kpi('Income received', money0(s.income), plan.income ? 'Planned ' + money0(plan.income) : 'No income plan yet') +
    kpi('Total spending', money0(s.spent), s.unsortedOut ? 'Includes ' + money0(s.unsortedOut) + ' not sorted' : plan.spending ? 'Planned ' + money0(plan.spending) : '', { warn: !!s.unsortedOut }) +
    kpi('Bills remaining', money0(bills.remaining), unpaid.length ? 'Estimated · ' + plural(unpaid.length, 'payment') : 'None left this month') +
    kpi('Discretionary left', plan.discretionary ? money0(discLeft) : '—', plan.discretionary ? (discLeft < 0 ? 'Over a ' : 'Of a ') + money0(plan.discretionary) + ' plan' : 'No plan yet', { neg: plan.discretionary && discLeft < 0 }) +
    '</div>';
  // Buckets and upcoming bills.
  html += '<div class="cols"><section class="card" aria-labelledby="ov-bk"><div class="card-h"><h2 id="ov-bk">Your three buckets</h2><button class="textlink" data-act="tab" data-tab="budget">Budget</button></div><div>';
  for (const k of E.SPENDING) {
    const a = s[k], p = plan[k];
    const w = p > 0 ? Math.min(100, Math.max(0, (a * 100) / p)) : a > 0 ? 100 : 0;
    const over = p > 0 && a > p;
    html += '<div class="bk"><div class="bk-top"><span class="n">' + esc(KIND[k]) + '</span><span class="a">' + money0(a) + '</span></div>' +
      '<div class="bar' + (over ? ' over' : '') + '" role="img" aria-label="' + esc(KIND[k]) + ': ' + money0(a) + ' spent of ' + money0(p) + ' planned"><i class="c-' + k + '" style="width:' + w.toFixed(1) + '%"></i></div>' +
      '<div class="bk-bot"><span>' + (p ? money0(p) + ' planned' : 'No plan') + '</span><span class="' + (over ? 'neg' : '') + '">' + (p ? (over ? money0(a - p) + ' over plan' : money0(p - a) + ' remaining') : '') + '</span></div></div>';
  }
  html += '</div>' + (s.unsortedOut ? '<p class="bk-warn">' + money0(s.unsortedOut) + ' of spending still needs sorting. <button class="linkbtn" data-act="goto" data-tab="transactions" data-show="review" data-scope="month">Sort ' + plural(s.counts.unsorted, 'row') + '</button></p>'
    : !plan.spending ? '<p class="bk-warn">No plan yet. <button class="linkbtn" data-act="tab" data-tab="budget">Set planned amounts</button></p>' : '') + '</section>';
  html += '<section class="card" aria-labelledby="ov-ub"><div class="card-h"><h2 id="ov-ub">Upcoming bills</h2><button class="textlink" data-act="tab" data-tab="bills">View all</button></div>';
  let rows = unpaid;
  let laterNote = '';
  if (!rows.length && key === E.monthKey(t)) { rows = bills.upcoming.filter((o) => o.date > E.monthEnd(key)).slice(0, 3); if (rows.length) laterNote = '<p class="note" style="padding:4px 20px 0">Nothing left in ' + esc(fmtMon(key)) + '. Next up:</p>'; }
  html += laterNote + (rows.length ? '<div class="list">' + rows.slice(0, 4).map((o) => upcomingRow(o, false)).join('') + '</div>' + (rows.length > 4 ? '<div class="card-b" style="padding-top:4px"><button class="textlink" data-act="tab" data-tab="bills">' + (rows.length - 4) + ' more in Bills</button></div>' : '')
    : '<div class="empty">No bills expected' + (mi.status === 'future' ? ' yet' : ' for the rest of ' + esc(fmtMon(key))) + '.</div>') +
    (bills.occurrences.length ? '<p class="note" style="padding:10px 20px 18px;border-top:1px solid var(--line)">Paid ' + money0(bills.paid) + ' of ' + money0(bills.expected) + ' expected this month' + (bills.unconfirmed ? ', including bills you haven’t confirmed' : '') + '. Dates are estimates, not due dates.</p>' : '') + '</section></div>';
  // Recent transactions.
  const recent = wb.transactions.filter((x) => E.isActive(x) && x.date <= E.monthEnd(key)).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, 6);
  const cm = cats();
  html += '<section class="card" style="margin-top:16px" aria-labelledby="ov-r"><div class="card-h"><h2 id="ov-r">Recent transactions</h2><button class="textlink" data-act="tab" data-tab="transactions">View all</button></div>' +
    (recent.length ? '<div class="list">' + recent.map((x) => {
      const k = E.kindOf(x, cm);
      const label = catName(x.categoryId) || (x.suggestId ? 'Suggested: ' + catName(x.suggestId) : '');
      return '<div class="txrow"><span class="t" title="' + esc(x.description) + '">' + esc(E.displayMerchant(x.description)) + '</span><span class="amt ' + (x.amountCents > 0 ? 'pos' : '') + '">' + signed(x.amountCents) + '</span>' +
        '<span class="sub">' + (E.SPENDING.includes(k) ? dotk(k) : '') + (label ? esc(label) : '<span class="tag warn">Not sorted</span>') + ' · ' + esc(fmtDate(x.date)) + (x.pending ? ' · pending' : '') + '</span></div>';
    }).join('') + '</div>' : '<div class="empty"><p>No transactions yet. Import your bank’s CSV file or add one by hand.</p></div>') +
    '<div class="foot"><span>Add more by importing a bank file or typing a row.</span><span class="tools"><button class="btn sec sm" data-act="add-row-dialog">Add a transaction</button><button class="btn sm" data-act="open-import">Import a bank file</button></span></div></section>';
  // Secondary detail, on request.
  const projected = mi.status === 'complete' || (mi.status === 'partial' && !mi.inProgress) ? null : s.spent + bills.remaining;
  const leftInPlan = plan.spending - s.spent;
  html += xp('ov-more', 'More about ' + fmtMonth(key),
    '<dl class="kv">' +
    '<dt>Planned spending</dt><dd>' + money(plan.spending) + '</dd>' +
    '<dt>Left in plan (all three buckets)</dt><dd class="' + (leftInPlan < 0 ? 'neg' : '') + '">' + (plan.spending ? money(leftInPlan) : '—') + '</dd>' +
    (projected != null ? '<dt>Projected spending: spent plus bills still expected</dt><dd>' + money(projected) + '</dd>' : '') +
    '<dt>Income minus spending' + (mi.inProgress ? ' so far' : '') + '</dt><dd class="' + (s.leftAfterSpending < 0 ? 'neg' : '') + '">' + money(s.leftAfterSpending) + '</dd>' +
    '<dt>Moved to savings</dt><dd>' + money(s.savings) + (plan.savings ? ' of ' + money0(plan.savings) : '') + '</dd>' +
    (s.refunds ? '<dt>Refunds (already taken off spending)</dt><dd>' + money(s.refunds) + '</dd>' : '') +
    '<dt>Transfers and card payments (not spending)</dt><dd>' + money(s.transferOut) + '</dd></dl>' +
    '<div class="lines" style="margin-top:16px">' +
    sline('', '“Left” figures are what remains of your plan. They are not your bank balance and not money that is safe to spend.') +
    (projected != null ? sline('', 'Projected spending doesn’t include everyday spending still to come. A bill already paid is never counted again.') : '') +
    (s.counts.pending ? sline('', plural(s.counts.pending, 'purchase') + ' still pending at the bank. ' + (s.counts.pending === 1 ? 'It counts' : 'They count') + ', but the amount can change when it posts.') : '') +
    (wb.kind === 'personal' && wb.settings.lastBackupAt ? sline('', 'Last backup: ' + fmtDateY(wb.settings.lastBackupAt.slice(0, 10)) + '. <button class="linkbtn" data-act="backup">Back up again</button>') : '') +
    (wb.kind !== 'personal' ? sline('info', 'This is a fictional sample household. Nothing here is saved. <button class="linkbtn" data-act="switch" data-to="personal">Go to my workbook</button>') : '') +
    '</div>');
  html += xp('ov-look', 'Where you could spend less', '<div class="lines">' + whereToLook(key, s, cov, t, bills).join('') + '</div>');
  return html + '</div>';
};
function whereToLook(key, s, cov, t, bills) {
  const months3 = E.recentCompleteMonths(cov, t, 3);
  const avgs = E.categoryAverages(E.categoryMonthTable(wb), months3);
  const items = [];
  const over = wb.categories.filter((c) => E.SPENDING.includes(c.kind) && c.planned > 0 && (s.byCategory.get(c.id) || 0) > c.planned)
    .map((c) => ({ c, by: (s.byCategory.get(c.id) || 0) - c.planned })).sort((a, b) => b.by - a.by).slice(0, 2);
  over.forEach((o) => items.push(sline('warn', '<strong>' + esc(o.c.name) + '</strong> is ' + money0(o.by) + ' over plan (' + money0(s.byCategory.get(o.c.id)) + ' of ' + money0(o.c.planned) + ').')));
  const biggest = wb.categories.filter((c) => c.kind === 'discretionary' && (avgs.get(c.id) || 0) > 0).sort((a, b) => avgs.get(b.id) - avgs.get(a.id)).slice(0, 3);
  if (biggest.length) items.push(sline('info', 'Largest discretionary costs (' + months3.length + '-month average): ' + biggest.map((c) => esc(c.name) + ' ' + money0(avgs.get(c.id)) + '/mo').join(', ') + '. These are the easiest to cut. <button class="linkbtn" data-act="tab" data-tab="goals">Try a cut in Goals</button>'));
  const subs = bills.live.filter((b) => (cats().get(b.categoryId) || {}).kind === 'discretionary');
  if (subs.length) items.push(sline('info', 'Discretionary bills: ' + subs.map((b) => esc(b.name)).join(', ') + ', about ' + money0(E.sum(subs.map((b) => E.monthlyEquivalent(b.amountCents, b.cadence)))) + ' a month. Predictable, but optional.'));
  const flex = wb.categories.filter((c) => c.kind === 'adjustable' && (avgs.get(c.id) || 0) > 0).sort((a, b) => avgs.get(b.id) - avgs.get(a.id))[0];
  if (flex && items.length < 4) items.push(sline('', 'Largest flexible essential: ' + esc(flex.name) + ' at ' + money0(avgs.get(flex.id)) + ' a month. Needed, but small changes add up.'));
  if (!items.length) items.push(sline('', months3.length ? 'Nothing stands out yet.' : 'After a full month of transactions, this shows where your money goes and what is easiest to cut.'));
  return items.slice(0, 4);
}

/* =================== Transactions =================== */
const SRC_TAG = { auto: ['auto', 'Sorted by the built-in merchant list. Change it if it’s wrong.'], rule: ['rule', 'Sorted by one of your rules.'], refund: ['refund', 'Money back from a merchant you’ve sorted before: it lowers that category.'],
  transfer: ['transfer ↔', 'Matched with the other side of a transfer between your accounts. Not spending.'], kapok: ['from KAPOK', 'Category from your KAPOK Base backup.'], csv: ['bank', 'Category from the bank file’s category column.'], user: ['', ''] };
function txnRows() {
  const f = ui.txn, cm = cats();
  const q = f.q.trim().toLowerCase();
  let rows = wb.transactions.filter((x) => E.isActive(x) && (f.scope === 'all' || x.date.slice(0, 7) === ui.month));
  if (f.cat) rows = rows.filter((x) => (f.cat === '__none' ? !x.categoryId : x.categoryId === f.cat));
  if (f.prio) rows = rows.filter((x) => E.kindOf(x, cm) === f.prio);
  if (f.acct) rows = rows.filter((x) => x.accountId === f.acct);
  if (f.show === 'review') rows = rows.filter((x) => !x.categoryId);
  if (f.show === 'suggested') rows = rows.filter((x) => !x.categoryId && x.suggestId);
  if (f.show === 'pending') rows = rows.filter((x) => x.pending);
  if (f.show === 'auto') rows = rows.filter((x) => x.catSource === 'auto' || x.catSource === 'refund');
  if (q) rows = rows.filter((x) => (x.description + ' ' + (x.notes || '') + ' ' + catName(x.categoryId) + ' ' + (Math.abs(x.amountCents) / 100).toFixed(2) + ' ' + acctName(x.accountId)).toLowerCase().includes(q));
  const k = f.sort.k, dir = f.sort.dir;
  const val = (x) => (k === 'amount' ? x.amountCents : k === 'desc' ? x.description.toLowerCase() : k === 'cat' ? catName(x.categoryId).toLowerCase() || '~' : x.date + (x.createdAt || ''));
  rows.sort((a, b) => (val(a) < val(b) ? -dir : val(a) > val(b) ? dir : a.id < b.id ? dir : -dir));
  return rows;
}
VIEWS.transactions = function () {
  const f = ui.txn;
  const rows = txnRows();
  const shown = rows.slice(0, f.limit);
  const scopeLbl = f.scope === 'all' ? 'all months' : fmtMonth(ui.month);
  const suggestions = rows.filter((x) => !x.categoryId && x.suggestId).length;
  const unsortedAll = badgeCount();
  const extra = !!(f.cat || f.prio || f.acct);
  const filtersOpen = extra || !!ui.open['txn-filters'];
  let html = pageHead({ kicker: 'Transactions', title: fmtMonth(ui.month), period: 'month',
    cap: unsortedAll ? plural(unsortedAll, 'row') + ' still to sort. Unsorted rows are counted in spending, but not in a bucket.' : 'Every row is sorted.',
    tools: '<button class="btn" data-act="open-import">Import a bank file</button><button class="btn sec hide-m" data-act="open-paste">Paste rows</button><button class="btn sec show-m" data-act="add-row-dialog">Add</button>' });
  html += '<section class="card"><div class="toolbar" role="search">' +
    '<input class="input search" type="search" placeholder="Search description, notes, amount" aria-label="Search transactions" value="' + esc(f.q) + '" data-live="txn-q">' +
    '<div class="seg" role="group" aria-label="Which months"><button data-act="txn-scope" data-v="month" aria-pressed="' + (f.scope === 'month') + '">' + esc(fmtMon(ui.month)) + '</button><button data-act="txn-scope" data-v="all" aria-pressed="' + (f.scope === 'all') + '">All months</button></div>' +
    '<select class="input" data-edit="txn-show" aria-label="Show"><option value="all"' + (f.show === 'all' ? ' selected' : '') + '>All rows</option><option value="review"' + (f.show === 'review' ? ' selected' : '') + '>Not sorted</option><option value="suggested"' + (f.show === 'suggested' ? ' selected' : '') + '>Suggestions to confirm</option><option value="auto"' + (f.show === 'auto' ? ' selected' : '') + '>Sorted automatically</option><option value="pending"' + (f.show === 'pending' ? ' selected' : '') + '>Pending</option></select>' +
    '<button class="btn ghost sm" data-act="toggle-open" data-key="txn-filters" aria-expanded="' + filtersOpen + '">' + (extra ? 'Filters on' : 'More filters') + '</button>' +
    (f.q || extra || f.show !== 'all' ? '<button class="btn ghost sm" data-act="txn-clear">Clear</button>' : '') +
    '<span class="spacer"></span>' +
    (suggestions ? '<button class="btn sec sm" data-act="confirm-all-suggestions">Confirm ' + plural(suggestions, 'suggestion') + '</button>' : '') +
    '</div>' +
    (filtersOpen ? '<div class="filters">' +
      '<select class="input" data-edit="txn-cat" aria-label="Category filter"><option value="">Any category</option><option value="__none"' + (f.cat === '__none' ? ' selected' : '') + '>Not sorted</option>' + wb.categories.map((c) => '<option value="' + esc(c.id) + '"' + (f.cat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select>' +
      '<select class="input" data-edit="txn-prio" aria-label="Priority filter"><option value="">Any priority</option>' + E.KINDS.concat(['unsorted']).map((k) => '<option value="' + k + '"' + (f.prio === k ? ' selected' : '') + '>' + esc(KIND[k]) + '</option>').join('') + '</select>' +
      (wb.accounts.length > 1 ? '<select class="input" data-edit="txn-acct" aria-label="Account filter"><option value="">All accounts</option>' + wb.accounts.map((a) => '<option value="' + esc(a.id) + '"' + (f.acct === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select>' : '') + '</div>' : '');
  if (ui.narrow) html += mobileLedger(shown);
  else html += desktopLedger(shown, rows);
  const tin = E.sum(rows.filter((x) => x.amountCents > 0).map((x) => x.amountCents)), tout = E.sum(rows.filter((x) => x.amountCents < 0).map((x) => x.amountCents));
  html += '<div class="foot"><span>' + plural(rows.length, 'row') + ' in ' + esc(scopeLbl) + (rows.length > shown.length ? ', showing ' + shown.length : '') + ' · in ' + money(tin) + ' · out ' + money(-tout) + '</span>' +
    '<span class="tools">' + (rows.length > shown.length ? '<button class="btn sec sm" data-act="txn-more">Show ' + Math.min(150, rows.length - shown.length) + ' more</button>' : '') + '<button class="btn ghost sm" data-act="export-csv">Export CSV</button></span></div></section>';
  if (!wb.transactions.length) html += '<div class="empty"><p><strong>No transactions yet.</strong> Type a row at the top of the table, paste rows copied from a spreadsheet, or import a CSV file from your bank. You can also build a budget first.</p></div>';
  html += xp('txn-tips', 'How the ledger works', '<div class="lines">' +
    sline('', 'Type straight into any white cell. Grey cells are calculated. Enter saves a cell and moves down.') +
    sline('', 'Type a minus sign for money out (−42.10) or a plus sign for money in. Without a sign, a row keeps its direction.') +
    sline('', 'Refunds go in the same category as the purchase, so they lower that spending.') +
    sline('', 'Unsorted rows still count in Total spending. They just aren’t in a bucket until you sort them.') + '</div>');
  return html;
};
ACT['toggle-open'] = (el) => { const k = el.dataset.key; ui.open[k] = !(el.getAttribute('aria-expanded') === 'true'); render(); };
function desktopLedger(shown) {
  const f = ui.txn, cm = cats();
  const th = (k, label, cls) => '<th scope="col"' + (cls ? ' class="' + cls + '"' : '') + ' aria-sort="' + (f.sort.k === k ? (f.sort.dir > 0 ? 'ascending' : 'descending') : 'none') + '"><button data-act="txn-sort" data-k="' + k + '">' + label + (f.sort.k === k ? (f.sort.dir > 0 ? ' ▲' : ' ▼') : '') + '</button></th>';
  const defDate = ui.month === E.monthKey(today()) ? today() : ui.month < E.monthKey(today()) ? E.monthEnd(ui.month) : E.monthStart(ui.month);
  const nr = ui.txn.draft || {};
  let h = '<div class="tbl-wrap"><table class="ws ledger"><colgroup><col class="d"><col><col class="a"><col class="c"><col class="p"><col class="ac"><col class="n"><col class="s"><col class="x"></colgroup><thead><tr>' +
    th('date', 'Date') + th('desc', 'Merchant or description') + th('amount', 'Amount', 'num') + th('cat', 'Category') + '<th scope="col">Priority</th><th scope="col">Account</th><th scope="col">Notes</th><th scope="col">Status</th><th scope="col"><span class="sr">Delete</span></th></tr></thead><tbody>';
  // New row: always the first row, like the blank line at the top of a sheet.
  h += '<tr class="newrow"><td><input class="cell" type="date" data-fk="new:date" id="new-date" aria-label="New row date" value="' + esc(nr.date || defDate) + '"></td>' +
    '<td><input class="cell" type="text" data-fk="new:desc" id="new-desc" placeholder="Add a row: merchant or description" aria-label="New row description" value="' + esc(nr.desc || '') + '" data-enter="add-row"></td>' +
    '<td><div class="cellwrap"><select class="cell" style="max-width:48px;padding-right:4px" id="new-dir" aria-label="Money out or in" data-edit="new-dir"><option value="out"' + (ui.txn.newDir !== 'in' ? ' selected' : '') + '>−</option><option value="in"' + (ui.txn.newDir === 'in' ? ' selected' : '') + '>+</option></select>' +
    '<input class="cell amt" type="text" inputmode="decimal" data-fk="new:amount" id="new-amount" placeholder="0.00" aria-label="New row amount" value="' + esc(nr.amount || '') + '" data-enter="add-row"></div></td>' +
    '<td><select class="cell" id="new-cat" aria-label="New row category">' + catOptions(nr.cat || '', { blank: 'Category (optional)' }) + '</select></td><td class="calc small muted">from category</td>' +
    '<td><select class="cell" id="new-acct" aria-label="New row account">' + acctOptions(nr.acct || (ui.txn.acct || wb.accounts[0].id)) + '</select></td>' +
    '<td><input class="cell" type="text" id="new-notes" aria-label="New row notes" placeholder="Note" value="' + esc(nr.notes || '') + '" data-fk="new:notes" data-enter="add-row"></td>' +
    '<td colspan="2" style="padding:2px 4px"><button class="btn sm" data-act="add-row" style="width:100%">Add</button></td></tr>';
  for (const x of shown) {
    const k = E.kindOf(x, cm);
    const c = x.categoryId ? cm.get(x.categoryId) : null;
    const id = esc(x.id);
    const label = esc(x.description).slice(0, 40);
    const prio = c && E.SPENDING.includes(c.kind)
      ? '<select class="cell" data-edit="txn" data-f="priority" data-id="' + id + '" data-fk="' + id + ':priority" aria-label="Priority for ' + label + '">' + E.SPENDING.map((p) => '<option value="' + p + '"' + (k === p ? ' selected' : '') + '>' + esc(SHORT[p]) + (p === c.kind ? '' : ' (this row)') + '</option>').join('') + '</select>'
      : null;
    const sug = !x.categoryId && x.suggestId ? '<button class="sugg" data-act="confirm-suggestion" data-id="' + id + '" title="' + esc(x.suggestWhy || '') + '" aria-label="Confirm suggestion ' + esc(catName(x.suggestId)) + ' for ' + label + '">✓ ' + esc(catName(x.suggestId)) + '</button>' : '';
    const tag = SRC_TAG[x.catSource] || ['', ''];
    const st = [x.pending ? '<span class="tag warn" title="Still pending at the bank. The amount can change when it posts.">pending</span>' : '', tag[0] ? '<span class="tag" title="' + esc(tag[1]) + '">' + esc(tag[0]) + '</span>' : '',
      !x.categoryId ? '<span class="tag warn" title="' + esc(x.suggestWhy || 'Counted in Spent, but not in any priority until you sort it.') + '">' + (x.suggestId ? 'suggested' : 'not sorted') + '</span>' : '',
      x.amountCents > 0 && c && E.SPENDING.includes(c.kind) ? '<span class="tag good" title="Money back: lowers ' + esc(c.name) + '">refund</span>' : ''].filter(Boolean).join(' ');
    h += '<tr' + (x.pending ? ' class="pend"' : '') + '><td><input class="cell" type="date" data-edit="txn" data-f="date" data-id="' + id + '" data-fk="' + id + ':date" aria-label="Date for ' + label + '" value="' + esc(x.date) + '"></td>' +
      '<td><input class="cell" type="text" data-edit="txn" data-f="description" data-id="' + id + '" data-fk="' + id + ':description" aria-label="Description" value="' + esc(x.description) + '"></td>' +
      '<td><input class="cell amt ' + (x.amountCents > 0 ? 'in' : 'out') + '" type="text" inputmode="decimal" data-edit="txn" data-f="amount" data-id="' + id + '" data-fk="' + id + ':amount" aria-label="Amount for ' + label + '" value="' + esc(amtCell(x.amountCents)) + '"></td>' +
      '<td><div class="cellwrap"><select class="cell' + (x.categoryId ? '' : ' unset') + '" data-edit="txn" data-f="category" data-id="' + id + '" data-fk="' + id + ':category" aria-label="Category for ' + label + '">' + catOptions(x.categoryId) + '</select>' + sug + '</div></td>' +
      (prio ? '<td>' + prio + '</td>' : '<td class="calc small">' + (k === 'unsorted' ? '<span class="muted">—</span>' : esc(SHORT[k])) + '</td>') +
      '<td><select class="cell" data-edit="txn" data-f="account" data-id="' + id + '" data-fk="' + id + ':account" aria-label="Account for ' + label + '">' + acctOptions(x.accountId) + '</select></td>' +
      '<td><input class="cell" type="text" data-edit="txn" data-f="notes" data-id="' + id + '" data-fk="' + id + ':notes" aria-label="Notes for ' + label + '" value="' + esc(x.notes || '') + '"></td>' +
      '<td class="st">' + st + '</td><td><button class="rowx" data-act="delete-row" data-id="' + id + '" aria-label="Delete ' + label + '" title="Delete row">×</button></td></tr>';
  }
  h += '</tbody></table></div>';
  if (!shown.length && wb.transactions.length) h += '<div class="empty"><p>Nothing matches these filters in ' + (ui.txn.scope === 'all' ? 'any month' : fmtMonth(ui.month)) + '.</p></div>';
  return h;
}
function mobileLedger(shown) {
  const cm = cats();
  if (!shown.length) return '<div class="empty"><p>' + (wb.transactions.length ? 'Nothing matches these filters.' : 'No transactions yet.') + '</p><button class="btn" data-act="add-row-dialog">Add a transaction</button></div>';
  let h = '<div class="mlist">', day = null;
  for (const x of shown) {
    if (x.date !== day) { day = x.date; h += '<div class="mday">' + esc(fmtDay(x.date)) + '</div>'; }
    const k = E.kindOf(x, cm);
    h += '<button class="mitem" data-act="edit-row" data-id="' + esc(x.id) + '"><span class="d">' + esc(x.description) + '</span><span class="a ' + (x.amountCents > 0 ? 'pos' : '') + '">' + signed(x.amountCents) + '</span>' +
      '<span class="s">' + esc(catName(x.categoryId) || (x.suggestId ? 'Suggested: ' + catName(x.suggestId) : 'Not sorted')) + ' · ' + esc(acctName(x.accountId)) + (x.pending ? ' · pending' : '') + '</span><span class="k">' + pill(k) + '</span></button>';
  }
  return h + '</div>';
}
EDIT['txn-q'] = (el) => { ui.txn.q = el.value; ui.txn.limit = 150; clearTimeout(EDIT._qt); EDIT._qt = setTimeout(() => { ui.focusKey = null; render(); const s = document.querySelector('[data-live="txn-q"]'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 180); };
EDIT['txn-show'] = (el) => { ui.txn.show = el.value; ui.txn.limit = 150; render(); };
EDIT['txn-cat'] = (el) => { ui.txn.cat = el.value; render(); };
EDIT['txn-prio'] = (el) => { ui.txn.prio = el.value; render(); };
EDIT['txn-acct'] = (el) => { ui.txn.acct = el.value; render(); };
EDIT['new-dir'] = (el) => { ui.txn.newDir = el.value; };
ACT['txn-scope'] = (el) => { ui.txn.scope = el.dataset.v; ui.txn.limit = 150; render(); };
ACT['txn-clear-all'] = () => { Object.assign(ui.txn, { q: '', cat: '', prio: '', acct: '', show: 'all', scope: 'all', limit: 150 }); render(); };
ACT['txn-clear'] = () => { Object.assign(ui.txn, { q: '', cat: '', prio: '', acct: '', show: 'all', limit: 150 }); render(); };
ACT['txn-more'] = () => { ui.txn.limit += 150; render(); };
ACT['txn-sort'] = (el) => { const k = el.dataset.k; ui.txn.sort = ui.txn.sort.k === k ? { k, dir: -ui.txn.sort.dir } : { k, dir: k === 'date' || k === 'amount' ? -1 : 1 }; render(); };

/** Parse an amount typed into a row. A leading sign decides the direction; no sign keeps the row's direction. */
function parseTypedAmount(text, prevCents) {
  const s = String(text || '').trim().replace(/−/g, '-');
  const c = E.toCents(s);
  if (!Number.isFinite(c)) return NaN;
  const explicit = /^[-+(]/.test(s) || /\)$/.test(s) || /\b(DR|CR)$/i.test(s);
  if (explicit) return c;
  return prevCents < 0 ? -Math.abs(c) : Math.abs(c);
}
EDIT.txn = (el) => {
  const t = wb.transactions.find((x) => x.id === el.dataset.id);
  if (!t) return;
  const f = el.dataset.f;
  if (f === 'date') {
    if (!E.isISO(el.value)) { toast('Enter a full date.'); el.value = t.date; return; }
    if (el.value === t.date) return;
    mutate('changed a date', () => { t.date = el.value; }, { recheck: true });
  } else if (f === 'description') {
    const v = el.value.trim();
    if (!v) { toast('A row needs a description.'); el.value = t.description; return; }
    if (v === t.description) return;
    mutate('changed a description', () => { t.description = v; });
  } else if (f === 'amount') {
    const c = parseTypedAmount(el.value, t.amountCents);
    if (!Number.isFinite(c)) { toast('Enter the amount as a number, like 42.10 or −42.10.'); el.value = amtCell(t.amountCents); return; }
    if (c === t.amountCents) { el.value = amtCell(t.amountCents); return; }
    mutate('changed an amount', () => { t.amountCents = c; }, { recheck: true });
  } else if (f === 'category') setCategory(t, el.value || null);
  else if (f === 'priority') {
    const c = cats().get(t.categoryId);
    const v = c && el.value !== c.kind ? el.value : null;
    mutate('changed a priority', () => { t.priority = v; });
    if (v) toast('Priority set on this row only: it now counts as ' + KIND[v] + '. The category still counts as ' + KIND[c.kind] + '.');
  } else if (f === 'account') mutate('moved a row to another account', () => { t.accountId = el.value; }, { recheck: true });
  else if (f === 'notes') { if ((t.notes || '') === el.value) return; mutate('changed a note', () => { t.notes = el.value.slice(0, 500); }); }
};
/** Sorting a row by hand. Afterwards, offer to make it a rule for that merchant. */
function setCategory(t, catId, quiet) {
  const before = t.categoryId;
  mutate(catId ? 'sorted a row' : 'unsorted a row', () => {
    Object.assign(t, { categoryId: catId, catSource: catId ? 'user' : null, suggestId: null, suggestWhy: null, priority: null });
    if (t.pairId && (!catId || (cats().get(catId) || {}).kind !== 'transfer')) {
      const other = wb.transactions.find((x) => x.id === t.pairId);
      t.pairId = null; t.transferKind = null;
      if (other) { other.pairId = null; if (other.catSource === 'transfer') Object.assign(other, { catSource: null, categoryId: null }); }
    }
  }, { recheck: true });
  if (!catId || quiet || before === catId) return;
  const keyword = E.ruleKeywordFor(t.description);
  if (!keyword) return;
  const existing = wb.rules.find((r) => r.keyword === keyword);
  if (existing && existing.categoryId === catId) return;
  const others = wb.transactions.filter((x) => E.isActive(x) && x.id !== t.id && x.catSource !== 'user' && E.matchRule(x.description, E.prepareRules([{ keyword, categoryId: catId }])) && x.categoryId !== catId).length;
  toast('Sorted as ' + catName(catId) + '. Always sort “' + E.titleCase(keyword) + '” this way' + (others ? ', including ' + plural(others, 'other row') : '') + '?', {
    kind: 'rule', replace: 'rule', actions: [{ label: 'Make it a rule', act: 'make-rule', primary: true, data: { keyword, cat: catId } }, { label: 'Just this row', act: 'noop' }],
  });
}
ACT.noop = () => {};
ACT['make-rule'] = (el) => {
  const { keyword, cat } = el.dataset;
  let changed = [];
  mutate('made a rule', () => {
    const ex = wb.rules.find((r) => r.keyword === keyword);
    const rule = ex ? Object.assign(ex, { categoryId: cat, source: 'user' }) : { id: E.newId('r'), keyword, categoryId: cat, source: 'user', createdAt: new Date().toISOString() };
    if (!ex) wb.rules.push(rule);
    changed = E.applyRuleToExisting(wb, rule, STARTER);
  });
  toast('Rule saved: “' + keyword + '” → ' + catName(cat) + '. ' + (changed.length ? plural(changed.length, 'other row') + ' updated. ' : '') + 'Rows you sorted by hand were left alone.', { actions: [{ label: 'Undo', act: 'undo' }] });
};
ACT['confirm-suggestion'] = (el) => { const t = wb.transactions.find((x) => x.id === el.dataset.id); if (t && t.suggestId) setCategory(t, t.suggestId); };
ACT['confirm-all-suggestions'] = () => {
  const rows = txnRows().filter((x) => !x.categoryId && x.suggestId);
  if (!rows.length) return;
  mutate('confirmed ' + plural(rows.length, 'suggestion'), () => rows.forEach((t) => Object.assign(t, { categoryId: t.suggestId, catSource: 'user', suggestId: null, suggestWhy: null })), { recheck: true });
  toast('Confirmed ' + plural(rows.length, 'suggestion') + '.', { actions: [{ label: 'Undo', act: 'undo' }] });
};
ACT['delete-row'] = (el) => {
  const t = wb.transactions.find((x) => x.id === el.dataset.id);
  if (!t) return;
  mutate('deleted a row', () => { wb.transactions = wb.transactions.filter((x) => x.id !== t.id); }, { recheck: true });
  if (ui.dialog) closeDialog();
  toast('Deleted “' + t.description + '” (' + signed(t.amountCents) + ').', { actions: [{ label: 'Undo', act: 'undo', primary: true }] });
};
ACT['add-row'] = () => {
  const date = (document.getElementById('new-date') || {}).value;
  const desc = ((document.getElementById('new-desc') || {}).value || '').trim();
  const amountText = (document.getElementById('new-amount') || {}).value;
  const dir = (document.getElementById('new-dir') || {}).value || 'out';
  const cat = (document.getElementById('new-cat') || {}).value || null;
  const acct = (document.getElementById('new-acct') || {}).value || wb.accounts[0].id;
  const notes = ((document.getElementById('new-notes') || {}).value || '').trim();
  ui.txn.draft = { date, desc, amount: amountText, cat, acct, notes };
  const r = addRow({ date, desc, amountText, dir, cat, acct, notes });
  if (r) { ui.txn.draft = null; ui.txn.newDir = 'out'; ui.focusKey = 'new:desc'; render(); }
};
/** Shared by the table's first row and the Add dialog. Returns the new row or null (with a message). */
function addRow(o) {
  if (!E.isISO(o.date)) { toast('Enter a date for the new row.'); return null; }
  if (!o.desc) { toast('Enter a merchant or description.'); return null; }
  const c = E.toCents(String(o.amountText || '').replace(/^[-+]/, ''));
  if (!Number.isFinite(c) || c === 0) { toast('Enter an amount, like 42.10.'); return null; }
  const s = String(o.amountText || '').trim();
  const cents = s.startsWith('-') || s.startsWith('−') ? -Math.abs(c) : s.startsWith('+') ? Math.abs(c) : o.dir === 'in' ? Math.abs(c) : -Math.abs(c);
  const t = { id: E.newId('t'), date: o.date, description: o.desc, amountCents: cents, accountId: o.acct, categoryId: null, catSource: null, suggestId: null, suggestWhy: null, priority: null, notes: o.notes || '', pending: false, pairId: null, source: 'manual', importId: null, createdAt: new Date().toISOString() };
  if (o.cat) Object.assign(t, { categoryId: o.cat, catSource: 'user' });
  else Object.assign(t, E.categorize(t, E.categorizeContext(wb, STARTER)));
  const twins = E.similarRows(wb, t);
  mutate('added a row', () => { wb.transactions.push(t); }, { recheck: true, render: false });
  if (twins.length) toast('Added. It looks like a row you already have: ' + fmtDate(twins[0].date) + ' · ' + twins[0].description + ' · ' + signed(twins[0].amountCents) + '.', { actions: [{ label: 'Undo the add', act: 'undo', primary: true }, { label: 'Keep both', act: 'noop' }] });
  else {
    const hidden = ui.tab === 'transactions' && !txnRows().some((x) => x.id === t.id);
    toast('Added ' + o.desc + ' (' + signed(cents) + ')' + (t.categoryId ? ' as ' + catName(t.categoryId) : t.suggestId ? '. Suggested: ' + catName(t.suggestId) : '. Not sorted yet') + '.' + (hidden ? ' Your filters hide it.' : ''), hidden ? { actions: [{ label: 'Clear filters', act: 'txn-clear-all' }] } : undefined);
  }
  return t;
}
ACT['export-csv'] = () => {
  const rows = txnRows().slice().sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!rows.length) { toast('No rows to export with these filters.'); return; }
  const name = 'kapok-lite-' + (wb.kind === 'personal' ? '' : 'sample-') + 'transactions-' + (ui.txn.scope === 'all' ? 'all' : ui.month) + '.csv';
  download(name, E.exportCSV(wb, rows), 'text/csv;charset=utf-8');
  toast('Exported ' + plural(rows.length, 'row') + ' to ' + name + '.');
};

/* =================== Bills =================== */
const STATE_TEXT = { paid: 'Paid', upcoming: 'Likely upcoming', due: 'Due about now', 'not-in-data': 'Not in your data yet', 'not-seen': 'Possibly overdue or not yet seen' };
const STATE_CLS = { paid: 'good', upcoming: '', due: 'warn', 'not-in-data': '', 'not-seen': 'warn' };
const regularity = (c) => (c >= 85 ? 'Very regular' : c >= 70 ? 'Fairly regular' : 'Somewhat regular');
VIEWS.bills = function () {
  const t = today(), key = ui.month, cov = E.coverage(wb, t);
  const mi = E.monthInfo(key, cov, t);
  const b = E.billsForMonth(wb, key, t, cov);
  const cm = cats();
  const mine = b.bills.filter((x) => x.status === 'confirmed').sort((a, c) => (a.source === 'manual') - (c.source === 'manual') || c.amountCents - a.amountCents);
  const sugg = b.bills.filter((x) => x.status === 'suggested').sort((a, c) => c.confidence - a.confidence);
  const dism = b.bills.filter((x) => x.status === 'dismissed');
  const occBy = new Map();
  b.occurrences.forEach((o) => { if (!occBy.has(o.billId)) occBy.set(o.billId, []); occBy.get(o.billId).push(o); });
  const paidOcc = b.occurrences.filter((o) => o.txnId);
  const unpaid = b.occurrences.filter((o) => !o.txnId).sort((a, c) => (a.date < c.date ? -1 : 1));
  let html = '<div class="narrow">' + pageHead({ kicker: 'Bills', title: fmtMonth(key), period: 'month', cap: mi.inProgress ? '' : esc(monthStatusText(mi, cov)), tools: '<button class="btn sec" data-act="bill-add">Add a bill</button>' });
  const heads = [];
  if (cov.through && cov.daysSince > 3) heads.push(sline(cov.daysSince > 10 ? 'warn' : '', 'Your data runs through ' + fmtDate(cov.through) + '. A bill expected after that shows “not in your data yet” rather than overdue.'));
  heads.push(...accountBehindLines(cov));
  if (heads.length) html += '<div class="heads" role="status">' + heads.join('') + '</div>';
  html += '<div class="kpis three">' +
    kpi('Expected bills', money0(b.expected), plural(b.occurrences.length, 'payment') + (b.unconfirmed ? ' · ' + b.unconfirmed + ' not confirmed' : ''), { warn: !!b.unconfirmed }) +
    kpi('Bills paid', money0(b.paid), plural(paidOcc.length, 'payment') + ' found') +
    kpi('Estimated remaining', money0(b.remaining), unpaid.length ? plural(unpaid.length, 'payment') + ' to go' : 'Nothing left') + '</div>';
  // Primary: what is still to pay.
  const later = key === E.monthKey(t) ? b.upcoming.filter((o) => o.date > E.monthEnd(key)).slice(0, 4) : [];
  html += '<section class="card" aria-labelledby="b-up"><div class="card-h"><h2 id="b-up">Upcoming</h2><span class="meta">Dates are estimates, not due dates</span></div>' +
    (unpaid.length ? '<div class="list">' + unpaid.map((o) => upcomingRow(o, true)).join('') + '</div>'
      : '<div class="empty">' + (b.occurrences.length ? 'Every bill expected in ' + esc(fmtMon(key)) + ' is paid.' : 'No bills expected in ' + esc(fmtMon(key)) + '.') + '</div>') +
    (later.length ? '<p class="note" style="padding:12px 20px 4px;border-top:1px solid var(--line)">After ' + esc(fmtMon(key)) + '</p><div class="list">' + later.map((o) => upcomingRow(o, false)).join('') + '</div>' : '') +
    (paidOcc.length ? '<details class="more" data-keep="b-paid"' + (ui.open['b-paid'] ? ' open' : '') + ' style="border-top:1px solid var(--line)"><summary>Paid in ' + esc(fmtMon(key)) + ' (' + paidOcc.length + ')</summary><div class="list">' +
      paidOcc.slice().sort((a, c) => (a.paidDate < c.paidDate ? -1 : 1)).map((o) => '<div class="li"><div style="min-width:0"><div class="t">' + esc(o.name) + '</div><div class="sub">Paid ' + esc(fmtDate(o.paidDate)) + (o.amountDiffers ? ' · amount differed from usual' : '') + '</div></div><div class="r strong">' + money(o.paidCents) + '</div></div>').join('') + '</div></details>' : '') + '</section>';
  // Suggestions to decide on.
  if (sugg.length) {
    html += '<section class="card" aria-labelledby="b-sg"><div class="card-h"><h2 id="b-sg">Found in your history</h2>' + (sugg.length > 1 ? '<button class="btn sec sm" data-act="bills-confirm-all">Confirm all ' + sugg.length + '</button>' : '') + '</div>' +
      '<p class="note" style="padding:0 20px 8px">These repeat like bills. They count as expected until you say they aren’t bills.</p><div class="list">' +
      sugg.map((x) => '<div class="li"><div style="min-width:0"><div class="t">' + esc(x.name) + '</div><div class="sub">' + money(x.amountCents) + ' ' + esc(E.CADENCES[x.cadence].label.toLowerCase()) + ' · ' + regularity(x.confidence).toLowerCase() + ' · found ' + x.occurrences + ' times</div></div>' +
        '<div class="decide"><button class="btn sm" data-act="bill-confirm" data-id="' + esc(x.id) + '">Confirm</button><button class="btn ghost sm" data-act="bill-dismiss" data-id="' + esc(x.id) + '">Not a bill</button></div></div>').join('') + '</div></section>';
  }
  // Every bill, one row per merchant; details on request.
  const all = mine.concat(sugg);
  const perMonth = E.sum(b.live.map((x) => E.monthlyEquivalent(x.amountCents, x.cadence)));
  html += '<section class="card" aria-labelledby="b-all"><div class="card-h"><h2 id="b-all">All bills</h2><span class="meta">About ' + money0(perMonth) + ' a month</span></div>' +
    (all.length ? '<div class="list">' + all.map((x) => billDetails(x, occBy.get(x.id) || [], cm, key)).join('') + '</div>'
      : '<div class="empty"><p>No bills yet. They appear here once your history shows a repeating payment, or you can add one.</p><button class="btn sec" data-act="bill-add">Add a bill</button></div>') + '</section>';
  if (b.unscheduled.length) html += xp('b-unsched', 'Fixed essentials without a schedule',
    '<p class="note" style="margin-bottom:6px">Not every fixed essential is a monthly bill. Yearly ones need a year of history, or a schedule from you.</p>' +
    '<div class="list" style="margin:0 -20px">' + b.unscheduled.map((u) => '<div class="li"><div style="min-width:0"><div class="t">' + esc(u.name) + '</div><div class="sub">' + esc(catName(u.categoryId)) + ' · last ' + fmtDateY(u.lastDate) + ' · ' + money(u.lastCents) + ' · ' + esc(u.reason) + '</div></div>' +
      '<div class="r"><button class="btn sec sm" data-act="bill-add" data-from="' + esc(u.key) + '">Schedule it</button></div></div>').join('') + '</div>', { meta: String(b.unscheduled.length) });
  if (dism.length) html += xp('b-dism', 'Not bills', '<div class="list" style="margin:0 -20px">' + dism.map((x) => '<div class="li"><div style="min-width:0"><div class="t">' + esc(x.name) + '</div><div class="sub">' + money(x.amountCents) + ' · ' + esc(E.CADENCES[x.cadence].label) + '</div></div><div class="r"><button class="btn ghost sm" data-act="bill-restore" data-id="' + esc(x.id) + '">Restore</button></div></div>').join('') + '</div>', { meta: String(dism.length) });
  html += xp('b-legend', 'What the statuses mean', '<div class="lines">' +
    sline('ok', '<strong>Paid</strong>: a matching payment is in your transactions for this cycle.') +
    sline('info', '<strong>Likely upcoming</strong>: the usual date hasn’t arrived.') +
    sline('', '<strong>Not in your data yet</strong>: the usual date has passed, but your downloaded data stops before it. Import a newer file to know.') +
    sline('warn', '<strong>Possibly overdue or not yet seen</strong>: your data covers the usual date and no payment matched. It may have been paid from an account you haven’t imported.') +
    sline('', '<strong>Scheduled</strong>: you added it, so its dates are yours, not estimates.') + '</div>');
  return html + '</div>';
};
function billDetails(x, occ, cm, key) {
  const c = cm.get(x.categoryId);
  let state;
  if (occ.length) {
    const paidN = occ.filter((o) => o.txnId).length, open = occ.filter((o) => !o.txnId);
    const warn = occ.some((o) => o.state === 'not-seen');
    state = occ.length > 1 ? { t: paidN + ' of ' + occ.length + ' paid', c: warn ? 'warn' : paidN === occ.length ? 'good' : '' }
      : occ[0].txnId ? { t: 'Paid ' + fmtDate(occ[0].paidDate), c: 'good' } : { t: STATE_TEXT[occ[0].state], c: STATE_CLS[occ[0].state] };
  } else state = { t: x.nextDate ? 'Next ' + fmtDate(x.nextDate) : 'Not due in ' + fmtMon(key), c: '' };
  const hist = (x.history || []).slice().reverse();
  const change = x.change ? (x.change.toCents > x.change.fromCents ? 'Up ' : 'Down ') + money(Math.abs(x.change.toCents - x.change.fromCents)) + ' since ' + fmtDate(x.change.since) : null;
  const open = !!ui.billOpen[x.id];
  const kind = c ? c.kind : '';
  return '<details class="bill" data-bill="' + esc(x.id) + '"' + (open ? ' open' : '') + '><summary>' +
    '<span class="tile' + (kind === 'adjustable' ? ' gold' : kind === 'discretionary' ? ' blue' : '') + '">' + ICON.cal + '</span>' +
    '<span style="min-width:0"><span class="t">' + esc(x.name) + '</span><span class="sub">' + esc(E.CADENCES[x.cadence].label) + (x.status === 'suggested' ? ' · suggested' : x.source === 'manual' ? ' · scheduled by you' : '') + (x.notSeenRecently ? ' · not seen lately' : '') + '</span></span>' +
    '<span class="amt">' + money(x.amountCents) + '<small class="tag ' + state.c + '">' + esc(state.t) + '</small></span></summary>' +
    '<div class="bill-detail"><dl class="kv">' +
    '<dt>Category</dt><dd>' + (c ? esc(c.name) + ' <span class="muted" style="font-weight:400">· ' + esc(KIND[c.kind]) + '</span>' : '<span class="tag warn">Not sorted</span>') + '</dd>' +
    '<dt>Typical amount</dt><dd>' + money(x.amountCents) + (x.amountSource === 'you' ? ' <span class="muted" style="font-weight:400">· set by you</span>' : x.rangeCents > 0 ? ' <span class="muted" style="font-weight:400">· varies ±' + money0(x.rangeCents) + '</span>' : '') + '</dd>' +
    '<dt>About per month</dt><dd>' + money(E.monthlyEquivalent(x.amountCents, x.cadence)) + '</dd>' +
    (x.lastDate ? '<dt>Last paid</dt><dd>' + fmtDateY(x.lastDate) + ' · ' + money(x.lastCents) + '</dd>' : '') +
    '<dt>Next</dt><dd>' + (x.nextDate ? fmtDateY(x.nextDate) + ' <span class="muted" style="font-weight:400">· ' + (x.dateSource === 'you' ? 'set by you' : 'estimated') + '</span>' : '—') + '</dd>' +
    (x.source !== 'manual' ? '<dt>How regular</dt><dd>' + regularity(x.confidence) + ' <span class="muted" style="font-weight:400">· found ' + x.occurrences + ' times</span></dd>' : '') +
    (change ? '<dt>Price change</dt><dd class="' + (x.change.toCents > x.change.fromCents ? 'neg' : 'pos') + '">' + esc(change) + '</dd>' : '') + '</dl>' +
    (hist.length ? '<div><div class="note" style="margin-bottom:6px">Payment history</div><div class="hist">' + hist.slice(0, 14).map((h) => '<span>' + fmtDateY(h.date) + ' <b>' + money(h.cents) + '</b></span>').join('') + '</div></div>' : '') +
    (x.matchKey ? '<p class="note">Matches transactions whose name starts with “' + esc(E.titleCase(x.matchKey)) + '”.</p>' : '') +
    '<div class="decide" style="justify-content:flex-start">' + (x.status === 'suggested' ? '<button class="btn sm" data-act="bill-confirm" data-id="' + esc(x.id) + '">Confirm</button>' : '') +
    '<button class="btn sec sm" data-act="bill-edit" data-id="' + esc(x.id) + '">Edit</button>' +
    (x.source !== 'manual' ? '<button class="btn ghost sm" data-act="bill-dismiss" data-id="' + esc(x.id) + '">Not a bill</button>' : '') + '</div></div></details>';
}
/** From an upcoming row: show that bill's details on the Bills sheet. */
ACT['open-bill'] = (el) => {
  const id = el.dataset.id;
  ui.billOpen[id] = true;
  if (ui.tab !== 'bills') go('bills'); else render();
  const d = document.querySelector('details.bill[data-bill="' + CSS.escape(id) + '"]');
  if (d) { d.open = true; const s = d.querySelector('summary'); d.scrollIntoView({ block: 'center' }); s.focus({ preventScroll: true }); }
};
function slimBill(b) { return { id: b.id, name: b.name, matchKey: b.matchKey, categoryId: b.categoryId, cadence: b.cadence, amountCents: b.amountCents, rangeCents: b.rangeCents || 0, anchorDate: b.anchorDate, anchorDay: b.anchorDay, nextDate: b.nextDate, lastDate: b.lastDate, lastCents: b.lastCents, accountId: b.accountId, confidence: b.confidence, occurrences: b.occurrences, billLike: b.billLike, source: b.source, dateSource: b.dateSource, history: [] }; }
function currentBills() { const t = today(); return E.billsForMonth(wb, ui.month, t, E.coverage(wb, t)); }
function decideBill(id, status, overrides) {
  const b = currentBills().bills.find((x) => x.id === id);
  const prev = wb.billDecisions.find((d) => d.id === id) || {};
  const next = { id, status, overrides: Object.assign({}, prev.overrides, overrides || {}) };
  if (prev.manual) next.manual = prev.manual; else if (b) next.snapshot = slimBill(b);
  wb.billDecisions = wb.billDecisions.filter((d) => d.id !== id).concat([next]);
}
ACT['bill-toggle'] = (el) => { ui.billOpen[el.dataset.id] = !ui.billOpen[el.dataset.id]; render(); };
ACT['bill-confirm'] = (el) => { mutate('confirmed a bill', () => decideBill(el.dataset.id, 'confirmed')); toast('Confirmed.'); };
ACT['bill-dismiss'] = (el) => { mutate('dismissed a bill', () => decideBill(el.dataset.id, 'dismissed')); toast('Marked “not a bill”. It no longer counts as expected. Restore it from Dismissed.', { actions: [{ label: 'Undo', act: 'undo' }] }); };
ACT['bill-restore'] = (el) => mutate('restored a bill', () => { wb.billDecisions = wb.billDecisions.filter((d) => d.id !== el.dataset.id); });
ACT['bills-confirm-all'] = () => { const s = currentBills().bills.filter((x) => x.status === 'suggested'); mutate('confirmed ' + plural(s.length, 'bill'), () => s.forEach((x) => decideBill(x.id, 'confirmed'))); toast('Confirmed ' + plural(s.length, 'bill') + '. Check the amounts.', { actions: [{ label: 'Undo', act: 'undo' }] }); };
ACT['bill-edit'] = (el) => openDialog('bill', { id: el.dataset.id, returnFocus: '[data-act="bill-edit"][data-id="' + el.dataset.id + '"]' });
ACT['bill-add'] = (el) => openDialog('bill', { id: null, fromKey: el.dataset.from || null });

/* =================== Budget =================== */
VIEWS.budget = function () {
  const t = today(), key = ui.month, cov = E.coverage(wb, t);
  const s = E.monthSummary(wb, key);
  const plan = E.planTotals(wb);
  const months3 = E.recentCompleteMonths(cov, t, 3);
  const avgs = E.categoryAverages(E.categoryMonthTable(wb), months3);
  const mi = E.monthInfo(key, cov, t);
  const emptyWithAvg = wb.categories.filter((c) => c.kind !== 'transfer' && c.planned == null && E.suggestPlan(c.kind, avgs.get(c.id)) != null).length;
  let html = pageHead({ kicker: 'Budget', title: fmtMonth(key), period: 'month', cap: 'Planned versus actual. Your plan is the same every month; type a plan into any white cell.',
    tools: '<button class="btn sec" data-act="budget-fill"' + (emptyWithAvg ? '' : ' disabled') + ' title="Only fills empty plans. Never replaces a number you typed.">Fill ' + (emptyWithAvg ? emptyWithAvg + ' empty ' : 'empty ') + 'plans from averages</button><button class="btn ghost" data-act="cat-add">Add a category</button>' });
  html += '<div class="toolrow"><div class="legend-cells" aria-hidden="true"><span><i class="e"></i>You can type here</span><span><i class="k"></i>Calculated</span></div><span class="spacer"></span><span class="note">' +
    (months3.length ? 'Avg = last ' + plural(months3.length, 'complete month') + ' (' + months3.slice().reverse().map(fmtMon).join(', ') + ')' : 'Averages appear after one complete month') + '</span></div>';
  const row = (c) => {
    const actual = c.kind === 'income' ? s.byCategory.get(c.id) || 0 : s.byCategory.get(c.id) || 0;
    const p = c.planned;
    const left = p != null ? p - actual : null;
    const used = p > 0 ? Math.round((actual * 100) / p) : null;
    const avg = avgs.get(c.id);
    const sug = E.suggestPlan(c.kind, avg);
    const isInc = c.kind === 'income';
    const over = !isInc && left != null && left < 0;
    const useBtn = sug != null && sug !== p ? '<button class="btn ghost sm" data-act="budget-use" data-id="' + esc(c.id) + '" data-v="' + sug + '" title="Set the plan to ' + money0(sug) + '"' + (p != null ? ' data-replace="1"' : '') + '>Use ' + money0(sug) + '</button>' : '';
    return '<tr><th scope="row" class="c rowhead" style="text-align:left;font-weight:500"' + (c.note ? ' title="' + esc(c.note) + '"' : '') + '>' + esc(c.name) + '</th>' +
      '<td class="hide-m">' + (E.SPENDING.includes(c.kind) ? '<select class="cell" data-edit="cat-kind" data-id="' + esc(c.id) + '" aria-label="Priority for ' + esc(c.name) + '">' + kindOptions(c.kind, E.SPENDING) + '</select>' : '<span class="small muted" style="padding:0 8px">' + esc(KIND[c.kind]) + '</span>') + '</td>' +
      '<td><input class="cell money" type="text" inputmode="decimal" data-edit="plan" data-id="' + esc(c.id) + '" data-fk="plan-' + esc(c.id) + ':plan" aria-label="Planned per month for ' + esc(c.name) + '" placeholder="—" value="' + (p != null ? esc(grouped(p)) : '') + '"></td>' +
      '<td class="calc num">' + money(actual) + '</td>' +
      '<td class="calc num ' + (over ? 'neg' : '') + '">' + (left == null ? '—' : isInc ? signed(actual - p) : money(left)) + '</td>' +
      '<td class="calc num hide-m">' + (used == null ? '—' : used + '%<span class="minimeter' + (over ? ' over' : '') + '" aria-hidden="true"><i style="width:' + Math.min(100, used) + '%"></i></span>') + '</td>' +
      '<td class="calc num hide-m">' + (avg != null && months3.length ? money0(avg) : '—') + '</td><td class="c hide-m">' + useBtn + '</td></tr>';
  };
  // Phone hides four columns; the colgroup must match the cells that are actually shown.
  const span = ui.narrow ? 4 : 8;
  const cg = ui.narrow ? '<colgroup><col class="nm"><col class="pl"><col class="ac"><col class="lf"></colgroup>' : '<colgroup><col class="nm"><col class="pr"><col class="pl"><col class="ac"><col class="lf"><col class="us"><col class="av"><col class="sg"></colgroup>';
  const head = (label) => cg + '<thead><tr><th scope="col">' + label + '</th><th scope="col" class="hide-m">Priority</th><th scope="col" class="num">Planned</th><th scope="col" class="num">Actual</th><th scope="col" class="num">' + (label === 'Income' ? 'Difference' : 'Left') + '</th><th scope="col" class="num hide-m">Used</th><th scope="col" class="num hide-m">Avg</th><th scope="col" class="hide-m"><span class="sr">Suggestion</span></th></tr></thead>';
  const sub = (label, planned, actual, inc) => '<tr class="sub"><td class="c">' + label + '</td><td class="calc hide-m"></td><td class="calc num">' + money(planned) + '</td><td class="calc num">' + money(actual) + '</td><td class="calc num ' + (!inc && planned - actual < 0 ? 'neg' : '') + '">' + (inc ? signed(actual - planned) : money(planned - actual)) + '</td><td class="calc num hide-m">' + (planned > 0 ? Math.round((actual * 100) / planned) + '%' : '—') + '</td><td class="calc hide-m"></td><td class="calc hide-m"></td></tr>';
  // Income
  const inc = wb.categories.filter((c) => c.kind === 'income');
  html += '<section class="card"><div class="card-h"><h2>Income</h2><span class="meta">' + money0(s.income) + ' of ' + money0(plan.income) + ' planned</span></div><div class="tbl-wrap" style="margin-top:8px"><table class="ws fixed budget">' + head('Income') + '<tbody>' + inc.map(row).join('') + sub('Total income', plan.income, s.income, true) +
    (s.unsortedIn ? '<tr><td class="c small muted" colspan="' + span + '">' + money(s.unsortedIn) + ' came in that isn’t sorted, so it isn’t counted as income. <button class="linkbtn" data-act="goto" data-tab="transactions" data-show="review" data-scope="month">Sort it</button></td></tr>' : '') + '</tbody></table></div></section>';
  // Spending by priority
  for (const k of E.SPENDING) {
    const list = wb.categories.filter((c) => c.kind === k);
    const rowSum = E.sum(list.map((c) => s.byCategory.get(c.id) || 0));
    const moved = s[k] - rowSum;
    html += '<section class="card"><div class="card-h"><h2>' + dotk(k) + esc(KIND[k]) + '</h2><span class="meta">' + money0(s[k]) + ' of ' + money0(plan[k]) + ' planned</span></div><p class="note" style="padding:0 20px 10px">' + esc(E.KIND_HELP[k]) + '</p><div class="tbl-wrap"><table class="ws fixed budget">' + head('Category') + '<tbody>' + list.map(row).join('') +
      (moved ? '<tr><td class="c small muted" colspan="' + span + '">' + (moved > 0 ? '+' : '−') + money(Math.abs(moved)) + ' from rows whose priority was set on the row itself.</td></tr>' : '') +
      sub('Subtotal: ' + KIND[k], plan[k], s[k]) + '</tbody></table></div></section>';
  }
  if (s.unsortedOut) html += '<div class="heads" style="margin:16px 4px 0">' + sline('warn', money(s.unsortedOut) + ' spent this month isn’t in any category yet. It is counted in total spending below. <button class="linkbtn" data-act="goto" data-tab="transactions" data-show="review" data-scope="month">Sort it</button>') + '</div>';
  // Savings
  const sav = wb.categories.filter((c) => c.kind === 'savings');
  html += '<section class="card"><div class="card-h"><h2>Savings</h2><span class="meta">' + money0(s.savings) + ' of ' + money0(plan.savings) + ' planned</span></div><p class="note" style="padding:0 20px 10px">Money moved to savings. Moving money between your own accounts is never counted as spending.</p><div class="tbl-wrap"><table class="ws fixed budget">' + head('Savings') + '<tbody>' + sav.map(row).join('') + sub('Total saved', plan.savings, s.savings) + '</tbody></table></div></section>';
  // Plan check
  html += '<section class="card"><div class="card-h"><h2>Plan check</h2><span class="meta">Does the plan add up?</span></div><div class="tbl-wrap" style="margin-top:8px"><table class="ws"><thead><tr><th scope="col"></th><th scope="col" class="num">Planned</th><th scope="col" class="num">Actual ' + esc(fmtMon(key)) + '</th></tr></thead><tbody>' +
    '<tr><td class="c">Income</td><td class="calc num">' + money(plan.income) + '</td><td class="calc num">' + money(s.income) + '</td></tr>' +
    '<tr><td class="c">− Spending (all three priorities' + (s.unsortedOut ? ' + not sorted' : '') + ')</td><td class="calc num">' + money(plan.spending) + '</td><td class="calc num">' + money(s.spent) + '</td></tr>' +
    '<tr><td class="c">− Savings</td><td class="calc num">' + money(plan.savings) + '</td><td class="calc num">' + money(s.savings) + '</td></tr>' +
    '<tr class="total"><td class="c">= Left to assign / left over</td><td class="calc num ' + (plan.unassigned < 0 ? 'neg' : '') + '">' + money(plan.unassigned) + '</td><td class="calc num ' + (s.income - s.spent - s.savings < 0 ? 'neg' : '') + '">' + money(s.income - s.spent - s.savings) + '</td></tr></tbody></table></div>' +
    '<div class="panel-b"><div class="lines">' + (plan.unassigned < 0 ? sline('warn', 'Your plan spends and saves ' + money(-plan.unassigned) + ' more than the income you expect.') : plan.income ? sline('ok', plan.unassigned > 0 ? money(plan.unassigned) + ' of planned income isn’t assigned yet. Leave it as a cushion or give it a job.' : 'Every planned dollar has a job.') : sline('', 'Add your planned income to see what is left to assign.')) +
    sline('', 'Transfers and credit card payments are left out: the purchases on the card are what count.') + '</div></div></section>';
  html += xp('bud-help', 'How the budget works', '<div class="lines">' +
    sline('', months3.length ? 'Averages use your last ' + plural(months3.length, 'complete month') + '. Partial months are left out.' : 'Averages appear after one complete month of transactions. You can plan without them.') +
    (mi.inProgress ? sline('', fmtMonth(key) + ' is in progress, so “Left” is what remains for the rest of the month.') : '') +
    sline('', '“Use” sets a plan from your average: a little above it for essentials, at it for discretionary. Fill empty plans never replaces a number you typed.') +
    sline('', 'Changing a category’s priority moves it to that bucket in every month.') +
    sline('', 'Not sure which bucket something belongs in? <button class="linkbtn" data-act="practice">Try the sorting practice</button>') + '</div>');
  return html;
};
EDIT.plan = (el) => {
  const c = wb.categories.find((x) => x.id === el.dataset.id);
  if (!c) return;
  const v = readMoneyInput(el.value);
  if (Number.isNaN(v)) { toast('Enter the plan as an amount, like 250.'); el.value = c.planned != null ? plain(c.planned) : ''; return; }
  const cents = v == null ? null : Math.abs(v);
  if (cents === c.planned) return;
  mutate('changed the plan for ' + c.name, () => { c.planned = cents; });
};
EDIT['cat-kind'] = (el) => {
  const c = wb.categories.find((x) => x.id === el.dataset.id);
  if (!c || c.kind === el.value) return;
  const before = c.kind;
  mutate('moved ' + c.name + ' to ' + KIND[el.value], () => { c.kind = el.value; });
  toast(c.name + ' now counts as ' + KIND[el.value] + ' (was ' + KIND[before] + '), in every month.', { actions: [{ label: 'Undo', act: 'undo' }] });
};
ACT['budget-use'] = (el) => {
  const c = wb.categories.find((x) => x.id === el.dataset.id);
  if (!c) return;
  const v = +el.dataset.v;
  const prev = c.planned;
  mutate('used the average for ' + c.name, () => { c.planned = v; });
  toast(c.name + ': plan set to ' + money0(v) + (prev != null ? ' (was ' + money0(prev) + ')' : '') + '.', { actions: [{ label: 'Undo', act: 'undo' }] });
};
ACT['budget-fill'] = () => {
  const t = today(), cov = E.coverage(wb, t);
  const avgs = E.categoryAverages(E.categoryMonthTable(wb), E.recentCompleteMonths(cov, t, 3));
  const n = mutate('filled empty plans', () => E.fillEmptyPlans(wb, avgs));
  toast(n ? 'Filled ' + plural(n, 'empty plan') + ' from your averages. Plans you had typed were not changed.' : 'Every category with history already has a plan.', { actions: n ? [{ label: 'Undo', act: 'undo' }] : [] });
};

/* =================== Year =================== */
VIEWS.year = function () {
  const t = today(), cov = E.coverage(wb, t);
  const year = +ui.month.slice(0, 4);
  const bills = E.billsForMonth(wb, ui.month, t, cov);
  const nonMonthly = new Map();
  bills.live.forEach((b) => { if (b.categoryId && b.cadence !== 'monthly') nonMonthly.set(b.categoryId, b.cadence); });
  const y = E.yearView(wb, year, t, cov, nonMonthly);
  const mhead = y.months.map((m) => {
    const st = { 'in-progress': 'so far', partial: 'partial', none: 'no data', future: '' }[m.status] || '';
    return '<th scope="col" class="m num"' + (m.reasons.length ? ' title="' + esc(m.reasons.filter((r) => !r.startsWith('ACCOUNT:')).map(isoText).join(' ') + (m.reasons.some((r) => r.startsWith('ACCOUNT:')) ? ' An account stops early this month.' : '')) + '"' : '') + '>' + fmtMon(m.key) + (st ? '<span class="st">' + st + '</span>' : '') + '</th>';
  }).join('');
  const cell = (v, m) => (v == null ? '<td class="calc m na">—</td>' : '<td class="calc m num' + (m.complete ? '' : ' part') + '">' + (v ? money0(v) : '<span class="muted">0</span>') + '</td>');
  const varTxt = (cv) => (cv == null ? '—' : '±' + Math.round(cv * 100) + '%');
  const line = (label, kind, d, extra) => '<tr' + (extra || '') + '><th scope="row" class="c sticky rowhead" style="text-align:left">' + (kind ? '<span class="pill" style="color:inherit;font-size:inherit"><i class="p-' + kind + '" aria-hidden="true"></i>' + label + '</span>' : label) + '</th>' +
    d.values.map((v, i) => cell(v, y.months[i])).join('') + '<td class="calc num strong">' + money0(d.total) + '</td><td class="calc num">' + money0(d.avg) + '</td><td class="calc num">' + money0(d.low) + '</td><td class="calc num">' + money0(d.high) + '</td><td class="calc num">' + varTxt(d.cv) + '</td>';
  let body = '';
  for (const k of ['income', 'committed', 'adjustable', 'discretionary', 'savings']) {
    const rows = y.rows.filter((r) => r.kind === k);
    body += '<tr class="group"><th colspan="20" scope="rowgroup" style="text-align:left"><span class="pill" style="color:var(--ink);font-size:14px;font-weight:650">' + (E.SPENDING.includes(k) ? dotk(k) : '') + esc(KIND[k]) + '</span></th></tr>';
    body += rows.map((r) => line(esc(r.name), null, r) + '<td class="calc">' + esc(r.pattern) + '</td><td class="calc note">' + esc(r.note) + '</td></tr>').join('');
    body += line('Subtotal: ' + SHORT[k], k, y.subtotals[k], ' class="sub"') + '<td class="calc"></td><td class="calc"></td></tr>';
  }
  if (y.subtotals.unsorted.total) body += line('Not sorted yet', 'unsorted', y.subtotals.unsorted) + '<td class="calc"></td><td class="calc note">Counted in total spending until you sort it.</td></tr>';
  const spendVals = y.months.map((m, i) => (y.subtotals.committed.values[i] == null ? null : y.subtotals.committed.values[i] + y.subtotals.adjustable.values[i] + y.subtotals.discretionary.values[i] + y.subtotals.unsorted.values[i]));
  const completeSpend = y.months.map((m, i) => (m.complete ? spendVals[i] : null)).filter((v) => v != null);
  const avgSpend = completeSpend.length ? Math.round(E.mean(completeSpend)) : null;
  body += '<tr class="total"><th scope="row" class="c sticky" style="text-align:left">Total spending</th>' + spendVals.map((v, i) => cell(v, y.months[i])).join('') +
    '<td class="calc num">' + money0(E.sum(spendVals.filter((v) => v != null))) + '</td><td class="calc num">' + money0(avgSpend) + '</td><td class="calc num">' + money0(completeSpend.length ? Math.min(...completeSpend) : null) + '</td><td class="calc num">' + money0(completeSpend.length ? Math.max(...completeSpend) : null) + '</td><td class="calc num">' + varTxt(completeSpend.length >= 3 ? E.stdev(completeSpend) / E.mean(completeSpend) : null) + '</td><td class="calc"></td><td class="calc"></td></tr>';
  let html = pageHead({ kicker: 'Year', title: String(year), period: 'year', cap: 'Every category, month by month. Hatched cells are partial months.' });
  const behind = accountBehindLines(cov);
  if (behind.length) html += '<div class="heads" role="status">' + behind.join('') + '</div>';
  html += '<section class="card" style="overflow:hidden"><div class="tbl-wrap"><table class="ws year"><thead><tr><th scope="col" class="sticky">Category</th>' + mhead +
    '<th scope="col" class="num">Total</th><th scope="col" class="num">Avg / mo</th><th scope="col" class="num">Lowest</th><th scope="col" class="num">Highest</th><th scope="col" class="num">Variability</th><th scope="col">Pattern</th><th scope="col">What to consider</th></tr></thead><tbody>' + body + '</tbody></table></div></section>';
  html += xp('year-help', 'How to read this sheet', '<div class="lines">' +
    sline('', 'Averages, lowest, highest, variability and patterns use complete months only (' + y.completeCount + ' in ' + year + '). Hatched cells are the month in progress, or months your data only partly covers.') +
    sline('', 'Variability (±) is how far a category moves from its average month to month. Under 10% is steady; over 40% changes a lot.') +
    sline('', 'Steady is not the same as necessary: a streaming plan is predictable, but you could still cancel it.') + '</div>');
  return html;
};
ACT['year-step'] = (el) => { const y = +ui.month.slice(0, 4) + +el.dataset.step; ui.month = y + '-' + ui.month.slice(5, 7); render(); };

/* =================== Goals =================== */
function goalBaseline(g) {
  const t = today(), cov = E.coverage(wb, t);
  if (g.baseline === 'plan') return { map: new Map(wb.categories.filter((c) => E.SPENDING.includes(c.kind)).map((c) => [c.id, c.planned || 0])), label: 'your budget plan', months: [] };
  const months = E.recentCompleteMonths(cov, t, 3);
  const avgs = E.categoryAverages(E.categoryMonthTable(wb), months);
  return { map: new Map(wb.categories.filter((c) => E.SPENDING.includes(c.kind)).map((c) => [c.id, Math.max(0, avgs.get(c.id) || 0)])), label: months.length ? 'your ' + months.length + '-month average (' + months.slice().reverse().map(fmtMon).join(', ') + ')' : 'your average (no complete month yet)', months };
}
VIEWS.goals = function () {
  const goals = wb.goals || [];
  let g = goals.find((x) => x.id === ui.goalId) || goals[0];
  if (g) ui.goalId = g.id;
  let html = '<div class="narrow">' + pageHead({ kicker: 'Goals', title: g ? (g.name || 'Your goal') : 'Goals', cap: 'See how small cuts change when you reach a goal. Your budget only changes if you apply them.', tools: '<button class="btn sec" data-act="goal-new">New goal</button>' });
  if (!g) return html + '<section class="card"><div class="empty"><p><strong>No goals yet.</strong> An emergency fund, a trip, paying off a card: add a goal to see how small cuts change the date you reach it.</p><button class="btn" data-act="goal-new">New goal</button></div></section></div>';
  const base = goalBaseline(g);
  const p = E.goalProjection(g, base.map, today());
  const errBy = new Map(p.errors.map((e) => [e.categoryId, e.text]));
  if (goals.length > 1) html += '<div class="toolrow"><div class="seg" role="tablist" aria-label="Goals" style="flex-wrap:wrap">' + goals.map((x) => '<button role="tab" data-act="goal-pick" data-id="' + esc(x.id) + '" aria-pressed="' + (x.id === g.id) + '" aria-selected="' + (x.id === g.id) + '">' + esc(x.name || 'Untitled goal') + '</button>').join('') + '</div></div>';
  // The answer first: when you get there.
  const finish = p.finishMonth ? fmtMonth(p.finishMonth) : null;
  const pctSaved = g.targetCents ? Math.min(100, p.percent) : 0;
  const big = !g.targetCents ? 'Set a goal amount' : p.reached ? 'Reached' : finish || 'No date yet';
  const sub = !g.targetCents ? 'Enter how much you need to see when you’ll get there.' : p.reached ? 'You have saved the full amount.' : p.months != null ? plural(p.months, 'month') + ' away at ' + money(p.monthlyCents) + ' a month' : 'Add a monthly amount or a cut below to see a date.';
  html += '<section class="card goal-hero" aria-live="polite"><span class="l">Estimated finish</span><span class="big">' + esc(big) + '</span><span class="s">' + esc(sub) + '</span>' +
    '<div class="bar" role="img" aria-label="' + pctSaved + '% saved"><i style="width:' + pctSaved + '%"></i></div>' +
    '<div class="bk-bot"><span>' + money0(g.savedCents) + ' saved' + (g.targetCents ? ' of ' + money0(g.targetCents) : '') + '</span><span>' + (g.targetCents ? p.percent + '%' : '') + '</span></div>' +
    (p.monthsSooner > 0 ? '<p class="pos" style="margin-top:8px;font-weight:600">Your cuts get you there ' + plural(p.monthsSooner, 'month') + ' sooner.</p>' : '') + '</section>';
  // Inputs and the monthly arithmetic, side by side.
  const gin = (f, label, v, money_) => '<label class="field">' + label + '<input class="input' + (money_ ? ' money' : '') + '" type="text"' + (money_ ? ' inputmode="decimal"' : '') + ' data-edit="goal" data-f="' + f + '" value="' + esc(v) + '"></label>';
  html += '<div class="cols" style="margin-top:16px"><section class="card"><div class="card-h"><h2>The goal</h2><button class="btn ghost sm" data-act="goal-delete">Delete</button></div><div class="card-b"><div class="form2">' +
    gin('name', 'Name', g.name) + gin('targetCents', 'Goal amount', grouped(g.targetCents), true) + gin('savedCents', 'Already saved', grouped(g.savedCents), true) + gin('monthlyCents', 'Set aside each month', grouped(g.monthlyCents), true) + '</div></div></section>';
  html += '<section class="card"><div class="card-h"><h2>Each month</h2></div><div class="goal-res" style="margin-top:6px">' +
    '<div class="ln"><span>From your cuts</span><span>' + money(p.extraCents) + '</span></div>' +
    '<div class="ln"><span>Already set aside</span><span>' + money(g.monthlyCents) + '</span></div>' +
    '<div class="ln big"><span>Total toward the goal</span><span>' + money(p.monthlyCents) + '</span></div>' +
    '<div class="ln"><span>Still needed</span><span>' + money(p.remainingCents) + '</span></div>' +
    '<div class="ln"><span>Time to reach it</span><span>' + (p.reached ? 'Reached' : p.months != null ? plural(p.months, 'month') : '—') + '</span></div></div>' +
    '<div class="foot"><span>' + (g.appliedAt ? 'Applied to your budget ' + fmtDateY(g.appliedAt.slice(0, 10)) : 'Your budget is unchanged') + '</span><button class="btn sm" data-act="goal-apply"' + (Object.keys(p.cuts).length ? '' : ' disabled') + '>Apply to my budget…</button></div></section></div>';
  // Cuts worksheet.
  const rowsFor = (k) => wb.categories.filter((c) => c.kind === k).map((c) => {
    const b = base.map.get(c.id) || 0;
    const cut = (g.cuts || {})[c.id] || 0;
    const applied = p.cuts[c.id] || 0;
    return '<tr><th scope="row" class="c rowhead" style="text-align:left;font-weight:500">' + esc(c.name) + '</th><td class="calc num">' + money0(b) + '</td>' +
      '<td><input class="cell money" type="text" inputmode="decimal" data-edit="goal-cut" data-id="' + esc(c.id) + '" data-fk="cut-' + esc(c.id) + ':cut" aria-label="Monthly cut for ' + esc(c.name) + '" placeholder="0" value="' + (cut ? esc(plain(cut)) : '') + '"' + (b <= 0 ? ' disabled title="No spending to cut here"' : '') + '>' + (errBy.has(c.id) ? '<div class="err" style="padding:0 8px 4px">' + esc(errBy.get(c.id)) + '</div>' : '') + '</td>' +
      '<td class="calc num">' + money0(Math.max(0, b - applied)) + '</td><td class="calc num hide-m">' + (b > 0 && applied ? Math.round((applied * 100) / b) + '%' : '—') + '</td></tr>';
  }).join('');
  const thead = '<colgroup><col><col class="nw"><col class="ct"><col class="nt">' + (ui.narrow ? '' : '<col class="pc">') + '</colgroup><thead><tr><th scope="col">Category</th><th scope="col" class="num">' + (ui.narrow ? 'Now' : 'Now / mo') + '</th><th scope="col" class="num">' + (ui.narrow ? 'Cut / mo' : 'Cut per month') + '</th><th scope="col" class="num">' + (ui.narrow ? 'Target' : 'New target') + '</th><th scope="col" class="num hide-m">Cut</th></tr></thead>';
  const cutSum = (k) => E.sum(wb.categories.filter((c) => c.kind === k).map((c) => p.cuts[c.id] || 0));
  const grp = (k, label, hint) => '<tr class="group"><th colspan="' + (ui.narrow ? 4 : 5) + '" scope="rowgroup"><span style="display:inline-flex;align-items:center;gap:8px">' + dotk(k) + esc(label) + '</span> <span class="note" style="font-weight:400">· ' + hint + (cutSum(k) ? ' · cutting ' + money0(cutSum(k)) : '') + '</span></th></tr>';
  html += '<section class="card" style="margin-top:16px"><div class="card-h"><h2>Where to cut</h2><div class="seg" role="group" aria-label="Compare against"><button data-act="goal-baseline" data-v="average" aria-pressed="' + (g.baseline !== 'plan') + '">My average</button><button data-act="goal-baseline" data-v="plan" aria-pressed="' + (g.baseline === 'plan') + '">My budget plan</button></div></div>' +
    '<p class="note" style="padding:0 20px 12px">“Now” is ' + esc(base.label) + '. A cut can’t be more than what you spend.</p>' +
    '<div class="tbl-wrap"><table class="ws fixed goalcuts">' + thead + '<tbody>' + grp('discretionary', 'Discretionary', 'easiest to cut') + rowsFor('discretionary') +
    grp('adjustable', 'Flexible essentials', 'possible with effort') + rowsFor('adjustable') + '</tbody></table></div>' +
    '<details class="more" data-keep="goal-fixed"' + (cutSum('committed') || ui.open['goal-fixed'] ? ' open' : '') + ' style="border-top:1px solid var(--line)"><summary>Fixed essentials (hard to change month to month)</summary><div class="tbl-wrap"><table class="ws fixed goalcuts">' + thead + '<tbody>' + grp('committed', 'Fixed essentials', 'hard to change') + rowsFor('committed') + '</tbody></table></div></details></section>';
  html += xp('goal-help', 'About this estimate', '<div class="lines">' +
    sline('', 'It assumes the same amount every month and no interest or price changes.') +
    sline('', 'Trying numbers here never changes your budget. “Apply to my budget” sets the new targets as your plans, and you can undo it.') + '</div>');
  return html + '</div>';
};
ACT['goal-new'] = () => { const id = E.newId('g'); mutate('added a goal', () => { wb.goals = (wb.goals || []).concat([{ id, name: 'New goal', targetCents: 0, savedCents: 0, monthlyCents: 0, baseline: 'average', cuts: {}, appliedAt: null }]); ui.goalId = id; }); };
ACT['goal-pick'] = (el) => { ui.goalId = el.dataset.id; render(); };
ACT['goal-delete'] = () => { const g = wb.goals.find((x) => x.id === ui.goalId); if (!g) return; mutate('deleted a goal', () => { wb.goals = wb.goals.filter((x) => x.id !== g.id); ui.goalId = null; }); toast('Deleted the goal “' + g.name + '”.', { actions: [{ label: 'Undo', act: 'undo', primary: true }] }); };
ACT['goal-baseline'] = (el) => { const g = wb.goals.find((x) => x.id === ui.goalId); if (g) mutate('changed the goal baseline', () => { g.baseline = el.dataset.v; }); };
EDIT.goal = (el) => {
  const g = wb.goals.find((x) => x.id === ui.goalId); if (!g) return;
  const f = el.dataset.f;
  if (f === 'name') { mutate('renamed a goal', () => { g.name = el.value.trim().slice(0, 80) || 'Goal'; }); return; }
  const v = readMoneyInput(el.value);
  if (Number.isNaN(v)) { toast('Enter an amount, like 3000.'); el.value = plain(g[f]); return; }
  mutate('changed a goal', () => { g[f] = Math.abs(v || 0); });
};
EDIT['goal-cut'] = (el) => {
  const g = wb.goals.find((x) => x.id === ui.goalId); if (!g) return;
  const v = readMoneyInput(el.value);
  if (Number.isNaN(v)) { toast('Enter the cut as an amount per month, like 40.'); el.value = g.cuts[el.dataset.id] ? plain(g.cuts[el.dataset.id]) : ''; return; }
  const base = goalBaseline(g).map.get(el.dataset.id) || 0;
  let c = Math.abs(v || 0);
  if (c > base) { toast('That’s more than you spend there (' + money(base) + ' a month), so the cut was set to ' + money(base) + '.'); c = base; }
  mutate('changed a cut', () => { if (c) g.cuts[el.dataset.id] = c; else delete g.cuts[el.dataset.id]; });
};
ACT['goal-apply'] = () => openDialog('goal-apply', { id: ui.goalId });
