/*!
 * KAPOK Lite — sample household (demo.js)
 * A fictional household, generated fresh relative to today so the current month is always in progress.
 * Deterministic (seeded). All names are invented. Rows go through the real import pipeline, so the
 * sample shows exactly what the app does with a bank download.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KLDemo = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function rng(seed) {
    let a = seed >>> 0;
    return function () { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /** Raw bank-style rows for the sample household: { date, description, amountCents, accountId, pending }. */
  function rawRows(E, today, opts) {
    const R = rng((opts && opts.seed) || 20261128);
    const rand = (lo, hi) => lo + R() * (hi - lo);
    const money = (lo, hi) => Math.round(rand(lo, hi) * 100);
    const pick = (arr) => arr[Math.floor(R() * arr.length)];
    const months = (opts && opts.months) || 9;
    const curKey = E.monthKey(today);
    const firstKey = E.shiftMonth(curKey, -months);
    const start = firstKey + '-01';
    // The data runs through yesterday: the download was made this morning.
    const through = E.addDays(today, -1);
    const rows = [];
    const add = (date, accountId, cents, description, extra) => { if (date < start || date > through) return; rows.push(Object.assign({ date, accountId, amountCents: cents, description }, extra || {})); };
    const dow = (d) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))).getUTCDay();
    const biz = (d) => (dow(d) === 6 ? E.addDays(d, 2) : dow(d) === 0 ? E.addDays(d, 1) : d);
    const day = (key, d) => E.addMonths(key + '-01', 0, d);
    for (let k = 0; k <= months; k++) {
      const key = E.shiftMonth(firstKey, k);
      const mon = +key.slice(5, 7);
      const idx = k; // 0 = first month
      // Fixed essentials
      add(biz(day(key, 1)), 'chk', -164218, 'HEARTHSTONE MORTGAGE ACH PMT');
      add(biz(day(key, 5)), 'chk', -38900, 'TOYOTA FINANCIAL SVCS AUTO PMT');
      add(day(key, 9), 'card', idx >= 6 ? -7500 : -7000, 'BLUEWAVE FIBER INTERNET'); // price change
      add(day(key, 20), 'card', -11842, 'CLEARLINE WIRELESS');
      if (mon === 3 || mon === 9) add(biz(day(key, 14)), 'chk', -61200, 'GUARDIAN AUTO INSURANCE');       // every 6 months
      if ((mon - 1) % 3 === 0) add(biz(day(key, 10)), 'chk', -9600, 'LIFELINE TERM LIFE PREMIUM');        // quarterly
      // Utilities that vary
      const elec = [178, 171, 128, 104, 98, 132, 158, 166, 141, 102, 109, 162][mon - 1] + rand(-6, 6);
      add(day(key, 16 + Math.floor(rand(0, 3))), 'chk', -Math.round(elec * 100), 'PIEDMONT POWER BILL PAY');
      const gas = [96, 88, 64, 41, 28, 22, 21, 22, 26, 38, 61, 89][mon - 1] + rand(-4, 4);
      add(day(key, 22), 'chk', -Math.round(gas * 100), 'PIEDMONT NATURAL GAS');
      add(day(key, 26 + Math.floor(rand(0, 2))), 'chk', -money(52, 71), 'CITY OF OAKDALE WATER SEWER');
      // Subscriptions (predictable but discretionary); Streamflix raised its price
      add(day(key, 12), 'card', idx >= 5 ? -1799 : -1549, 'STREAMFLIX.COM');
      add(day(key, 7), 'card', -1199, 'TUNEBOX MUSIC');
      add(day(key, 3), 'card', -3900, 'IRONWORKS GYM MEMBERSHIP');
      // Savings and income
      add(biz(day(key, 2)), 'chk', -30000, 'ONLINE TRANSFER TO SAVINGS XXXX7781');
      add(biz(day(key, 2)), 'sav', 30000, 'ONLINE TRANSFER FROM CHECKING XXXX0042');
      const d25 = day(key, 25), pd = dow(d25) === 6 ? E.addDays(d25, -1) : dow(d25) === 0 ? E.addDays(d25, -2) : d25;
      add(pd, 'chk', 191240, 'BRIGHTPATH SCHOOLS PAYROLL PPD');
      add(day(key, 18), 'sav', Math.round(rand(9, 14) * 100), 'INTEREST EARNED');
    }
    // Weekly childcare and a biweekly paycheck
    let d = start; while (dow(d) !== 1) d = E.addDays(d, 1);
    for (; d <= through; d = E.addDays(d, 7)) add(d, 'chk', -22500, 'SUNNYSIDE CHILDCARE');
    let pay = start; while (dow(pay) !== 5) pay = E.addDays(pay, 1);
    for (; pay <= through; pay = E.addDays(pay, 14)) add(pay, 'chk', 198750, 'ACME HEALTH PAYROLL DIR DEP');
    // Irregular side income (craft sales payouts)
    for (let p = E.addDays(start, 11); p <= through; p = E.addDays(p, Math.floor(rand(24, 47)))) add(p, 'chk', money(85, 410), 'MAKERSPACE MARKET PAYOUT');
    // Everyday spending on the card
    const grocers = ['GREENLEAF MARKET #0412 OAKDALE', 'THRIFTWAY FOODS 77031'];
    const eats = [['SQ *CORNER COFFEE', 4.5, 9.5], ['TAQUERIA LUNA', 18, 48], ['PIZZA PALACE #12', 22, 41], ['MAIN ST GRILL', 42, 88]];
    for (let g = E.addDays(start, 1); g <= through; g = E.addDays(g, Math.floor(rand(5, 9)))) add(g, 'card', -money(92, 168), pick(grocers));
    for (let x = start; x <= through; x = E.addDays(x, 1)) {
      if (R() < 0.06) add(x, 'card', -money(14, 46), pick(grocers));
      if (R() < 0.3) { const e = pick(eats); add(x, 'card', -money(e[1], e[2]), e[0]); }
      if (R() < 0.09) add(x, 'card', -money(18, 96), 'NORTHPOINT MART #1834');
      if (R() < 0.11) add(x, 'card', -money(9, 82), 'WEBMART MKTPL*' + Math.floor(rand(100, 999)) + 'K' + Math.floor(rand(10, 99)));
      if (R() < 0.03) add(x, 'card', -money(24, 46), 'CINEPLEX 12');
      if (R() < 0.03) add(x, 'card', -money(12, 48), 'CVS/PHARMACY #22');
      if (R() < 0.02) add(x, 'card', -money(30, 70), 'PAWS & CLAWS PET SUPPLY');
    }
    for (let f = E.addDays(start, 2); f <= through; f = E.addDays(f, Math.floor(rand(5, 11)))) add(f, 'card', -money(32, 64), 'QUIKFUEL #3321');
    // Unexpected expenses, a refund and a reimbursement
    const mid = (n) => E.addDays(start, n);
    add(mid(61), 'card', -68420, 'MIDTOWN AUTO REPAIR');
    add(mid(118), 'card', -15000, 'PARKSIDE URGENT CARE');
    add(E.addDays(today, -40), 'chk', -38900, 'COOLAIR HEATING & COOLING');
    add(E.addDays(today, -9), 'card', 3499, 'WEBMART MKTPL REFUND');
    add(E.addDays(today, -15), 'card', -3499, 'WEBMART MKTPL*551K20');
    add(mid(130), 'chk', 6240, 'BRIGHTPATH SCHOOLS EXPENSE REIMB');
    add(mid(95), 'chk', -118000, 'STATE FARM HOMEOWNERS POLICY');
    // Things left for the person to sort
    add(E.addDays(today, -6), 'chk', 8500, 'MOBILE DEPOSIT');
    add(E.addDays(today, -3), 'card', -2865, 'SQ *RIVERBEND FARM STAND');
    add(E.addDays(today, -12), 'chk', -6000, 'VENMO PAYMENT 1032884');
    add(E.addDays(today, -20), 'card', -14399, 'TARGET 00012345');
    // Card payment on the 22nd covers last month's card activity (two legs)
    for (let k = 1; k <= months; k++) {
      const key = E.shiftMonth(firstKey, k);
      const prevKey = E.shiftMonth(key, -1);
      const owed = -rows.filter((r) => r.accountId === 'card' && r.date.slice(0, 7) === prevKey && !/THANK YOU/.test(r.description)).reduce((s, r) => s + r.amountCents, 0);
      const when = biz(day(key, 22));
      add(when, 'chk', -owed, 'VISA CARD PAYMENT ONLINE');
      add(when, 'card', owed, 'PAYMENT THANK YOU');
    }
    // A purchase still pending at the bank
    add(through, 'card', -5210, 'MAIN ST GRILL', { pending: true });
    return rows.filter((r) => r.date <= through).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  /** A complete sample workbook: rows imported through the real pipeline, a plan, bill decisions and a goal. */
  function generate(E, today, starterText, opts) {
    const wb = E.blankWorkbook('sample');
    wb.name = 'Sample household';
    wb.accounts = [
      { id: 'chk', name: 'Everyday Checking', type: 'checking' },
      { id: 'card', name: 'Rewards Visa', type: 'credit' },
      { id: 'sav', name: 'High-Yield Savings', type: 'savings' },
    ];
    // Rules this household made for local merchants the starter list could not know.
    const rule = (keyword, categoryId) => ({ id: 'r-' + E.slug(keyword), keyword, categoryId, source: 'user', createdAt: null });
    wb.rules = [
      rule('greenleaf market', 'groceries'), rule('thriftway foods', 'groceries'), rule('corner coffee', 'dining'), rule('taqueria luna', 'dining'),
      rule('pizza palace', 'dining'), rule('main st grill', 'dining'), rule('northpoint mart', 'household'), rule('webmart', 'shopping'),
      rule('cineplex', 'entertainment'), rule('quikfuel', 'transportation'), rule('hearthstone mortgage', 'housing'), rule('bluewave fiber', 'phone-internet'),
      rule('clearline wireless', 'phone-internet'), rule('guardian auto insurance', 'insurance'), rule('lifeline term life', 'insurance'), rule('piedmont power', 'utilities'),
      rule('piedmont natural gas', 'utilities'), rule('city of oakdale water', 'utilities'), rule('streamflix', 'subscriptions'), rule('tunebox', 'subscriptions'),
      rule('sunnyside childcare', 'childcare'), rule('brightpath schools payroll', 'paycheck'), rule('acme health payroll', 'paycheck'), rule('makerspace market', 'other-income'),
      rule('midtown auto repair', 'transportation'), rule('parkside urgent care', 'health'), rule('coolair heating', 'household'), rule('paws and claws', 'pets'),
      rule('brightpath schools expense reimb', 'health'), rule('ironworks gym', 'subscriptions'),
    ];
    const raw = rawRows(E, today, opts);
    for (const acct of wb.accounts) {
      const built = raw.filter((r) => r.accountId === acct.id).map((r, i) => ({ idx: i, date: r.date, description: r.description, amountCents: r.amountCents, pending: !!r.pending, problems: [], categoryText: '' }));
      const staged = E.stageImport(wb, acct.id, built);
      staged.rows.forEach((r) => { r.include = !r.dupeOf; });
      E.commitImport(wb, staged, acct.id, { name: 'sample-' + acct.id + '.csv', source: 'sample' }, starterText);
    }
    // The household's plan (monthly).
    const plan = { paycheck: 585000, 'other-income': 15000, housing: 164300, 'car-payment': 38900, insurance: 13500, 'phone-internet': 19500, childcare: 97500,
      groceries: 72000, utilities: 24000, transportation: 26000, health: 6000, household: 18000, pets: 6000,
      dining: 42000, shopping: 25000, subscriptions: 7000, entertainment: 6000, giving: 5000, savings: 30000 };
    wb.categories.forEach((c) => { if (plan[c.id] != null) c.planned = plan[c.id]; });
    // Bill decisions: most confirmed, a couple left as suggestions, one bill scheduled by hand.
    const cov = E.coverage(wb, today);
    const det = E.detectRecurring(wb, { asOf: cov.through });
    const confirm = /HEARTHSTONE|TOYOTA|CLEARLINE|BLUEWAVE|PIEDMONT POWER|SUNNYSIDE|GUARDIAN|STREAMFLIX|LIFELINE/;
    wb.billDecisions = det.found.filter((b) => confirm.test(b.matchKey)).map((b) => ({ id: b.id, status: 'confirmed', overrides: {}, snapshot: Object.assign({}, b, { history: [] }) }));
    const taxDate = (E.monthKey(today).slice(0, 4)) + '-12-15' >= today ? E.monthKey(today).slice(0, 4) + '-12-15' : (+E.monthKey(today).slice(0, 4) + 1) + '-12-15';
    wb.billDecisions.push({ id: 'man-property-tax', status: 'confirmed', overrides: {}, manual: { id: 'man-property-tax', name: 'County property tax', matchKey: 'OAKDALE COUNTY TAX', categoryId: 'housing', cadence: 'annual', amountCents: 124000, anchorDate: taxDate, anchorDay: 15, nextDate: taxDate, lastDate: null, accountId: 'chk', billLike: true } });
    // A goal to plan toward (not applied to the budget).
    wb.goals = [{ id: 'g-emergency', name: 'Emergency fund', targetCents: 600000, savedCents: 240000, monthlyCents: 30000, baseline: 'average', cuts: { dining: 12000, shopping: 8000, subscriptions: 1199 }, appliedAt: null }];
    wb.settings.lastBackupAt = null;
    return wb;
  }

  /** A bank file for trying the importer in the sample: recent rows (already in the sample) plus new ones. */
  function sampleCSV(E, wb, today) {
    const recent = wb.transactions.filter((t) => t.accountId === 'card' && t.date >= E.addDays(today, -10) && !t.pending).slice(-6);
    const lines = ['Transaction Date,Post Date,Description,Category,Type,Amount'];
    const fmt = (iso) => iso.slice(5, 7) + '/' + iso.slice(8, 10) + '/' + iso.slice(0, 4);
    for (const t of recent) lines.push([fmt(t.date), fmt(t.date), '"' + t.description + '"', 'Shopping', t.amountCents < 0 ? 'Sale' : 'Return', (t.amountCents / 100).toFixed(2)].join(','));
    // The same pending purchase, now posted with a tip, and some new activity.
    const pend = wb.transactions.find((t) => t.pending);
    if (pend) lines.push([fmt(today), fmt(today), '"' + pend.description + '"', 'Food & Drink', 'Sale', ((pend.amountCents - 900) / 100).toFixed(2)].join(','));
    lines.push([fmt(today), fmt(today), '"KROGER #0221"', 'Groceries', 'Sale', '-64.18'].join(','));
    lines.push([fmt(today), fmt(today), '"SHELL OIL 57442"', 'Gas', 'Sale', '-41.07'].join(','));
    lines.push([fmt(today), fmt(today), '"AMAZON MKTPL*2K4L9"', 'Shopping', 'Sale', '-27.99'].join(','));
    lines.push([fmt(today), fmt(today), '"AMAZON MKTPL*2K4L9"', 'Shopping', 'Sale', '-27.99'].join(','));
    lines.push([fmt(today), fmt(today), '"BLUE RIDGE BOOKSHOP"', 'Shopping', 'Sale', '-18.40'].join(','));
    return lines.join('\n') + '\n';
  }
  return { rawRows, generate, sampleCSV };
});
