/* KAPOK Lite engine tests. Run: node test/engine.test.js */
global.window = global;
require('../src/starter.js');
const fs = require('fs');
const E = require('../src/engine.js');
const D = require('../src/demo.js');
const S = window.KL_STARTER;
let pass = 0, fail = 0;
const results = [];
function t(name, fn) { try { fn(); pass++; results.push('PASS ' + name); } catch (e) { fail++; results.push('FAIL ' + name + '\n     ' + (e && e.message)); } }
function eq(a, b, msg) { const A = JSON.stringify(a), B = JSON.stringify(b); if (A !== B) throw new Error((msg || '') + ' expected ' + B + ' got ' + A); }
function ok(v, msg) { if (!v) throw new Error(msg || 'expected truthy'); }
const TODAY = '2026-11-28';
const wbWith = (rows, accounts) => {
  const wb = E.blankWorkbook('personal');
  if (accounts) wb.accounts = accounts;
  wb.transactions = rows.map((r, i) => Object.assign({ id: 'x' + i, accountId: wb.accounts[0].id, categoryId: null, catSource: null, suggestId: null, priority: null, notes: '', pending: false, pairId: null, source: 'manual' }, r));
  return wb;
};

/* ---------- parsing ---------- */
t('toCents handles symbols, parentheses, DR/CR, minus sign, commas', () => {
  eq([E.toCents('$1,234.56'), E.toCents('(75.00)'), E.toCents('75.00 DR'), E.toCents('75 CR'), E.toCents('−42.10'), E.toCents('-.5'), E.toCents('1.234,56'), E.toCents('12-'), E.toCents('abc'), E.toCents('')].map((x) => (Number.isNaN(x) ? 'NaN' : x)),
    [123456, -7500, -7500, 7500, -4210, -50, 123456, -1200, 'NaN', 'NaN']);
});
t('parseDate: US, day-first, ISO, names, invalid calendar dates rejected', () => {
  eq([E.parseDate('11/03/2026'), E.parseDate('11/03/2026', 'dmy'), E.parseDate('2026-11-03'), E.parseDate('Nov 3, 2026'), E.parseDate('3 Nov 2026'), E.parseDate('02/30/2026'), E.parseDate('13/01/2026'), E.parseDate('20261103'), E.parseDate('11/3/26'), E.parseDate('2026-11-03T00:00:00Z')],
    ['2026-11-03', '2026-03-11', '2026-11-03', '2026-11-03', '2026-11-03', '', '', '2026-11-03', '2026-11-03', '2026-11-03']);
});
t('parseDelimited: quotes, doubled quotes, commas and line breaks inside quotes, BOM', () => {
  const p = E.parseDelimited('﻿Date,Description,Amount\n11/03/2026,"JOE\'S, ""BEST"" DINER",-12.50\n11/04/2026,"TWO\nLINES",-3\n');
  eq(p.delimiter, ',');
  eq(p.rows.length, 3);
  eq(p.rows[1], ['11/03/2026', 'JOE\'S, "BEST" DINER', '-12.50']);
  eq(p.rows[2][1], 'TWO\nLINES');
});
t('parseDelimited: tab-separated rows pasted from a spreadsheet; semicolons', () => {
  eq(E.parseDelimited('Date\tDescription\tAmount\n11/03/2026\tKROGER\t-12.50').delimiter, '\t');
  eq(E.parseDelimited('Date;Description;Amount\n03/11/2026;KROGER;-12,50').delimiter, ';');
});
t('detectHeader: skips bank title lines; recognizes a file with no header', () => {
  const withTitle = E.parseDelimited('Account Summary,,\nAccount: ****1234,,\nDate,Description,Amount\n11/03/2026,KROGER,-12.50\n11/04/2026,SHELL,-40\n').rows;
  eq(E.detectHeader(withTitle), 2);
  const none = E.parseDelimited('11/03/2026,KROGER,-12.50\n11/04/2026,SHELL,-40\n').rows;
  eq(E.detectHeader(none), -1);
});
t('guessMapping: card file (Chase style) — columns, transaction date over post date, category column off by default', () => {
  const rows = E.parseDelimited(fs.readFileSync(__dirname + '/fixtures/chase-card.csv', 'utf8')).rows;
  const g = E.guessMapping(rows[0], rows.slice(1));
  eq([g.mapping.date, g.mapping.desc, g.mapping.amount, g.mapping.mode, g.mapping.signOut, g.mapping.category], [0, 2, 5, 'single', 'negative', -1]);
  eq(g.categoryColumn, 3);
});
t('guessMapping: credit card file where purchases are positive → money out positive', () => {
  const rows = E.parseDelimited(fs.readFileSync(__dirname + '/fixtures/card-positive.csv', 'utf8')).rows;
  const g = E.guessMapping(rows[0], rows.slice(1));
  eq(g.mapping.signOut, 'positive');
  const built = E.buildRows(rows.slice(1), g.mapping);
  ok(built.find((r) => /PAYMENT THANK/.test(r.description)).amountCents > 0, 'payment should be money in');
  ok(built.find((r) => /KROGER/.test(r.description)).amountCents < 0, 'purchase should be money out');
});
t('guessMapping: split debit/credit columns and day-first dates', () => {
  const rows = E.parseDelimited(fs.readFileSync(__dirname + '/fixtures/split-dmy.csv', 'utf8')).rows;
  const g = E.guessMapping(rows[0], rows.slice(1));
  eq([g.mapping.mode, g.mapping.dateFormat], ['split', 'dmy']);
  const built = E.buildRows(rows.slice(1), g.mapping);
  eq(built.map((r) => [r.date, r.amountCents]), [['2026-11-03', -1250], ['2026-11-15', 250000], ['2026-11-21', -4000]]);
});
t('buildRows flags unreadable rows and balance lines instead of dropping them', () => {
  const m = { date: 0, desc: 1, desc2: -1, amount: 2, debit: -1, credit: -1, mode: 'single', category: -1, dateFormat: 'mdy', signOut: 'negative' };
  const b = E.buildRows([['02/30/2026', 'BAD DATE', '-5'], ['11/03/2026', 'NO AMOUNT', ''], ['11/03/2026', 'Ending balance', '1000'], ['11/03/2026', 'PENDING KROGER', '-9']], m);
  ok(b[0].problems.length && b[1].problems.length && b[2].problems.length, 'problems flagged');
  ok(b[3].pending, 'pending detected');
});

/* ---------- import review: duplicates ---------- */
t('stageImport: exact duplicates skipped, near-matches need a decision, twins kept, pending held back', () => {
  const wb = wbWith([{ date: '2026-11-03', description: 'KROGER #221', amountCents: -1250 }, { date: '2026-11-05', description: 'SHELL OIL', amountCents: -4000 }]);
  const built = [
    { idx: 0, date: '2026-11-03', description: 'KROGER #221', amountCents: -1250, problems: [], pending: false, categoryText: '' },          // exact
    { idx: 1, date: '2026-11-06', description: 'SHELL OIL 57442', amountCents: -4000, problems: [], pending: false, categoryText: '' },     // maybe (+1 day)
    { idx: 2, date: '2026-11-07', description: 'TARGET', amountCents: -2799, problems: [], pending: false, categoryText: '' },             // twin
    { idx: 3, date: '2026-11-07', description: 'TARGET', amountCents: -2799, problems: [], pending: false, categoryText: '' },             // twin
    { idx: 4, date: '2026-11-08', description: 'PENDING CAFE', amountCents: -500, problems: [], pending: true, categoryText: '' },
  ];
  const s = E.stageImport(wb, wb.accounts[0].id, built);
  eq(s.rows.map((r) => [!!r.dupeOf, !!r.maybeOf, r.twin, r.include]), [[true, false, false, false], [false, true, false, false], [false, false, true, true], [false, false, true, true], [false, false, false, false]]);
  // Decide "same one" for the near-match: it updates the existing row instead of adding.
  s.rows[1].decision = 'same'; s.rows[1].include = true;
  const res = E.commitImport(wb, s, wb.accounts[0].id, { name: 't' }, S);
  eq([res.added, res.updated], [2, 1]);
  eq(wb.transactions.filter((x) => /SHELL/.test(x.description)).length, 1);
  eq(wb.transactions.find((x) => /SHELL/.test(x.description)).date, '2026-11-06');
});
t('stageImport: re-importing the same file adds nothing', () => {
  const wb = E.blankWorkbook('personal');
  const built = [{ idx: 0, date: '2026-11-03', description: 'KROGER', amountCents: -1250, problems: [], pending: false, categoryText: '' }, { idx: 1, date: '2026-11-04', description: 'SHELL', amountCents: -4000, problems: [], pending: false, categoryText: '' }];
  E.commitImport(wb, E.stageImport(wb, 'acct-checking', built), 'acct-checking', {}, S);
  const again = E.stageImport(wb, 'acct-checking', built);
  eq(again.counts.ready, 0); eq(again.counts.dupes, 2);
});
t('stageImport: warns when a file mostly matches another account', () => {
  const wb = wbWith([], [{ id: 'a', name: 'A', type: 'checking' }, { id: 'b', name: 'B', type: 'credit' }]);
  const rows = [];
  for (let i = 1; i <= 6; i++) rows.push({ idx: i, date: '2026-11-0' + i, description: 'SHOP ' + i, amountCents: -100 * i, problems: [], pending: false, categoryText: '' });
  E.commitImport(wb, E.stageImport(wb, 'a', rows), 'a', {}, S);
  eq(E.stageImport(wb, 'b', rows).notes.length, 1);
});
t('a pending row is cleared when its posted version arrives unchanged', () => {
  const wb = wbWith([{ date: '2026-11-03', description: 'MAIN ST GRILL', amountCents: -5210, pending: true }]);
  const s = E.stageImport(wb, wb.accounts[0].id, [{ idx: 0, date: '2026-11-03', description: 'MAIN ST GRILL', amountCents: -5210, problems: [], pending: false, categoryText: '' }]);
  E.commitImport(wb, s, wb.accounts[0].id, {}, S);
  eq(wb.transactions.length, 1); eq(wb.transactions[0].pending, false);
});

/* ---------- categorizing, rules ---------- */
t('starter list: known merchants sorted automatically; ambiguous ones only suggested; "MOBILE DEPOSIT" is not Mobil gas', () => {
  const wb = E.blankWorkbook('personal');
  const ctx = E.categorizeContext(wb, S);
  const c = (d, a) => E.categorize({ description: d, amountCents: a == null ? -1000 : a }, ctx);
  eq(c('KROGER #221').categoryId, 'groceries'); eq(c('KROGER #221').catSource, 'auto');
  eq(c('TARGET 00012345').categoryId, null); eq(c('TARGET 00012345').suggestId, 'shopping');
  eq(c('MOBILE DEPOSIT', 8500).categoryId, null); eq(c('MOBILE DEPOSIT', 8500).suggestId, null);
  eq(c('NETFLIX.COM').categoryId, 'subscriptions');
  eq(c('ACME PAYROLL DIR DEP', 200000).categoryId, 'paycheck');
});
t('merchant rules persist: a rule sorts future imports and re-sorts old rows, but never rows sorted by hand', () => {
  const wb = wbWith([{ date: '2026-11-01', description: 'GREENLEAF MARKET #12', amountCents: -1000 }, { date: '2026-11-02', description: 'GREENLEAF MARKET #12', amountCents: -2000, categoryId: 'dining', catSource: 'user' }]);
  const rule = { id: 'r1', keyword: E.ruleKeywordFor('GREENLEAF MARKET #12'), categoryId: 'groceries', source: 'user' };
  eq(rule.keyword, 'greenleaf market');
  wb.rules.push(rule);
  const changed = E.applyRuleToExisting(wb, rule, S);
  eq(changed, ['x0']); eq(wb.transactions[1].categoryId, 'dining');
  const restored = E.readBackup(JSON.parse(JSON.stringify(E.makeBackup(wb)))).workbook;   // survives backup/restore
  const s = E.stageImport(restored, restored.accounts[0].id, [{ idx: 0, date: '2026-11-09', description: 'GREENLEAF MARKET #40', amountCents: -3000, problems: [], pending: false, categoryText: '' }]);
  E.commitImport(restored, s, restored.accounts[0].id, {}, S);
  const n = restored.transactions.find((x) => x.date === '2026-11-09');
  eq([n.categoryId, n.catSource], ['groceries', 'rule']);
});
t('refunds: money back from a known merchant goes to that category and lowers its spending', () => {
  const wb = wbWith([{ date: '2026-11-01', description: 'WEBMART MKTPL*55', amountCents: -3499, categoryId: 'shopping', catSource: 'user' }, { date: '2026-11-02', description: 'WEBMART MKTPL*91', amountCents: -2000, categoryId: 'shopping', catSource: 'user' }]);
  const r = E.categorize({ description: 'WEBMART MKTPL REFUND', amountCents: 3499 }, E.categorizeContext(wb, S));
  eq([r.categoryId, r.catSource], ['shopping', 'refund']);
  wb.transactions.push(Object.assign({ id: 'r', date: '2026-11-05', description: 'WEBMART MKTPL REFUND', amountCents: 3499, accountId: wb.accounts[0].id }, r));
  const m = E.monthSummary(wb, '2026-11');
  eq([m.discretionary, m.refunds, m.byCategory.get('shopping')], [2000, 3499, 2000]);
});

/* ---------- transfers ---------- */
t('transfers: card payment pairs as a transfer on both sides; savings transfer counts as savings, never spending', () => {
  const accts = [{ id: 'chk', name: 'Checking', type: 'checking' }, { id: 'card', name: 'Visa', type: 'credit' }, { id: 'sav', name: 'Savings', type: 'savings' }];
  const wb = wbWith([
    { date: '2026-11-22', description: 'VISA CARD PAYMENT ONLINE', amountCents: -150000, accountId: 'chk' },
    { date: '2026-11-23', description: 'PAYMENT THANK YOU', amountCents: 150000, accountId: 'card' },
    { date: '2026-11-02', description: 'ONLINE TRANSFER TO SAVINGS', amountCents: -30000, accountId: 'chk' },
    { date: '2026-11-02', description: 'ONLINE TRANSFER FROM CHECKING', amountCents: 30000, accountId: 'sav' },
    { date: '2026-11-04', description: 'KROGER', amountCents: -3499, accountId: 'card', categoryId: 'groceries', catSource: 'auto' },
    { date: '2026-11-05', description: 'REFUND CHECK', amountCents: 3499, accountId: 'chk' },
  ], accts);
  E.recheckTransfers(wb, S);
  const by = (d) => wb.transactions.find((x) => x.description === d);
  eq([by('VISA CARD PAYMENT ONLINE').categoryId, by('PAYMENT THANK YOU').categoryId], ['card-payment', 'card-payment']);
  eq([by('ONLINE TRANSFER TO SAVINGS').categoryId, by('ONLINE TRANSFER FROM CHECKING').categoryId], ['savings', 'transfer']);
  eq(by('KROGER').pairId, null, 'a purchase never pairs with an unrelated same-amount deposit');
  const m = E.monthSummary(wb, '2026-11');
  eq([m.spending, m.savings, m.income, m.transferOut], [3499, 30000, 0, 150000]);
});
t('transfers: deleting one side releases the other to be sorted again', () => {
  const accts = [{ id: 'chk', name: 'Checking', type: 'checking' }, { id: 'card', name: 'Visa', type: 'credit' }];
  const wb = wbWith([{ date: '2026-11-22', description: 'VISA PAYMENT', amountCents: -1000, accountId: 'chk' }, { date: '2026-11-22', description: 'PAYMENT THANK YOU', amountCents: 1000, accountId: 'card' }], accts);
  E.recheckTransfers(wb, S);
  wb.transactions = wb.transactions.filter((x) => x.accountId !== 'card');
  E.recheckTransfers(wb, S);
  eq([wb.transactions[0].pairId, wb.transactions[0].catSource === 'transfer'], [null, false]);
});

/* ---------- totals ---------- */
t('unsorted rows stay in "spent" and are reported separately; per-row priority override moves the row', () => {
  const wb = wbWith([{ date: '2026-11-01', description: 'X', amountCents: -1000 }, { date: '2026-11-01', description: 'Y', amountCents: -500, categoryId: 'shopping', catSource: 'user', priority: 'adjustable' }, { date: '2026-11-02', description: 'Z', amountCents: 2000 }]);
  const m = E.monthSummary(wb, '2026-11');
  eq([m.unsortedOut, m.unsortedIn, m.spent, m.adjustable, m.discretionary, m.income], [1000, 2000, 1500, 500, 0, 0]);
});

/* ---------- coverage, incomplete months ---------- */
t('months: in progress, partial start, data that stops early, and complete', () => {
  const wb = wbWith([{ date: '2026-08-14', description: 'A', amountCents: -1 }, { date: '2026-09-02', description: 'B', amountCents: -1 }, { date: '2026-10-30', description: 'C', amountCents: -1 }, { date: '2026-11-10', description: 'D', amountCents: -1 }]);
  const cov = E.coverage(wb, TODAY);
  eq(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].map((k) => E.monthInfo(k, cov, TODAY).status), ['none', 'partial', 'complete', 'complete', 'in-progress', 'future']);
  eq(cov.level, 'old');
  eq(E.recentCompleteMonths(cov, TODAY, 3), ['2026-10', '2026-09']);
});
t('an account that stops early makes that month partial', () => {
  const accts = [{ id: 'a', name: 'A', type: 'checking' }, { id: 'b', name: 'B', type: 'credit' }];
  const rows = [];
  for (let d = 1; d <= 30; d++) { const dd = String(d).padStart(2, '0'); rows.push({ date: '2026-10-' + dd, description: 'A' + d, amountCents: -100, accountId: 'a' }); if (d <= 12) rows.push({ date: '2026-10-' + dd, description: 'B' + d, amountCents: -100, accountId: 'b' }); }
  rows.push({ date: '2026-09-30', description: 'B0', amountCents: -100, accountId: 'b' }, { date: '2026-09-29', description: 'B00', amountCents: -100, accountId: 'b' });
  const wb = wbWith(rows, accts);
  const cov = E.coverage(wb, '2026-10-31');
  eq(cov.behind.map((x) => x.accountId), ['b']);
  eq(E.monthInfo('2026-10', cov, '2026-11-05').status, 'partial');
});

/* ---------- bills ---------- */
const sample = D.generate(E, TODAY, S);
const scov = E.coverage(sample, TODAY);
t('sample: bills detected with the right frequencies, including non-monthly and price changes', () => {
  const det = E.detectRecurring(sample, { asOf: scov.through });
  const find = (k) => det.found.find((b) => b.matchKey.startsWith(k));
  eq([find('HEARTHSTONE').cadence, find('SUNNYSIDE').cadence, find('LIFELINE').cadence, find('GUARDIAN').cadence], ['monthly', 'weekly', 'quarterly', 'semiannual']);
  eq([find('STREAMFLIX').change.fromCents, find('STREAMFLIX').change.toCents], [1549, 1799]);
  eq([find('BLUEWAVE').change.fromCents, find('BLUEWAVE').change.toCents], [7000, 7500]);
  ok(find('PIEDMONT POWER').rangeCents > 0, 'variable utility has a range');
  ok(!det.found.some((b) => /GREENLEAF|THRIFTWAY|QUIKFUEL|MAIN ST/.test(b.matchKey)), 'everyday spending is not a bill');
  ok(det.unscheduled.some((u) => /STATE FARM/.test(u.key) && u.reason === 'Seen once'), 'fixed essential seen once = insufficient history');
});
t('bills are never counted twice: a paid occurrence leaves "still to come", and projected = spent + still to come', () => {
  const wb = JSON.parse(JSON.stringify(sample));
  const b1 = E.billsForMonth(wb, '2026-11', TODAY, E.coverage(wb, TODAY));
  const due = b1.occurrences.find((o) => !o.txnId && o.name.startsWith('Sunnyside'));
  ok(due, 'an unpaid childcare occurrence exists');
  const spent1 = E.monthSummary(wb, '2026-11').spent;
  // Record the payment early (Nov 28 for the Nov 30 occurrence).
  wb.transactions.push({ id: 'pay', date: '2026-11-28', description: 'SUNNYSIDE CHILDCARE', amountCents: -22500, accountId: 'chk', categoryId: 'childcare', catSource: 'rule' });
  const b2 = E.billsForMonth(wb, '2026-11', TODAY, E.coverage(wb, TODAY));
  const spent2 = E.monthSummary(wb, '2026-11').spent;
  eq(b2.remaining, b1.remaining - 22500);
  eq(spent2 - spent1, 22500);
  eq(spent2 + b2.remaining, spent1 + b1.remaining, 'projection unchanged by recording a bill that was already expected');
  eq(b2.occurrences.find((o) => o.date === due.date).txnId, 'pay');
});
t('a bill paid at a different amount still matches (flagged) instead of being expected again', () => {
  const wb = wbWith([]);
  for (let m = 3; m <= 10; m++) wb.transactions.push({ id: 'p' + m, date: '2026-' + String(m).padStart(2, '0') + '-05', description: 'TOYOTA FINANCIAL', amountCents: -38900, accountId: 'acct-checking', categoryId: 'car-payment', catSource: 'user' });
  wb.transactions.push({ id: 'big', date: '2026-11-05', description: 'TOYOTA FINANCIAL', amountCents: -77800, accountId: 'acct-checking', categoryId: 'car-payment', catSource: 'user' });
  const b = E.billsForMonth(wb, '2026-11', TODAY, E.coverage(wb, TODAY));
  const o = b.occurrences.find((x) => x.name.startsWith('Toyota'));
  eq([o.txnId, o.amountDiffers, b.remaining], ['big', true, 0]);
});
t('stale data: a bill past its date shows "not in your data yet", not overdue', () => {
  const wb = wbWith([]);
  for (let m = 3; m <= 10; m++) wb.transactions.push({ id: 'p' + m, date: '2026-' + String(m).padStart(2, '0') + '-20', description: 'CLEARLINE WIRELESS', amountCents: -11842, accountId: 'acct-checking', categoryId: 'phone-internet', catSource: 'user' });
  wb.transactions.push({ id: 'last', date: '2026-11-10', description: 'KROGER', amountCents: -500, accountId: 'acct-checking', categoryId: 'groceries', catSource: 'user' });
  const cov = E.coverage(wb, TODAY);
  const b = E.billsForMonth(wb, '2026-11', TODAY, cov);
  eq(b.occurrences.find((o) => o.name.startsWith('Clearline')).state, 'not-in-data');
  // With data through Nov 27 and no payment, it is "not seen".
  wb.transactions.push({ id: 'late', date: '2026-11-27', description: 'KROGER', amountCents: -500, accountId: 'acct-checking', categoryId: 'groceries', catSource: 'user' });
  eq(E.billsForMonth(wb, '2026-11', TODAY, E.coverage(wb, TODAY)).occurrences.find((o) => o.name.startsWith('Clearline')).state, 'not-seen');
});
t('bill decisions: dismissed bills stop counting; edits override amount and date; manual bills are scheduled', () => {
  const wb = JSON.parse(JSON.stringify(sample));
  const before = E.billsForMonth(wb, '2026-12', TODAY, scov);
  const tune = before.bills.find((b) => b.matchKey.startsWith('TUNEBOX'));
  wb.billDecisions.push({ id: tune.id, status: 'dismissed', overrides: {} });
  const after = E.billsForMonth(wb, '2026-12', TODAY, scov);
  eq(before.expected - after.expected, 1199);
  const hs = after.bills.find((b) => b.matchKey.startsWith('HEARTHSTONE'));
  wb.billDecisions = wb.billDecisions.map((d) => (d.id === hs.id ? Object.assign({}, d, { overrides: { amountCents: 170000, nextDate: '2026-12-03' } }) : d));
  const ed = E.billsForMonth(wb, '2026-12', TODAY, scov);
  const occ = ed.occurrences.find((o) => o.billId === hs.id);
  eq([occ.date, occ.expectedCents, occ.estimatedDate], ['2026-12-03', 170000, false]);
  ok(ed.occurrences.some((o) => o.name === 'County property tax' && o.date === '2026-12-15' && o.source === 'manual'), 'manual annual bill appears');
});

/* ---------- year ---------- */
t('year view: stats use complete months only; predictable-but-discretionary is called out', () => {
  const y = E.yearView(sample, 2026, TODAY, scov, new Map());
  const subs = y.rows.find((r) => r.categoryId === 'subscriptions');
  eq(y.completeCount, 9);
  eq(subs.pattern, 'Steady');
  ok(/Predictable is not the same as necessary/.test(subs.note));
  const nov = y.months.findIndex((m) => m.key === '2026-11');
  ok(y.months[nov].inProgress && y.months[0].status === 'none');
  const dining = y.rows.find((r) => r.categoryId === 'dining');
  const completeVals = y.months.map((m, i) => (m.complete ? dining.values[i] : null)).filter((v) => v != null);
  eq(dining.avg, Math.round(E.mean(completeVals)));
});

/* ---------- budget ---------- */
t('budget: fill-from-averages only fills empty plans', () => {
  const wb = JSON.parse(JSON.stringify(sample));
  const avgs = E.categoryAverages(E.categoryMonthTable(wb), E.recentCompleteMonths(scov, TODAY, 3));
  const before = wb.categories.find((c) => c.id === 'dining').planned;
  const n = E.fillEmptyPlans(wb, avgs);
  eq(wb.categories.find((c) => c.id === 'dining').planned, before);
  ok(n >= 0);
  const pt = E.planTotals(wb);
  eq(pt.unassigned, pt.income - pt.spending - pt.savings);
  wb.categories.forEach((c) => { c.planned = null; });
  const filled = E.fillEmptyPlans(wb, avgs);
  ok(filled > 10, 'fills from history when empty');
  eq(wb.categories.find((c) => c.id === 'dining').planned % 500, 0);
});
t('budget works with no transactions at all', () => {
  const wb = E.blankWorkbook('personal');
  wb.categories.find((c) => c.id === 'paycheck').planned = 400000;
  wb.categories.find((c) => c.id === 'groceries').planned = 60000;
  const p = E.planTotals(wb);
  eq([p.income, p.adjustable, p.unassigned], [400000, 60000, 340000]);
  eq(E.monthSummary(wb, '2026-11').spent, 0);
});

/* ---------- goals ---------- */
t('goals: months to goal, finish date, cuts clamped to what you spend, no cut where nothing is spent', () => {
  const base = new Map([['dining', 37700], ['shopping', 11200], ['travel', 0]]);
  const g = { targetCents: 600000, savedCents: 240000, monthlyCents: 30000, cuts: { dining: 12000, shopping: 50000, travel: 1000 } };
  const p = E.goalProjection(g, base, TODAY);
  eq([p.cuts.dining, p.cuts.shopping, p.cuts.travel], [12000, 11200, undefined]);
  eq(p.errors.length, 2);
  eq(p.extraCents, 23200);
  eq(p.months, Math.ceil(360000 / 53200));
  eq(p.finishMonth, E.shiftMonth('2026-11', p.months));
  eq(p.revised.get('shopping'), 0);
  eq(E.goalProjection({ targetCents: 1000, savedCents: 1000, monthlyCents: 0, cuts: {} }, base, TODAY).reached, true);
  eq(E.goalProjection({ targetCents: 5000, savedCents: 0, monthlyCents: 0, cuts: {} }, base, TODAY).months, null);
});

/* ---------- backup, restore, separation ---------- */
t('sample data can never be backed up; personal backup round-trips', () => {
  let threw = false; try { E.makeBackup(sample); } catch (e) { threw = true; }
  ok(threw, 'sample backup refused');
  const wb = JSON.parse(JSON.stringify(sample)); wb.kind = 'personal';
  const r = E.readBackup(JSON.parse(JSON.stringify(E.makeBackup(wb))));
  ok(r.ok); eq(r.workbook.kind, 'personal');
  eq(r.workbook.transactions.length, wb.transactions.length);
  eq(E.monthSummary(r.workbook, '2026-10'), E.monthSummary(wb, '2026-10'));
  eq(r.workbook.billDecisions.length, wb.billDecisions.length);
  eq(r.workbook.goals[0].cuts, wb.goals[0].cuts);
});
t('restore fails safely on a wrong file, a KAPOK Base file, a newer schema, and a truncated or damaged file', () => {
  eq(E.readBackup({ hello: 1 }).ok, false);
  ok(/KAPOK Base/.test(E.readBackup({ schema: 2, accounts: [] }).error));
  ok(/newer version/.test(E.readBackup({ app: 'kapok-lite', kind: 'backup', schema: 9, workbook: {} }).error));
  eq(E.readBackup({ app: 'kapok-lite', kind: 'backup', schema: 1, workbook: { transactions: 'x' } }).ok, false);
  const text = JSON.stringify(E.makeBackup(Object.assign(JSON.parse(JSON.stringify(sample)), { kind: 'personal' })));
  let parsed = null; try { parsed = JSON.parse(text.slice(0, text.length / 2)); } catch (e) { parsed = 'unparseable'; }
  eq(parsed, 'unparseable', 'truncated file cannot even parse (app shows the friendly message)');
  const damaged = JSON.parse(text); damaged.workbook.transactions[0].amountCents = 'oops'; damaged.workbook.transactions[1].date = '2026-02-30';
  const r = E.readBackup(damaged);
  eq([r.ok, r.dropped], [true, 2]);
});
t('sample and personal never share rows', () => {
  ok(sample.kind === 'sample' && sample.transactions.every((x) => x.source === 'sample'));
  const personal = E.blankWorkbook('personal');
  eq(personal.transactions.length, 0);
});

/* ---------- KAPOK Base backups ---------- */
t('KAPOK Base backup (schema 2) imports: accounts, categories with spending priorities, transfers, rules', () => {
  const kb = JSON.parse(fs.readFileSync(__dirname + '/fixtures/kapok-backup.json', 'utf8'));
  const r = E.fromKapokBackup(kb);
  ok(r.ok, r.error);
  const wb = r.workbook;
  E.recheckTransfers(wb, S);
  const cat = (n) => wb.categories.find((c) => c.name === n);
  eq([cat('Housing').kind, cat('Groceries').kind, cat('Dining Out').kind, cat('Transfer').kind, cat('Savings & Investing').kind, cat('Income').kind], ['committed', 'adjustable', 'discretionary', 'transfer', 'savings', 'income']);
  eq(r.report.transactions, kb.accounts.reduce((s, a) => s + a.transactions.length, 0));
  eq(wb.accounts.find((a) => /Visa/.test(a.name)).type, 'credit');
  ok(wb.rules.length === kb.rules.length);
  const total = E.sum(wb.transactions.map((t) => t.amountCents));
  const kTotal = Math.round(kb.accounts.reduce((s, a) => s + a.transactions.reduce((x, t) => x + Math.round(t.amount * 100), 0), 0));
  eq(total, kTotal, 'every cent comes across');
  eq(E.fromKapokBackup({ app: 'kapok-lite' }).ok, false);
});

/* ---------- export ---------- */
t('CSV export quotes commas and quotes and keeps signs', () => {
  const wb = wbWith([{ date: '2026-11-01', description: 'JOE\'S, "BEST" DINER', amountCents: -1250, categoryId: 'dining', catSource: 'user', notes: 'birthday' }]);
  const csv = E.exportCSV(wb, wb.transactions);
  eq(csv.split('\n')[1], '2026-11-01,"JOE\'S, ""BEST"" DINER",-12.50,Dining out,Discretionary,Checking,birthday,');
  const back = E.parseDelimited(csv).rows[1];
  eq(back[1], 'JOE\'S, "BEST" DINER');
});

/* ---------- timing ---------- */
t('performance: 3 years of a busy household analyses quickly', () => {
  const big = D.generate(E, TODAY, S, { months: 35, seed: 7 });
  const t0 = Date.now();
  const cov = E.coverage(big, TODAY);
  E.billsForMonth(big, '2026-11', TODAY, cov); E.yearView(big, 2026, TODAY, cov, new Map()); E.monthSummary(big, '2026-11');
  const ms = Date.now() - t0;
  results.push('     (' + big.transactions.length + ' rows analysed in ' + ms + ' ms)');
  ok(ms < 1500, 'took ' + ms + ' ms');
});

console.log(results.join('\n'));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
