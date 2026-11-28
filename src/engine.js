/*!
 * KAPOK Lite — calculation engine (engine.js)
 * Pure functions: no DOM, no network, no randomness. Money is integer cents everywhere.
 * Sign convention (same as KAPOK Base and Spending Freedom): amountCents < 0 = money out, > 0 = money in.
 * Spending priorities keep KAPOK Base's saved values (committed / adjustable / discretionary) so data can
 * move between the apps; only the labels shown here differ.
 * Runs in the browser (window.KLEngine) and in Node (require('./engine.js')).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KLEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Utilities
   * ------------------------------------------------------------------ */
  const sum = (a) => a.reduce((s, n) => s + n, 0);
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const median = (nums) => { if (!nums.length) return 0; const s = nums.slice().sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const mean = (nums) => (nums.length ? sum(nums) / nums.length : 0);
  const stdev = (nums) => { if (nums.length < 2) return 0; const m = mean(nums); return Math.sqrt(sum(nums.map((n) => (n - m) ** 2)) / (nums.length - 1)); };
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const titleCase = (s) => String(s).toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  let idCounter = 0;
  const newId = (p) => (p || 'x') + Date.now().toString(36) + (++idCounter).toString(36) + Math.random().toString(36).slice(2, 6);

  /** "$1,234.56", "(75.00)", "75.00 DR", "-1 234,5"→ cents. NaN when unreadable. (KAPOK Base Normalizer.parseAmount, in cents.) */
  function toCents(input) {
    if (input == null) return NaN;
    if (typeof input === 'number') return Number.isFinite(input) ? Math.round(+(input * 100).toFixed(6)) : NaN;
    let s = String(input).trim();
    if (!s) return NaN;
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    if (/\bDR$/i.test(s)) { neg = true; s = s.replace(/\bDR$/i, ''); }
    let pos = false;
    if (/\bCR$/i.test(s)) { pos = true; s = s.replace(/\bCR$/i, ''); }
    s = s.replace(/[$£€¥\s"'\u2212]/g, (c) => (c === '\u2212' ? '-' : ''));
    if (/^[+-]?\d{1,3}(\.\d{3})+,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); // 1.234,56
    else s = s.replace(/,/g, '');
    if (s.endsWith('-')) { neg = true; s = s.slice(0, -1); }
    if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    let n = parseFloat(s);
    if (!Number.isFinite(n)) return NaN;
    if (neg) n = -Math.abs(n); else if (pos) n = Math.abs(n);
    return Math.round(+(n * 100).toFixed(6));
  }

  /* ------------------------------------------------------------------ *
   * Dates (ISO "YYYY-MM-DD"; calendar math in UTC to avoid DST drift)
   * ------------------------------------------------------------------ */
  const DAY_MS = 86400000;
  const parseISO = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const toISO = (ms) => new Date(ms).toISOString().slice(0, 10);
  const addDays = (iso, n) => toISO(parseISO(iso) + n * DAY_MS);
  const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / DAY_MS);
  const daysInMonth = (y, m0) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
  const monthsBetween = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
  const isISO = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && validYMD(+s.slice(0, 4), +s.slice(5, 7), +s.slice(8, 10));
  function validYMD(y, m, d) { return Number.isInteger(y) && y >= 1900 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m - 1); }
  function addMonths(iso, n, anchorDay) {
    let y = +iso.slice(0, 4), m = +iso.slice(5, 7) - 1 + n;
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    return toISO(Date.UTC(y, m, Math.min(anchorDay || +iso.slice(8, 10), daysInMonth(y, m))));
  }
  function localToday(now) {
    const d = now || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  const monthKey = (iso) => iso.slice(0, 7);
  const monthStart = (key) => key + '-01';
  const monthEnd = (key) => key + '-' + String(daysInMonth(+key.slice(0, 4), +key.slice(5, 7) - 1)).padStart(2, '0');
  const shiftMonth = (key, n) => addMonths(key + '-01', n, 1).slice(0, 7);
  const MONTH_NAMES = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const ymd = (y, m, d) => (validYMD(y, m, d) ? y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0') : '');

  /**
   * Bank dates → ISO, never guessing past the calendar (no new Date(string) fallback; KAPOK Base rule).
   * fmt: 'mdy' (US, default) | 'dmy' | 'ymd'. ISO and month names are read whatever fmt says.
   */
  function parseDate(str, fmt) {
    if (str == null) return '';
    const s = String(str).trim().replace(/\s+\d{1,2}:\d{2}(:\d{2})?(\s?[AP]M)?$/i, '');
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/);
    if (m) return ymd(+m[1], +m[2], +m[3]);
    m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (m) return ymd(+m[1], +m[2], +m[3]);
    m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2}|\d{4})$/);
    if (m) {
      const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
      return fmt === 'dmy' ? ymd(y, +m[2], +m[1]) : ymd(y, +m[1], +m[2]);
    }
    const mon = (name) => { const l = String(name).toLowerCase(); return l.startsWith('sept') ? 9 : MONTH_NAMES[l.slice(0, 3)] || 0; };
    m = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/);
    if (m && mon(m[1])) return ymd(+m[3], mon(m[1]), +m[2]);
    m = s.match(/^(\d{1,2})[\s-]([A-Za-z]{3,9})\.?[\s-](\d{2,4})$/);
    if (m && mon(m[2])) return ymd(m[3].length === 2 ? 2000 + +m[3] : +m[3], mon(m[2]), +m[1]);
    return '';
  }

  /* ------------------------------------------------------------------ *
   * Categories and spending priorities
   * ------------------------------------------------------------------ */
  const KINDS = ['income', 'committed', 'adjustable', 'discretionary', 'savings', 'transfer'];
  const SPENDING = ['committed', 'adjustable', 'discretionary'];
  const KIND_LABEL = {
    income: 'Income', committed: 'Fixed essentials', adjustable: 'Flexible essentials', discretionary: 'Discretionary',
    savings: 'Savings (not spending)', transfer: 'Transfer (not spending)', unsorted: 'Not sorted yet',
  };
  const KIND_SHORT = { income: 'Income', committed: 'Fixed', adjustable: 'Flexible', discretionary: 'Discretionary', savings: 'Savings', transfer: 'Transfer', unsorted: 'Unsorted' };
  // KAPOK Base's own wording for the same three groups (Spending Priorities).
  const KAPOK_LABEL = { committed: 'Essential — least likely to change', adjustable: 'Essential — flexible', discretionary: 'Discretionary — flexible' };
  const KIND_HELP = {
    committed: 'About the same every month and set by a bill, lease, loan or contract. Least likely to change.',
    adjustable: 'You need it, but the amount moves and you can lower it with effort.',
    discretionary: 'Nice to have. The easiest place to cut when you are saving for something. Discretionary means you choose it, not that it matters less.',
    income: 'Money coming in: paychecks and other income.',
    savings: 'Money you move into savings. Not spending, but part of your plan.',
    transfer: 'Money moving between your own accounts, like paying the credit card. Never counted as spending or income.',
  };

  const DEFAULT_CATEGORIES = [
    ['paycheck', 'Paycheck', 'income', false, 'Take-home pay after taxes'],
    ['other-income', 'Other income', 'income', false, 'Side work, interest, gifts, money back you keep'],
    ['housing', 'Rent or mortgage', 'committed', true, 'Rent, mortgage, HOA'],
    ['car-payment', 'Car payment', 'committed', true, 'Auto loan or lease'],
    ['insurance', 'Insurance', 'committed', true, 'Auto, home, life, health premiums'],
    ['phone-internet', 'Phone and internet', 'committed', true, 'Cell plan, internet, cable'],
    ['childcare', 'Childcare and school', 'committed', true, 'Daycare, tuition, school fees'],
    ['debt', 'Debt payments', 'committed', true, 'Student loans and other minimum payments'],
    ['groceries', 'Groceries', 'adjustable', false, 'Food you cook at home'],
    ['utilities', 'Utilities', 'adjustable', true, 'Electric, gas, water, trash — needed, but the bill moves'],
    ['transportation', 'Gas and transportation', 'adjustable', false, 'Fuel, transit, parking, car repairs'],
    ['health', 'Health and pharmacy', 'adjustable', false, 'Copays, prescriptions, dental, vision'],
    ['household', 'Home and household', 'adjustable', false, 'Supplies, repairs, home services'],
    ['pets', 'Pet care', 'adjustable', false, 'Food, vet, supplies'],
    ['dining', 'Dining out', 'discretionary', false, 'Restaurants, takeout, coffee'],
    ['shopping', 'Shopping', 'discretionary', false, 'Clothes, online orders, gadgets'],
    ['subscriptions', 'Subscriptions and memberships', 'discretionary', true, 'Streaming, apps, gym. Predictable, but optional'],
    ['entertainment', 'Entertainment', 'discretionary', false, 'Movies, events, hobbies'],
    ['travel', 'Travel', 'discretionary', false, 'Flights, hotels, rental cars'],
    ['personal', 'Personal care', 'discretionary', false, 'Haircuts, beauty, spa'],
    ['giving', 'Gifts and giving', 'discretionary', false, 'Gifts, donations, giving. Move it to Fixed if giving is a firm commitment for you'],
    ['fees', 'Fees and other', 'discretionary', false, 'Bank fees, interest charges, anything else'],
    ['savings', 'Savings transfers', 'savings', false, 'Money moved into savings or investing'],
    ['transfer', 'Transfers', 'transfer', false, 'Between your own accounts'],
    ['card-payment', 'Credit card payments', 'transfer', false, 'Paying the card. The purchases are counted, so the payment is not'],
  ];
  const defaultCategories = () => DEFAULT_CATEGORIES.map(([id, name, kind, bill, note]) => ({ id, name, kind, bill, note, planned: null }));

  /* ------------------------------------------------------------------ *
   * Merchants, keyword rules (KAPOK Base RuleEngine), starter bank
   * ------------------------------------------------------------------ */
  /** Normalized merchant key for grouping, recurring detection and transfer matching (Spending Freedom). */
  function merchantKey(desc) {
    let s = String(desc || '').toUpperCase();
    s = s.replace(/^(PENDING|POS|ACH|DEBIT|CREDIT|CHECKCARD|PURCHASE|RECURRING)\b[\s:-]*/g, '')
      .replace(/^(SQ|TST|PP|PAYPAL|SP|DD|IC)\s?\*\s?/, '')
      .replace(/[#*]\s*[\w-]*\d[\w-]*/g, ' ')
      .replace(/\b[\w-]*\d[\w-]*\b/g, ' ')
      .replace(/\b(POS|DEBIT|PURCHASE|ACH|CHECKCARD|RECURRING|WEB|PPD|CCD|ID|PMT|BILL PAY|ONLINE|COM|NET|ORG|WWW|INC|LLC)\b/g, ' ')
      .replace(/[^A-Z&' ]+/g, ' ').replace(/\s+/g, ' ').trim();
    return s.split(' ').filter((w) => /[A-Z]/.test(w)).slice(0, 3).join(' ');
  }
  const displayMerchant = (desc) => titleCase(merchantKey(desc)) || String(desc || '').trim();
  function commonPrefix(a, b) { const x = a.split(' '), y = b.split(' '), o = []; for (let i = 0; i < Math.min(x.length, y.length) && x[i] === y[i]; i++) o.push(x[i]); return o.join(' '); }
  function relatedKeys(a, b) { if (!a || !b) return false; if (a === b) return true; const p = commonPrefix(a, b); return !!p && (p === a || p === b || p.split(' ').length >= 2); }

  const normText = (s) => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
  /** Prepare keyword rules: longest first; short keywords only match whole words (KAPOK Base FLAT_MATCH_MIN). */
  function prepareRules(rules, strict) {
    const esc = (k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return (rules || []).map((r) => {
      const k = normText(r.keyword);
      const flat = k.replace(/\s+/g, '');
      // Your own rules match anywhere (KAPOK Base). The built-in list is stricter: a keyword must start a
      // word, and short ones must be the whole word, so "mobil" never matches "MOBILE DEPOSIT".
      const wordRe = flat.length <= 5 ? new RegExp('(^|\\s)' + esc(k) + '(\\s|$)') : strict ? new RegExp('(^|\\s)' + esc(k)) : null;
      return { rule: r, k, flat, useFlat: strict ? k.includes(' ') && flat.length >= 8 : flat.length >= 5, wordRe };
    }).filter((r) => r.k).sort((a, b) => b.k.length - a.k.length);
  }
  function matchRule(description, prepared) {
    const d = normText(description);
    if (!d) return null;
    const flat = d.replace(/\s+/g, '');
    for (const r of prepared) {
      if (r.wordRe) { if (r.wordRe.test(d) || (r.useFlat && flat.includes(r.flat))) return r.rule; continue; }
      if (d.includes(r.k) || (r.useFlat && flat.includes(r.flat))) return r.rule;
    }
    return null;
  }
  /** The keyword a "remember this merchant" rule should use. */
  const ruleKeywordFor = (desc) => normText(merchantKey(desc)) || normText(desc).split(' ').slice(0, 3).join(' ');

  let starterCache = null;
  function starterRules(text) {
    if (starterCache && starterCache.text === text) return starterCache.prepared;
    const rules = String(text || '').split('\n').filter(Boolean).map((l) => { const [keyword, categoryId, tier] = l.split('|'); return { keyword, categoryId, tier }; });
    starterCache = { text, prepared: prepareRules(rules, true) };
    return starterCache.prepared;
  }

  /* ------------------------------------------------------------------ *
   * Workbook shape
   * ------------------------------------------------------------------ */
  const ACCOUNT_TYPES = { checking: 'Checking', savings: 'Savings', credit: 'Credit card', cash: 'Cash', loan: 'Loan', other: 'Other' };
  function blankWorkbook(kind) {
    return {
      app: 'kapok-lite', schema: 1, kind: kind || 'personal',
      createdAt: new Date().toISOString(),
      accounts: [{ id: 'acct-checking', name: 'Checking', type: 'checking' }],
      categories: defaultCategories(),
      transactions: [], rules: [], billDecisions: [], goals: [], imports: [], mappings: {},
      settings: { lastBackupAt: null },
    };
  }
  const isActive = (t) => !!t && !t.deleted;
  const catMap = (wb) => new Map((wb.categories || []).map((c) => [c.id, c]));
  const acctMap = (wb) => new Map((wb.accounts || []).map((a) => [a.id, a]));

  /** What a row counts as: a category kind, a per-row spending priority override, or 'unsorted'. */
  function kindOf(t, cats) {
    const c = t.categoryId ? cats.get(t.categoryId) : null;
    if (!c) return 'unsorted';
    if (SPENDING.includes(c.kind) && t.priority && SPENDING.includes(t.priority)) return t.priority;
    return c.kind;
  }

  /* ------------------------------------------------------------------ *
   * Categorizing new rows
   * ------------------------------------------------------------------ */
  /**
   * Context for categorizing: the person's rules, the starter bank, and what each merchant has been
   * sorted as before (for refunds and suggestions).
   */
  function categorizeContext(wb, starterText) {
    const cats = catMap(wb);
    const history = new Map(); // merchantKey|dir → { counts }
    for (const t of wb.transactions || []) {
      if (!isActive(t) || !t.categoryId || !['user', 'rule', 'kapok', 'csv'].includes(t.catSource)) continue;
      const k = merchantKey(t.description);
      if (!k) continue;
      const hk = k + '|' + (t.amountCents < 0 ? 'out' : 'in');
      const e = history.get(hk) || { counts: {}, total: 0 };
      e.counts[t.categoryId] = (e.counts[t.categoryId] || 0) + 1; e.total++;
      history.set(hk, e);
    }
    const historyList = Array.from(history.entries()).map(([hk, e]) => ({ key: hk.split('|')[0], dir: hk.split('|')[1], e }));
    return { cats, user: prepareRules(wb.rules), starter: starterRules(starterText), history, historyList };
  }
  /** What this merchant's purchases were sorted as, allowing for "REFUND"/"RETURN" added to the name. */
  function purchaseHistoryFor(ctx, key) {
    const k = key.replace(/\b(REFUND|RETURN|RETURNS|REVERSAL|CREDIT|CR|ADJ|ADJUSTMENT)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (!k) return null;
    const exact = ctx.history.get(k + '|out');
    if (exact) return exact;
    const merged = { counts: {}, total: 0 };
    for (const h of ctx.historyList || []) {
      if (h.dir !== 'out' || !relatedKeys(h.key, k)) continue;
      for (const id of Object.keys(h.e.counts)) { merged.counts[id] = (merged.counts[id] || 0) + h.e.counts[id]; merged.total += h.e.counts[id]; }
    }
    return merged.total ? merged : null;
  }
  function clearWinner(e, minTotal) {
    if (!e || e.total < (minTotal || 1)) return null;
    let best = null;
    for (const id of Object.keys(e.counts)) if (!best || e.counts[id] > e.counts[best]) best = id;
    return best && e.counts[best] / e.total >= 0.8 ? best : null;
  }
  const REFUND_RE = /\b(REFUND|RETURN|REVERSAL|CREDIT VOUCHER|MERCHANT CREDIT)\b/i;
  /**
   * Decide a category for a new row. Order: the person's rule → refund of a known merchant →
   * starter bank (automatic or suggested) → this merchant's history (suggested) → nothing.
   * Returns { categoryId, catSource, suggestId, suggestWhy }.
   */
  function categorize(t, ctx) {
    const none = { categoryId: null, catSource: null, suggestId: null, suggestWhy: null };
    const out = t.amountCents < 0;
    const valid = (id) => id && ctx.cats.has(id);
    const kind = (id) => (ctx.cats.get(id) || {}).kind;
    const rule = matchRule(t.description, ctx.user);
    if (rule && valid(rule.categoryId)) return { categoryId: rule.categoryId, catSource: 'rule', suggestId: null, suggestWhy: null, ruleId: rule.id };
    const key = merchantKey(t.description);
    if (!out && key) {
      const prev = clearWinner(purchaseHistoryFor(ctx, key), 1);
      if (prev && SPENDING.includes(kind(prev))) return { categoryId: prev, catSource: 'refund', suggestId: null, suggestWhy: null };
    }
    const s = matchRule(t.description, ctx.starter);
    if (s && valid(s.categoryId)) {
      const k = kind(s.categoryId);
      const fits = !((k === 'income' && out) || (k === 'savings' && !out));
      if (fits) {
        if (!out && SPENDING.includes(k)) return Object.assign(none, { suggestId: s.categoryId, suggestWhy: 'Money back from a ' + (ctx.cats.get(s.categoryId).name.toLowerCase()) + ' merchant: a refund?' });
        if (s.tier === 'a') return { categoryId: s.categoryId, catSource: 'auto', suggestId: null, suggestWhy: null };
        return Object.assign(none, { suggestId: s.categoryId, suggestWhy: 'Matched “' + s.keyword + '”, which could mean more than one thing.' });
      }
    }
    const h = key ? clearWinner(ctx.history.get(key + '|' + (out ? 'out' : 'in')), 2) : null;
    if (h) return Object.assign(none, { suggestId: h, suggestWhy: 'You sorted ' + titleCase(key) + ' this way before.' });
    if (!out && REFUND_RE.test(t.description || '')) return Object.assign(none, { suggestWhy: 'Looks like a refund. Pick the category of the original purchase so it comes off that spending.' });
    return none;
  }

  /* ------------------------------------------------------------------ *
   * Transfers between your own accounts (one-to-one, same amount, ±4 days)
   * ------------------------------------------------------------------ */
  const TRANSFER_WORDS = /\b(TRANSFER|XFER|PAYMENT|PMT|THANK YOU|AUTOPAY|AUTO PAY|TO SAV|FROM SAV|TO CHK|FROM CHK|SAVINGS|CHECKING|ONLINE BANKING|E-?PAYMENT|CRCARDPMT)\b/i;
  /** Rows the automatic transfer pass may set or reset. A person's decision is never touched. */
  const pairEligible = (t) => isActive(t) && !t.pending && (t.catSource == null || t.catSource === 'auto' || t.catSource === 'transfer');
  function detectTransferPairs(wb, windowDays) {
    const win = windowDays == null ? 4 : windowDays;
    const accts = acctMap(wb);
    const act = (wb.transactions || []).filter(pairEligible);
    const ins = new Map();
    for (const t of act) if (t.amountCents > 0) { if (!ins.has(t.amountCents)) ins.set(t.amountCents, []); ins.get(t.amountCents).push(t); }
    const used = new Set(), pairs = [];
    for (const o of act.filter((t) => t.amountCents < 0).sort(byDate)) {
      const from = accts.get(o.accountId) || {};
      const cands = (ins.get(-o.amountCents) || []).filter((i) => !used.has(i.id) && i.accountId !== o.accountId && Math.abs(daysBetween(o.date, i.date)) <= win).filter((i) => {
        const to = accts.get(i.accountId) || {};
        const worded = TRANSFER_WORDS.test(o.description || '') || TRANSFER_WORDS.test(i.description || '');
        const structural = ['credit', 'savings', 'loan'].includes(to.type) && ['checking', 'savings'].includes(from.type);
        return worded || structural;
      });
      if (!cands.length) continue;
      cands.sort((a, b) => Math.abs(daysBetween(o.date, a.date)) - Math.abs(daysBetween(o.date, b.date)));
      const i = cands[0];
      used.add(i.id);
      const to = accts.get(i.accountId) || {};
      const kind = to.type === 'credit' ? 'card' : to.type === 'loan' ? 'loan' : to.type === 'savings' && from.type !== 'savings' ? 'savings' : 'internal';
      pairs.push({ outId: o.id, inId: i.id, kind });
    }
    return pairs;
  }
  function catIdOfKind(wb, preferredId, kind) {
    const cats = wb.categories || [];
    const c = cats.find((x) => x.id === preferredId) || cats.find((x) => x.kind === kind);
    return c ? c.id : null;
  }
  /** Re-pair transfers after any import or edit. Returns how many rows changed. */
  function recheckTransfers(wb, starterText) {
    const pairs = detectTransferPairs(wb);
    const byId = new Map(wb.transactions.map((t) => [t.id, t]));
    const wanted = new Map();
    const xfer = catIdOfKind(wb, 'transfer', 'transfer'), card = catIdOfKind(wb, 'card-payment', 'transfer');
    const sav = catIdOfKind(wb, 'savings', 'savings'), debt = catIdOfKind(wb, 'debt', 'committed');
    for (const p of pairs) {
      const outCat = p.kind === 'card' ? card : p.kind === 'savings' ? sav : p.kind === 'loan' ? debt : xfer;
      const inCat = p.kind === 'card' ? card : xfer;
      wanted.set(p.outId, { cat: outCat, pairId: p.inId, kind: p.kind });
      wanted.set(p.inId, { cat: inCat, pairId: p.outId, kind: p.kind });
    }
    let changed = 0;
    const ctx = categorizeContext(wb, starterText);
    for (const t of wb.transactions) {
      const w = wanted.get(t.id);
      if (w) {
        if (t.categoryId !== w.cat || t.pairId !== w.pairId || t.catSource !== 'transfer') {
          Object.assign(t, { categoryId: w.cat, catSource: 'transfer', pairId: w.pairId, transferKind: w.kind, suggestId: null, suggestWhy: null });
          changed++;
        }
      } else if (t.catSource === 'transfer' || (t.pairId && pairEligible(t))) {
        // Its other half is gone: sort it again from scratch.
        const r = categorize(t, ctx);
        Object.assign(t, { categoryId: r.categoryId, catSource: r.catSource, suggestId: r.suggestId, suggestWhy: r.suggestWhy, pairId: null, transferKind: null });
        changed++;
      } else if (t.pairId && !byId.has(t.pairId)) { t.pairId = null; changed++; }
    }
    return changed;
  }

  /* ------------------------------------------------------------------ *
   * Coverage: how far the recorded history reaches (overall and per account)
   * ------------------------------------------------------------------ */
  function coverage(wb, today) {
    const per = new Map();
    for (const t of wb.transactions || []) {
      if (!isActive(t) || t.pending || !t.date || t.date > today) continue;
      let a = per.get(t.accountId);
      if (!a) { a = { accountId: t.accountId, first: t.date, through: t.date, count: 0, days: new Set() }; per.set(t.accountId, a); }
      if (t.date < a.first) a.first = t.date;
      if (t.date > a.through) a.through = t.date;
      a.count++; a.days.add(t.date);
    }
    let start = null, through = null;
    const accounts = [];
    for (const a of per.values()) {
      if (!start || a.first < start) start = a.first;
      if (!through || a.through > through) through = a.through;
      const recent = Array.from(a.days).filter((d) => d >= addDays(a.through, -90)).sort();
      const gaps = [];
      for (let i = 1; i < recent.length; i++) gaps.push(daysBetween(recent[i - 1], recent[i]));
      accounts.push({ accountId: a.accountId, first: a.first, through: a.through, count: a.count, usualGapDays: gaps.length >= 3 ? median(gaps) : null });
    }
    // An account in regular use that stops well before the others was probably not downloaded.
    const behind = accounts.filter((a) => through && a.usualGapDays != null && daysBetween(a.through, through) > Math.max(7, 4 * a.usualGapDays));
    const daysSince = through ? daysBetween(through, today) : null;
    const level = daysSince == null ? 'missing' : daysSince <= 3 ? 'fresh' : daysSince <= 10 ? 'stale' : 'old';
    return { start, through, daysSince, level, accounts, behind, byAccount: new Map(accounts.map((a) => [a.accountId, a])) };
  }
  const GRACE = 3;
  /** Is a month fully recorded? Months the data only partly covers are kept out of averages. */
  function monthInfo(key, cov, today) {
    const start = monthStart(key), end = monthEnd(key), tk = monthKey(today);
    const out = { key, start, end, status: 'complete', complete: false, inProgress: false, reasons: [] };
    if (key > tk) { out.status = 'future'; return out; }
    if (key === tk && cov.start && cov.start <= end && cov.through < start) { Object.assign(out, { status: 'in-progress', inProgress: true }); out.reasons.push('Nothing is recorded for this month yet.'); return out; }
    if (!cov.start || cov.start > end || cov.through < start) { out.status = 'none'; return out; }
    if (key === tk) { out.status = 'in-progress'; out.inProgress = true; out.reasons.push('This month is still going.'); }
    if (cov.start > addDays(start, GRACE)) { if (out.status === 'complete') out.status = 'partial'; out.reasons.push('Your history starts ' + cov.start + '.'); }
    const endCheck = key === tk ? today : end;
    if (cov.through < addDays(endCheck, -(key === tk ? 7 : 2))) { if (out.status === 'complete') out.status = 'partial'; out.reasons.push('Your data stops ' + cov.through + '.'); }
    for (const a of cov.accounts) {
      if (a.first > end || a.usualGapDays == null) continue;
      if (a.through < end && daysBetween(a.through, endCheck) > Math.max(7, 4 * a.usualGapDays)) {
        if (out.status === 'complete') out.status = 'partial';
        out.reasons.push('ACCOUNT:' + a.accountId + ':' + a.through);
      }
    }
    out.complete = out.status === 'complete';
    return out;
  }

  /* ------------------------------------------------------------------ *
   * Month totals
   * ------------------------------------------------------------------ */
  /**
   * One month's actuals. Spending is NET of refunds (a refund lowers its category). Transfers and
   * savings never count as spending; unsorted money out is still counted in "spent", separately.
   */
  function monthSummary(wb, key) {
    const cats = catMap(wb);
    const s = { key, income: 0, committed: 0, adjustable: 0, discretionary: 0, savings: 0, transferIn: 0, transferOut: 0, unsortedOut: 0, unsortedIn: 0,
      refunds: 0, byCategory: new Map(), counts: { rows: 0, unsorted: 0, suggested: 0, pending: 0, cardPaymentsOneLeg: 0 }, cardPayments: 0 };
    for (const t of wb.transactions || []) {
      if (!isActive(t) || !t.date || t.date.slice(0, 7) !== key) continue;
      s.counts.rows++;
      if (t.pending) s.counts.pending++;
      const k = kindOf(t, cats);
      const a = t.amountCents;
      if (k === 'unsorted') {
        s.counts.unsorted++; if (t.suggestId) s.counts.suggested++;
        if (a < 0) s.unsortedOut += -a; else s.unsortedIn += a;
        continue;
      }
      const prev = s.byCategory.get(t.categoryId) || 0;
      if (k === 'income') { s.income += a; s.byCategory.set(t.categoryId, prev + a); }
      else if (k === 'transfer') {
        if (a < 0) s.transferOut += -a; else s.transferIn += a;
        if (t.categoryId === 'card-payment' && a < 0) { s.cardPayments += -a; if (!t.pairId) s.counts.cardPaymentsOneLeg++; }
      } else {
        s[k] += -a; s.byCategory.set(t.categoryId, prev - a);
        if (a > 0 && SPENDING.includes(k)) s.refunds += a;
      }
    }
    s.spending = s.committed + s.adjustable + s.discretionary;
    s.spent = s.spending + s.unsortedOut;
    s.leftAfterSpending = s.income - s.spent;
    return s;
  }
  /** Net cents per category for every month (for Year view and averages). */
  function categoryMonthTable(wb) {
    const cats = catMap(wb);
    const table = new Map(); // catId → Map(monthKey → cents)
    for (const t of wb.transactions || []) {
      if (!isActive(t) || !t.date || !t.categoryId || !cats.has(t.categoryId)) continue;
      const k = kindOf(t, cats);
      const id = t.categoryId;
      const sign = k === 'income' || k === 'transfer' ? 1 : -1;
      const m = t.date.slice(0, 7);
      if (!table.has(id)) table.set(id, new Map());
      const row = table.get(id);
      row.set(m, (row.get(m) || 0) + sign * t.amountCents);
    }
    return table;
  }
  /** The last n complete months before (not including) the month of `today`. */
  function recentCompleteMonths(cov, today, n) {
    const out = [];
    let k = shiftMonth(monthKey(today), -1);
    for (let guard = 0; guard < 36 && out.length < n; guard++, k = shiftMonth(k, -1)) {
      const mi = monthInfo(k, cov, today);
      if (mi.status === 'none') break;
      if (mi.complete) out.push(k);
    }
    return out;
  }
  /** Average net cents per category over the given months (a month with nothing counts as zero). */
  function categoryAverages(table, months) {
    const out = new Map();
    if (!months.length) return out;
    for (const [id, row] of table) out.set(id, Math.round(sum(months.map((m) => row.get(m) || 0)) / months.length));
    return out;
  }

  /* ------------------------------------------------------------------ *
   * Recurring bills (adapted from Spending Freedom)
   * ------------------------------------------------------------------ */
  const CADENCES = {
    weekly: { step: 7, min: 5, max: 9, perMonth: 52 / 12, match: 3, need: 8, minIntervals: 3, label: 'Weekly' },
    biweekly: { step: 14, min: 12, max: 17, perMonth: 26 / 12, match: 5, need: 6, minIntervals: 3, label: 'Every 2 weeks' },
    monthly: { months: 1, min: 25, max: 36, perMonth: 1, match: 8, need: 5, minIntervals: 2, label: 'Monthly' },
    quarterly: { months: 3, min: 80, max: 100, perMonth: 1 / 3, match: 15, need: 3, minIntervals: 1, label: 'Every 3 months' },
    semiannual: { months: 6, min: 168, max: 196, perMonth: 1 / 6, match: 20, need: 2, minIntervals: 1, label: 'Every 6 months' },
    annual: { months: 12, min: 350, max: 380, perMonth: 1 / 12, match: 25, need: 2, minIntervals: 1, label: 'Yearly' },
  };
  const CADENCE_ORDER = ['weekly', 'biweekly', 'monthly', 'quarterly', 'semiannual', 'annual'];
  const monthlyEquivalent = (cents, cadence) => Math.round(cents * ((CADENCES[cadence] || {}).perMonth || 1));

  function occurrencesBetween(ob, from, to) {
    const c = CADENCES[ob.cadence];
    if (!c || !ob.anchorDate || from > to) return [];
    const out = [];
    if (c.months) {
      const anchorDay = ob.anchorDay || +ob.anchorDate.slice(8, 10);
      let k = Math.floor(monthsBetween(ob.anchorDate, from) / c.months) - 1;
      for (let g = 0; g < 600; g++, k++) { const d = addMonths(ob.anchorDate, k * c.months, anchorDay); if (d > to) break; if (d >= from) out.push(d); }
    } else {
      let k = Math.floor(daysBetween(ob.anchorDate, from) / c.step) - 1;
      for (let g = 0; g < 2000; g++, k++) { const d = addDays(ob.anchorDate, k * c.step); if (d > to) break; if (d >= from) out.push(d); }
    }
    return out;
  }
  function nextAfter(ob, date) {
    const from = addDays(date, CADENCES[ob.cadence].match + 1);
    return occurrencesBetween(ob, from, addDays(from, 800))[0] || null;
  }

  /** Is this category one whose payments look like bills (fixed essentials, utilities, subscriptions)? */
  const billLikeCat = (c) => !!c && (c.kind === 'committed' || !!c.bill);

  /**
   * Look for charges that repeat on a schedule. Candidates are money out in a spending category
   * (or not sorted yet). Bill-like categories may vary in amount (utilities); anything else must be
   * steady (a subscription), so weekly grocery runs never look like a bill.
   * Returns { found: [...], unscheduled: [...] } where unscheduled lists fixed-essential merchants
   * that have no clear schedule yet ("insufficient history").
   */
  function detectRecurring(wb, opts) {
    const cats = catMap(wb);
    const asOf = (opts && opts.asOf) || localToday();
    const groups = new Map();
    for (const t of wb.transactions || []) {
      if (!isActive(t) || t.pending || t.amountCents >= 0 || t.date > asOf) continue;
      const k = kindOf(t, cats);
      if (!(SPENDING.includes(k) || k === 'unsorted')) continue;
      const key = merchantKey(t.description);
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, { key, list: [] });
      groups.get(key).list.push(t);
    }
    const typical = (list) => median(list.map((t) => -t.amountCents));
    const sorted = Array.from(groups.values()).sort((a, b) => a.key.split(' ').length - b.key.split(' ').length || (a.key < b.key ? -1 : 1));
    const clusters = [];
    for (const g of sorted) {
      const m = typical(g.list);
      const home = clusters.find((c) => relatedKeys(c.key, g.key) && Math.abs(typical(c.list) - m) <= Math.max(500, 0.35 * Math.max(m, typical(c.list))));
      if (home) { home.list = home.list.concat(g.list); home.key = commonPrefix(home.key, g.key) || home.key; } else clusters.push({ key: g.key, list: g.list.slice() });
    }
    const found = [], unscheduled = [];
    for (const { key, list } of clusters) {
      list.sort(byDate);
      // Same-day duplicates of one bill (split payments) are one payment.
      const byDay = new Map();
      for (const t of list) { const e = byDay.get(t.date) || { date: t.date, cents: 0, ids: [], accountId: t.accountId }; e.cents += -t.amountCents; e.ids.push(t.id); byDay.set(t.date, e); }
      const pays = Array.from(byDay.values()).sort(byDate);
      const catCounts = {};
      list.forEach((t) => { if (t.categoryId) catCounts[t.categoryId] = (catCounts[t.categoryId] || 0) + 1; });
      const categoryId = Object.keys(catCounts).sort((a, b) => catCounts[b] - catCounts[a])[0] || null;
      const cat = cats.get(categoryId);
      const billLike = billLikeCat(cat) || list.filter((t) => billLikeCat(cats.get(t.categoryId))).length * 2 >= list.length;
      const last = pays[pays.length - 1];
      const name = displayMerchant(last ? list[list.length - 1].description : key);
      const noteUnscheduled = (reason) => { if (cat && cat.kind === 'committed') unscheduled.push({ key, name, categoryId, count: pays.length, lastDate: last.date, lastCents: last.cents, reason }); };
      if (pays.length < 2) { noteUnscheduled('Seen once'); continue; }
      const gaps = [];
      for (let i = 1; i < pays.length; i++) gaps.push(daysBetween(pays[i - 1].date, pays[i].date));
      const med = median(gaps);
      const cadence = CADENCE_ORDER.find((c) => med >= CADENCES[c].min && med <= CADENCES[c].max);
      if (!cadence) { noteUnscheduled('No regular schedule yet'); continue; }
      const C = CADENCES[cadence];
      if (gaps.length < C.minIntervals) { noteUnscheduled('Not enough payments yet to tell how often'); continue; }
      const regular = gaps.filter((g) => g >= C.min && g <= C.max).length / gaps.length;
      if (regular < 0.6) { noteUnscheduled('No regular schedule yet'); continue; }
      if (daysBetween(last.date, asOf) > C.max * 1.5 + C.match) { noteUnscheduled('Stopped: last paid ' + last.date); continue; }
      const amounts = pays.map((p) => p.cents);
      const recent = amounts.slice(-6);
      const avg = mean(recent);
      const cv = avg ? stdev(recent) / avg : 1;
      // A steady amount that stepped up or down once (a price change) is still steady on each side.
      const change = priceChange(pays);
      const cvAfter = change ? (() => { const tail = amounts.slice(-Math.max(2, change.sinceCount)); const m = mean(tail); return m ? stdev(tail) / m : 1; })() : cv;
      const maxCv = billLike ? 0.6 : 0.1;
      if (Math.min(cv, cvAfter) > maxCv) { noteUnscheduled('Amounts vary too much to call it a bill'); continue; }
      const amountScore = clamp(1 - Math.min(cv, cvAfter) * 2.5, 0, 1);
      const confidence = Math.round(100 * (0.5 * regular + 0.3 * amountScore + 0.2 * Math.min(1, gaps.length / C.need)));
      const expected = Math.round(median(amounts.slice(change ? -Math.min(3, change.sinceCount) : -3)));
      // How far a normal payment strays. One unusual payment (a double payment, a one-off fee) is left out.
      const devs = recent.slice(change ? -change.sinceCount : 0).filter((a) => Math.abs(a - expected) <= expected * 0.5).map((a) => Math.abs(a - expected));
      const rangeCents = Math.round(Math.max(0, ...devs));
      let anchorDate = last.date;
      if (C.step) {
        // The usual weekday rhythm, so one early or late payment doesn't move every future date.
        const ph = (d) => ((daysBetween('2000-01-03', d) % C.step) + C.step) % C.step;
        const counts = {};
        pays.slice(-8).forEach((p) => { const k = ph(p.date); counts[k] = (counts[k] || 0) + 1; });
        const best = +Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
        const onRhythm = pays.slice().reverse().find((p) => ph(p.date) === best);
        if (onRhythm) anchorDate = onRhythm.date;
      }
      let anchorDay = null;
      if (C.months) {
        const counts = {};
        pays.slice(-6).forEach((p) => { const d = +p.date.slice(8, 10); counts[d] = (counts[d] || 0) + 1; });
        anchorDay = +Object.keys(counts).sort((a, b) => counts[b] - counts[a] || b - a)[0];
      }
      const ob = { cadence, anchorDate, anchorDay };
      found.push({
        id: 'rec-' + slug(key), name, matchKey: key, categoryId, cadence, amountCents: expected, rangeCents,
        anchorDate, anchorDay, nextDate: nextAfter(ob, last.date), lastDate: last.date, lastCents: last.cents,
        accountId: last.accountId, confidence, occurrences: pays.length, billLike,
        history: pays.map((p) => ({ date: p.date, cents: p.cents })), change, source: 'detected', status: 'suggested', dateSource: 'pattern',
      });
    }
    found.sort((a, b) => b.confidence - a.confidence || b.amountCents - a.amountCents);
    return { found, unscheduled: unscheduled.sort((a, b) => (a.lastDate < b.lastDate ? 1 : -1)) };
  }
  /** A steady price that moved: the last 2+ payments agree with each other and differ from the 2+ before. */
  function priceChange(pays) {
    if (pays.length < 4) return null;
    const a = pays.map((p) => p.cents);
    const lastV = a[a.length - 1];
    let n = 1;
    while (n < a.length && Math.abs(a[a.length - 1 - n] - lastV) <= Math.max(50, lastV * 0.01)) n++;
    if (n < 2 || n >= a.length) return null;
    const before = a.slice(0, a.length - n).slice(-3);
    if (before.length < 2) return null;
    const prev = median(before);
    const spread = Math.max(...before) - Math.min(...before);
    if (spread > Math.max(100, prev * 0.03)) return null;
    const diff = lastV - prev;
    if (Math.abs(diff) < Math.max(100, prev * 0.03)) return null;
    return { fromCents: Math.round(prev), toCents: lastV, since: pays[pays.length - n].date, sinceCount: n };
  }

  /**
   * Combine detections with the person's decisions.
   * decisions: [{ id, status: 'confirmed'|'dismissed', overrides: {name, amountCents, cadence, nextDate, categoryId}, manual?: bill }]
   */
  function applyBillDecisions(detected, decisions) {
    const byId = new Map((decisions || []).map((d) => [d.id, d]));
    const out = [];
    const apply = (base, d) => {
      const o = Object.assign({}, base, { status: d.status || base.status });
      const ov = d.overrides || {};
      if (ov.name) o.name = ov.name;
      if (ov.categoryId) o.categoryId = ov.categoryId;
      if (ov.cadence && CADENCES[ov.cadence]) o.cadence = ov.cadence;
      if (ov.amountCents != null) { o.amountCents = ov.amountCents; o.rangeCents = 0; o.amountSource = 'you'; }
      if (ov.nextDate && isISO(ov.nextDate)) {
        o.anchorDate = ov.nextDate; o.anchorDay = CADENCES[o.cadence].months ? +ov.nextDate.slice(8, 10) : null;
        o.dateSource = 'you';
        o.nextDate = o.lastDate && ov.nextDate <= o.lastDate ? nextAfter(o, o.lastDate) : ov.nextDate;
      } else if (ov.cadence && o.lastDate) {
        o.anchorDate = o.lastDate; o.anchorDay = CADENCES[o.cadence].months ? +o.lastDate.slice(8, 10) : null;
        o.nextDate = nextAfter(o, o.lastDate);
      }
      return o;
    };
    for (const d of detected) {
      const dec = byId.get(d.id);
      if (!dec) { out.push(d); continue; }
      byId.delete(d.id);
      out.push(apply(d, dec));
    }
    for (const dec of byId.values()) {
      if (dec.manual) out.push(apply(Object.assign({ source: 'manual', dateSource: 'you', rangeCents: 0, confidence: null, history: [], occurrences: 0 }, dec.manual), dec));
      else if (dec.snapshot && dec.status === 'confirmed') out.push(apply(Object.assign({}, dec.snapshot, { notSeenRecently: true }), dec));
    }
    return out;
  }
  const keyMatches = (obKey, txnKey) => !!obKey && !!txnKey && (txnKey === obKey || txnKey.startsWith(obKey + ' ') || obKey.startsWith(txnKey + ' '));
  const billTolerance = (b) => (b.billLike !== false ? Math.max(b.rangeCents || 0, Math.round(b.amountCents * 0.25), 500) : Math.max(b.rangeCents || 0, Math.round(b.amountCents * 0.1), 200));

  /**
   * Each expected occurrence in [from, to] matched to at most one real payment (closest date within the
   * cadence window; amount within tolerance, then — second pass — any amount from the same merchant,
   * flagged). A paid occurrence is never expected again: this is what stops double counting.
   */
  function matchBills(wb, bills, from, to) {
    const cats = catMap(wb);
    const outs = (wb.transactions || []).filter((t) => isActive(t) && t.amountCents < 0).map((t) => ({ t, key: merchantKey(t.description) }));
    const usedTxn = new Set();
    const all = [];
    for (const b of bills) {
      if (b.status === 'dismissed' || !CADENCES[b.cadence]) continue;
      const C = CADENCES[b.cadence];
      const occ = occurrencesBetween(b, addDays(from, -(C.match + 1)), addDays(to, C.match + 1));
      const tol = billTolerance(b);
      const mine = outs.filter((o) => b.matchKey && keyMatches(b.matchKey, o.key) && kindOf(o.t, cats) !== 'transfer');
      const matched = new Array(occ.length).fill(null);
      for (const strict of [true, false]) {
        const pairs = [];
        occ.forEach((d, oi) => { if (matched[oi]) return; mine.forEach((o) => {
          if (usedTxn.has(o.t.id)) return;
          const g = Math.abs(daysBetween(d, o.t.date));
          if (g > C.match) return;
          const diff = Math.abs(-o.t.amountCents - b.amountCents);
          if (strict && diff > tol) return;
          pairs.push({ oi, t: o.t, g, diff });
        }); });
        pairs.sort((x, y) => x.g - y.g || x.diff - y.diff);
        for (const p of pairs) { if (matched[p.oi] || usedTxn.has(p.t.id)) continue; matched[p.oi] = { t: p.t, loose: !strict }; usedTxn.add(p.t.id); }
      }
      occ.forEach((d, oi) => {
        if (d < from || d > to) return;
        const m = matched[oi];
        all.push({ billId: b.id, name: b.name, categoryId: b.categoryId, cadence: b.cadence, date: d, expectedCents: b.amountCents, rangeCents: b.rangeCents || 0,
          status: b.status, source: b.source, estimatedDate: b.dateSource !== 'you', accountId: b.accountId || null,
          txnId: m ? m.t.id : null, paidDate: m ? m.t.date : null, paidCents: m ? -m.t.amountCents : null, amountDiffers: m ? m.loose : false });
      });
    }
    return all.sort(byDate);
  }
  /** Where an unpaid occurrence stands, given how far the data reaches. */
  function occurrenceState(o, today, cov) {
    if (o.txnId) return 'paid';
    if (o.date > today) return 'upcoming';
    const acct = o.accountId && cov.byAccount.get(o.accountId);
    const through = acct ? acct.through : cov.through;
    if (!through || o.date > through) return 'not-in-data';
    const win = (CADENCES[o.cadence] || {}).match || 5;
    if (daysBetween(o.date, through) < Math.min(win, 5)) return 'due';
    return 'not-seen';
  }

  /** Everything the Bills worksheet and Overview need for one month. */
  function billsForMonth(wb, key, today, cov) {
    const det = detectRecurring(wb, { asOf: cov.through && cov.through < today ? cov.through : today });
    const bills = applyBillDecisions(det.found, wb.billDecisions);
    const live = bills.filter((b) => b.status !== 'dismissed');
    const occ = matchBills(wb, live, monthStart(key), monthEnd(key)).map((o) => Object.assign(o, { state: occurrenceState(o, today, cov) }));
    const expected = sum(occ.map((o) => o.expectedCents));
    const paid = sum(occ.filter((o) => o.txnId).map((o) => o.paidCents));
    const remainingOcc = occ.filter((o) => !o.txnId);
    const remaining = sum(remainingOcc.map((o) => o.expectedCents));
    const unconfirmed = occ.filter((o) => o.status !== 'confirmed').length;
    // Next expected date for each bill, from the month shown onward (or from today for the current month).
    const fromDay = key === monthKey(today) ? today : monthStart(key) > today ? monthStart(key) : addDays(monthEnd(key), 1);
    const upcoming = matchBills(wb, live, fromDay < today ? today : fromDay, addDays(today, 62)).filter((o) => !o.txnId)
      .map((o) => Object.assign(o, { state: occurrenceState(o, today, cov) }));
    const unscheduled = det.unscheduled.filter((u) => !live.some((b) => keyMatches(b.matchKey, u.key)) && !bills.some((b) => b.status === 'dismissed' && keyMatches(b.matchKey, u.key)));
    return { bills, live, occurrences: occ, expected, paid, remaining, unconfirmed, upcoming, unscheduled };
  }

  /* ------------------------------------------------------------------ *
   * Year view
   * ------------------------------------------------------------------ */
  const PATTERN_NOTES = {
    'committed|Steady': 'Behaves as expected.',
    'committed|Changes some': 'Moves a bit. Check whether it belongs in Flexible essentials.',
    'committed|Changes a lot': 'Acts flexible. Move it, unless it is billed every few months.',
    'adjustable|Steady': 'Very steady. Could count as a Fixed essential.',
    'adjustable|Changes some': 'Behaves as expected.',
    'adjustable|Changes a lot': 'Moves a lot. Plan for the average, or set money aside.',
    'discretionary|Steady': 'Steady, like a subscription. Predictable is not the same as necessary: easy to pause or cancel?',
    'discretionary|Changes some': 'Behaves as expected.',
    'discretionary|Changes a lot': 'Swings a lot. A monthly limit could help.',
  };
  function yearView(wb, year, today, cov, billsNonMonthly) {
    const cats = wb.categories || [];
    const table = categoryMonthTable(wb);
    const months = [];
    for (let m = 1; m <= 12; m++) {
      const key = year + '-' + String(m).padStart(2, '0');
      months.push(monthInfo(key, cov, today));
    }
    const complete = months.filter((m) => m.complete).map((m) => m.key);
    const shown = (mi) => mi.status !== 'none' && mi.status !== 'future';
    const rows = cats.filter((c) => c.kind !== 'transfer').map((c) => {
      const row = table.get(c.id) || new Map();
      const values = months.map((mi) => (shown(mi) ? row.get(mi.key) || 0 : null));
      const counted = complete.map((k) => row.get(k) || 0);
      const total = sum(values.filter((v) => v != null));
      const any = values.some((v) => v);
      const avg = counted.length ? Math.round(mean(counted)) : null;
      const low = counted.length ? Math.min(...counted) : null, high = counted.length ? Math.max(...counted) : null;
      const cv = counted.length >= 3 && avg > 0 ? stdev(counted) / avg : null;
      let pattern = counted.length < 3 ? (any ? 'Too early to tell' : 'Nothing yet') : !any ? 'Nothing yet' : cv < 0.1 ? 'Steady' : cv <= 0.4 ? 'Changes some' : 'Changes a lot';
      let note = PATTERN_NOTES[c.kind + '|' + pattern] || '';
      const cad = billsNonMonthly && billsNonMonthly.get(c.id);
      if (cad && pattern !== 'Steady' && CADENCES[cad] && CADENCES[cad].months) note = 'Paid every few months, so monthly totals swing. That is expected; plan for the average.';
      else if (cad && pattern !== 'Steady') note = 'Paid every week or two, so months with an extra payment run higher. That is expected.';
      if (c.kind === 'income' && pattern === 'Changes some') note = 'Varies month to month. Plan on a typical month, not the best one.';
      if (c.kind === 'income' && pattern === 'Changes a lot') note = 'Swings a lot. Plan on your lower months.';
      return { categoryId: c.id, name: c.name, kind: c.kind, values, total, avg, low, high, cv, pattern, note, any };
    }).filter((r) => r.any || (cats.find((c) => c.id === r.categoryId) || {}).planned);
    const sub = {};
    for (const k of KINDS.concat(['unsorted'])) sub[k] = months.map(() => 0);
    const summaries = months.map((mi) => (shown(mi) ? monthSummary(wb, mi.key) : null));
    summaries.forEach((s, i) => { if (!s) return; sub.income[i] = s.income; sub.committed[i] = s.committed; sub.adjustable[i] = s.adjustable; sub.discretionary[i] = s.discretionary; sub.savings[i] = s.savings; sub.unsorted[i] = s.unsortedOut; });
    const subtotals = {};
    for (const k of ['income', 'committed', 'adjustable', 'discretionary', 'savings', 'unsorted']) {
      const values = months.map((mi, i) => (shown(mi) ? sub[k][i] : null));
      const counted = months.map((mi, i) => (mi.complete ? sub[k][i] : null)).filter((v) => v != null);
      subtotals[k] = { values, total: sum(values.filter((v) => v != null)), avg: counted.length ? Math.round(mean(counted)) : null,
        low: counted.length ? Math.min(...counted) : null, high: counted.length ? Math.max(...counted) : null, cv: counted.length >= 3 && mean(counted) > 0 ? stdev(counted) / mean(counted) : null };
    }
    return { year, months, rows, subtotals, completeCount: complete.length };
  }

  /* ------------------------------------------------------------------ *
   * Budget helpers
   * ------------------------------------------------------------------ */
  const ceilTo = (c, step) => Math.ceil(c / step) * step;
  const floorTo = (c, step) => Math.floor(c / step) * step;
  /** A suggested plan from history: spending rounds up to $5, income rounds down to $10. */
  function suggestPlan(kind, avgCents) {
    if (avgCents == null || avgCents <= 0) return null;
    return kind === 'income' ? floorTo(avgCents, 1000) : ceilTo(avgCents, 500);
  }
  /** Fill only plans that are empty. Never overwrites a number the person typed. */
  function fillEmptyPlans(wb, averages) {
    let filled = 0;
    for (const c of wb.categories) {
      if (c.kind === 'transfer' || c.planned != null) continue;
      const s = suggestPlan(c.kind, averages.get(c.id));
      if (s != null) { c.planned = s; filled++; }
    }
    return filled;
  }
  function planTotals(wb) {
    const t = { income: 0, committed: 0, adjustable: 0, discretionary: 0, savings: 0 };
    for (const c of wb.categories || []) if (t[c.kind] != null && c.planned != null) t[c.kind] += c.planned;
    t.spending = t.committed + t.adjustable + t.discretionary;
    t.unassigned = t.income - t.spending - t.savings;
    return t;
  }

  /* ------------------------------------------------------------------ *
   * Goals
   * ------------------------------------------------------------------ */
  /**
   * baseline: Map(catId → monthly cents) from history averages or the plan.
   * Cuts above the baseline are not allowed (clamped, with a message); a cut on a category with no
   * baseline is not allowed either. Nothing here changes the budget.
   */
  function goalProjection(goal, baseline, today) {
    const errors = [];
    const cuts = {};
    let extra = 0;
    for (const id of Object.keys(goal.cuts || {})) {
      let c = Math.round(goal.cuts[id] || 0);
      if (c <= 0) continue;
      const base = Math.max(0, baseline.get(id) || 0);
      if (base <= 0) { errors.push({ categoryId: id, text: 'There is no spending to cut here.' }); c = 0; }
      else if (c > base) { errors.push({ categoryId: id, text: 'You can cut at most what you spend (' + (base / 100).toFixed(2) + ').' }); c = base; }
      if (c > 0) { cuts[id] = c; extra += c; }
    }
    const saved = Math.max(0, goal.savedCents || 0), target = Math.max(0, goal.targetCents || 0);
    const monthly = Math.max(0, goal.monthlyCents || 0) + extra;
    const remaining = Math.max(0, target - saved);
    const reached = target > 0 && remaining === 0;
    const months = reached ? 0 : monthly > 0 && target > 0 ? Math.ceil(remaining / monthly) : null;
    const startMonth = monthKey(today);
    const finishMonth = months != null ? shiftMonth(startMonth, months) : null;
    const withoutCuts = (goal.monthlyCents || 0) > 0 && remaining > 0 ? Math.ceil(remaining / goal.monthlyCents) : null;
    const revised = new Map();
    for (const [id, b] of baseline) revised.set(id, Math.max(0, b - (cuts[id] || 0)));
    return { cuts, extraCents: extra, monthlyCents: monthly, remainingCents: remaining, months, finishMonth, reached, withoutCutsMonths: withoutCuts,
      monthsSooner: withoutCuts != null && months != null ? withoutCuts - months : null, revised, errors, percent: target > 0 ? Math.min(100, Math.floor((saved * 100) / target)) : 0 };
  }

  /* ------------------------------------------------------------------ *
   * Delimited text (CSV files and pasted spreadsheet rows)
   * ------------------------------------------------------------------ */
  /** RFC 4180-style parser: quotes, doubled quotes, line breaks inside quotes; comma, tab or semicolon. */
  function parseDelimited(text) {
    const src = String(text || '').replace(/^\uFEFF/, '');
    const sample = src.split(/\r?\n/).filter((l) => l.trim()).slice(0, 8);
    const count = (line, ch) => { let n = 0, q = false; for (const c of line) { if (c === '"') q = !q; else if (c === ch && !q) n++; } return n; };
    let delimiter = ',', best = -1;
    for (const ch of ['\t', ',', ';', '|']) {
      const counts = sample.map((l) => count(l, ch));
      const modeCount = counts.length ? median(counts) : 0;
      const consistent = counts.filter((c) => c === modeCount).length;
      const score = modeCount > 0 ? consistent * 10 + modeCount : -1;
      if (score > best) { best = score; delimiter = ch; }
    }
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (q) {
        if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"' && cell.trim() === '') { q = true; cell = ''; }
      else if (c === delimiter) { row.push(cell.trim()); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell.trim()); rows.push(row); }
    return { delimiter, rows: rows.filter((r) => r.some((c) => c !== '')) };
  }
  const HEADER_HINTS = ['date', 'description', 'amount', 'debit', 'credit', 'memo', 'payee', 'merchant', 'name', 'category', 'transaction', 'posted', 'details', 'type', 'balance', 'reference', 'withdrawal', 'deposit', 'narrative', 'account', 'note'];
  const DATE_LIKE = /^\s*(\d{1,4}[/\-.]\d{1,2}[/\-.]\d{1,4}|\d{8}|[A-Za-z]{3,9}\.? \d{1,2},? \d{4}|\d{1,2}[ -][A-Za-z]{3,9}[ -]\d{2,4})\s*$/;
  const looksLikeData = (cells) => cells.some((v) => DATE_LIKE.test(v || '')) && cells.some((v) => Number.isFinite(toCents(v)) && /\d/.test(v || ''));
  /** Banks put titles and account lines above the real header row: score the first rows (KAPOK Base). -1 = no header. */
  function detectHeader(rows) {
    let best = -1, bestScore = -Infinity;
    const limit = Math.min(15, rows.length - 1);
    for (let i = 0; i < limit; i++) {
      const cells = rows[i];
      const filled = cells.filter((c) => c).length;
      if (filled < 2) continue;
      if (looksLikeData(cells)) { if (best < 0) return -1; break; }
      let score = 0;
      cells.forEach((c) => { const t = c.toLowerCase().replace(/[^a-z ]/g, ''); if (t && HEADER_HINTS.some((h) => t.includes(h))) score += 3; });
      score -= cells.filter((c) => c && Number.isFinite(toCents(c))).length * 2;
      score += filled * 0.5;
      const following = rows.slice(i + 1, i + 6).map((r) => r.length);
      if (following.length && median(following) === cells.length) score += 4;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    return best;
  }
  function profileColumn(rows, idx) {
    const vals = rows.slice(0, 60).map((r) => (r[idx] || '').trim()).filter(Boolean);
    const n = vals.length || 1;
    return {
      filled: vals.length, dateRatio: vals.filter((v) => DATE_LIKE.test(v)).length / n,
      numRatio: vals.filter((v) => Number.isFinite(toCents(v)) && !DATE_LIKE.test(v)).length / n,
      alphaRatio: vals.filter((v) => /[a-z]{3,}/i.test(v)).length / n,
      avgLen: vals.reduce((s, v) => s + v.length, 0) / n, distinct: new Set(vals.map((v) => v.toLowerCase())).size,
      digitShare: vals.length ? vals.join('').replace(/\D/g, '').length / Math.max(1, vals.join('').length) : 0,
    };
  }
  const SIGN_IN = /\b(deposit|payroll|direct dep|salary|interest (earned|paid)|dividend|refund|reversal|cash ?back|rebate|reimburse\w*|(transfer|xfer) from|payment[ -]*(thank you|received))\b/i;
  const SIGN_OUT = /\b(withdrawal|purchase|pos (debit|purchase)|debit card|(interest|finance|late|service|overdraft|annual|monthly) (charge|fee)|fee|(transfer|xfer) to|bill ?pay|check #?\d+|atm)\b/i;
  /**
   * Guess which column is which, and whether money out is negative (bank) or positive (most cards).
   * Header words first; the column contents have to agree.
   */
  function guessMapping(headers, rows) {
    const lower = headers.map((h) => String(h || '').toLowerCase().trim());
    const find = (words, exclude) => lower.findIndex((h) => words.some((w) => h.includes(w)) && !(exclude || []).some((x) => h.includes(x)));
    const prof = headers.map((_, i) => profileColumn(rows, i));
    let date = lower.findIndex((h) => /^(trans(action)?|tran|txn|purchase)[ .]*date$|^date$/.test(h));
    if (date < 0) date = find(['posted date', 'transaction date', 'post date', 'date'], ['effective', 'balance']);
    if (date < 0 || prof[date].dateRatio < 0.7) { const b = prof.map((p, i) => [i, p.dateRatio]).sort((a, b2) => b2[1] - a[1])[0]; date = b && b[1] >= 0.7 ? b[0] : date; }
    let amount = find(['amount', 'amt', 'value'], ['balance', 'running']);
    let debit = find(['debit', 'withdraw', 'payment out', 'money out', 'charge'], ['date']);
    let credit = find(['credit', 'deposit', 'payment in', 'money in'], ['date', 'card']);
    let mode = amount < 0 && debit >= 0 && credit >= 0 && debit !== credit ? 'split' : 'single';
    if (mode === 'single' && (amount < 0 || prof[amount].numRatio < 0.7)) {
      const b = prof.map((p, i) => [i, p.numRatio]).filter(([i]) => i !== date && !/balance/.test(lower[i])).sort((a, b2) => b2[1] - a[1])[0];
      amount = b && b[1] >= 0.7 ? b[0] : amount;
    }
    const taken = [date, amount, mode === 'split' ? debit : -1, mode === 'split' ? credit : -1];
    const HINT = /desc|narr|payee|merchant|detail|memo|name|particular|transaction/;
    const scored = prof.map((p, i) => ({ i, p })).filter(({ i, p }) => !taken.includes(i) && !/categor|type|account|status/.test(lower[i]) && p.alphaRatio >= 0.5 && p.dateRatio < 0.5 && p.numRatio < 0.5 && p.distinct > 2)
      .map(({ i, p }) => ({ i, score: p.avgLen * Math.min(1, (p.distinct / Math.max(1, p.filled)) * 2) * (1 - p.digitShare) * (HINT.test(lower[i]) ? 1.3 : 1) }))
      .sort((a, b) => b.score - a.score);
    const desc = scored.length ? scored[0].i : find(['desc', 'payee', 'name', 'memo'], ['date', 'amount']);
    const category = find(['category'], ['id']);
    const status = find(['status', 'pending'], []);
    const descDigits = desc >= 0 && prof[desc].digitShare > 0.5;
    const desc2 = descDigits ? find(['type', 'memo', 'detail', 'note'], ['date', 'amount', 'balance', 'account']) : -1;
    // Date order: a first number over 12 means day-first.
    let dateFormat = 'mdy', dateAmbiguous = false;
    if (date >= 0) {
      const parts = rows.slice(0, 200).map((r) => String(r[date] || '').trim().match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.]\d{2,4}/)).filter(Boolean);
      if (parts.some((m) => +m[1] > 12)) dateFormat = 'dmy';
      else if (!parts.some((m) => +m[2] > 12) && parts.length) dateAmbiguous = parts.some((m) => +m[1] !== +m[2]);
    }
    // A bank's own category column is only used when the person turns it on (KAPOK Base: their rules come first).
    const mapping = { date, desc, desc2, amount: mode === 'single' ? amount : -1, debit: mode === 'split' ? debit : -1, credit: mode === 'split' ? credit : -1, mode, category: -1, status, dateFormat, signOut: 'negative' };
    const sign = mode === 'single' ? readSign(rows, mapping) : { signOut: 'negative', basis: 'columns' };
    mapping.signOut = sign.signOut;
    return { mapping, sign, dateAmbiguous, profiles: prof, categoryColumn: category };
  }
  /** KAPOK Base sign check: rows worded as money in with a negative amount mean money out is positive here. */
  function readSign(rows, m) {
    if (m.amount < 0) return { signOut: 'negative', basis: 'none' };
    let posOut = 0, negOut = 0, example = '';
    const vals = [];
    for (const r of rows) {
      const a = toCents(r[m.amount]);
      if (!Number.isFinite(a) || a === 0) continue;
      vals.push(a);
      const text = [r[m.desc], m.desc2 >= 0 ? r[m.desc2] : ''].join(' ');
      const isIn = SIGN_IN.test(text), isOut = SIGN_OUT.test(text);
      if (isIn === isOut) continue;
      if (isIn === a < 0) { posOut++; if (!example) example = text.trim(); } else negOut++;
    }
    const votes = posOut + negOut;
    if (votes >= 3 && Math.max(posOut, negOut) / votes >= 0.75) return { signOut: posOut > negOut ? 'positive' : 'negative', basis: 'words', example: example.slice(0, 40) };
    const mostlyPositive = vals.length >= 4 && vals.filter((v) => v > 0).length / vals.length > 0.65;
    return { signOut: mostlyPositive ? 'positive' : 'negative', basis: mostlyPositive ? 'share' : 'none', example: '' };
  }
  const PENDING_CELL = /^\s*(pending|pending transaction|pending authorization|authorization hold|processing)\s*$/i;
  /** Turn mapped rows into transactions-to-be, with plain problems for anything unreadable. */
  function buildRows(dataRows, m) {
    return dataRows.map((r, i) => {
      const rawDate = String(r[m.date] == null ? '' : r[m.date]).trim();
      const date = parseDate(rawDate, m.dateFormat);
      let description = String(r[m.desc] == null ? '' : r[m.desc]).trim();
      if (m.desc2 >= 0) { const extra = String(r[m.desc2] || '').trim(); if (extra && !description.toLowerCase().includes(extra.toLowerCase())) description = description ? extra + ' ' + description : extra; }
      let cents;
      if (m.mode === 'split') {
        const d = toCents(r[m.debit]), c = toCents(r[m.credit]);
        const dv = Number.isFinite(d) ? -Math.abs(d) : 0, cv = Number.isFinite(c) ? Math.abs(c) : 0;
        cents = !Number.isFinite(d) && !Number.isFinite(c) ? NaN : dv + cv;
      } else {
        cents = toCents(r[m.amount]);
        if (Number.isFinite(cents) && m.signOut === 'positive') cents = -cents;
      }
      const problems = [];
      if (!date) problems.push(rawDate ? 'Could not read the date “' + rawDate.slice(0, 20) + '”' : 'No date');
      if (!Number.isFinite(cents)) problems.push('No amount');
      else if (cents === 0) problems.push('Zero amount');
      if (description.length < 2) problems.push('No description');
      if (/\b(beginning|ending|opening|closing|available|running) balance\b|^totals?:?$/i.test(description)) problems.push('Looks like a balance or total row');
      const pending = r.some((c) => PENDING_CELL.test(String(c || ''))) || /^\W*pending\b|\(pending\)/i.test(description);
      return { idx: i, date, description, amountCents: Number.isFinite(cents) ? cents : null, pending, problems, categoryText: m.category >= 0 ? String(r[m.category] || '').trim() : '' };
    });
  }
  const normDesc = (s) => String(s || '').toLowerCase().replace(/^\W*pending\b[\s:\-–—]*/, '').replace(/\s+/g, ' ').trim();
  const fullKey = (t) => t.date + '|' + t.amountCents + '|' + normDesc(t.description);
  const shortKey = (t) => t.date + '|' + t.amountCents + '|' + normDesc(t.description).slice(0, 20);
  /**
   * Compare incoming rows with what is already in that account (KAPOK Base import review):
   * exact matches are already here (skipped); same amount within 5 days is "maybe the same" (the person
   * decides); identical rows inside the file are kept and labelled; pending rows wait for the posted version.
   */
  function stageImport(wb, accountId, built) {
    const have = (wb.transactions || []).filter((t) => isActive(t) && t.accountId === accountId);
    const ok = (t) => t.date && t.amountCents != null;
    const usedHave = new Set(), dupe = new Map();
    for (const keyOf of [fullKey, shortKey]) {
      const idx = new Map();
      have.forEach((e) => { const k = keyOf(e); if (!idx.has(k)) idx.set(k, []); idx.get(k).push(e); });
      built.forEach((t) => { if (dupe.has(t.idx) || !ok(t)) return; const e = (idx.get(keyOf(t)) || []).find((x) => !usedHave.has(x.id)); if (e) { usedHave.add(e.id); dupe.set(t.idx, e.id); } });
    }
    const groups = new Map();
    built.forEach((t) => { if (!ok(t)) return; const k = fullKey(t); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t.idx); });
    const twin = new Set();
    for (const g of groups.values()) if (g.length > 1) g.forEach((i) => { if (!dupe.has(i)) twin.add(i); });
    const dates = built.filter(ok).map((t) => t.date).sort();
    const lo = dates[0], hi = dates[dates.length - 1];
    const maybe = new Map(), taken = new Set();
    for (const e of have) {
      if (usedHave.has(e.id)) continue;
      let best = null;
      for (const t of built) {
        if (!ok(t) || dupe.has(t.idx) || taken.has(t.idx) || t.pending) continue;
        const gap = Math.abs(daysBetween(e.date, t.date));
        const sameAmt = e.amountCents === t.amountCents;
        const grew = e.pending && e.amountCents < 0 && t.amountCents < 0 && -t.amountCents >= -e.amountCents && -t.amountCents <= -e.amountCents * 1.35 && relatedKeys(merchantKey(e.description), merchantKey(t.description));
        const fits = e.pending ? gap <= 10 && (sameAmt || grew) : sameAmt && gap <= 5 && e.date >= lo && e.date <= hi;
        if (!fits) continue;
        const score = (sameAmt ? 0 : 100) + gap + (relatedKeys(merchantKey(e.description), merchantKey(t.description)) ? 0 : 50);
        if (!best || score < best.score) best = { t, score };
      }
      if (best) { taken.add(best.t.idx); maybe.set(best.t.idx, e.id); }
    }
    const notes = [];
    const valid = built.filter(ok);
    for (const a of wb.accounts || []) {
      if (a.id === accountId || valid.length < 5) continue;
      const pool = new Map();
      (wb.transactions || []).filter((t) => isActive(t) && t.accountId === a.id).forEach((e) => { const k = fullKey(e); pool.set(k, (pool.get(k) || 0) + 1); });
      let hit = 0;
      for (const t of valid) { const k = fullKey(t); const c = pool.get(k) || 0; if (c) { hit++; pool.set(k, c - 1); } }
      if (hit >= 5 && hit * 10 >= valid.length * 8) notes.push({ kind: 'other-account', accountId: a.id, count: hit, of: valid.length });
    }
    const rows = built.map((t) => {
      const isDupe = dupe.has(t.idx);
      const flags = t.problems.slice();
      if (t.pending && !isDupe) flags.push('Still pending at the bank');
      const maybeId = isDupe ? null : maybe.get(t.idx) || null;
      if (maybeId) flags.push('May already be in your workbook');
      return Object.assign({}, t, { dupeOf: isDupe ? dupe.get(t.idx) : null, maybeOf: maybeId, twin: twin.has(t.idx), flags, decision: null, include: !isDupe && flags.length === 0 });
    });
    return { rows, notes, counts: { total: rows.length, dupes: rows.filter((r) => r.dupeOf).length, maybe: rows.filter((r) => r.maybeOf).length, twins: rows.filter((r) => r.twin && !r.dupeOf).length,
      problems: rows.filter((r) => r.problems.length).length, pending: rows.filter((r) => r.pending && !r.dupeOf).length, ready: rows.filter((r) => r.include).length } };
  }
  /** Map a bank's category text (if a column was mapped) to one of the workbook's categories, by name. */
  function categoryFromText(wb, text) {
    const n = normText(text);
    if (!n) return null;
    const c = wb.categories.find((x) => normText(x.name) === n) || wb.categories.find((x) => n.length >= 4 && (normText(x.name).startsWith(n) || n.startsWith(normText(x.name))));
    return c ? c.id : null;
  }
  /**
   * Add the chosen rows. A "maybe" row marked as the same transaction updates the existing row in place
   * (keeping its category and notes). Every new row is sorted by rules first. Returns counts.
   */
  function commitImport(wb, staged, accountId, meta, starterText) {
    const importId = newId('imp');
    const ctx = categorizeContext(wb, starterText);
    let added = 0, updated = 0;
    const now = new Date().toISOString();
    for (const r of staged.rows) {
      if (!r.include) continue;
      if (r.maybeOf && r.decision === 'same') {
        const e = wb.transactions.find((t) => t.id === r.maybeOf);
        if (e) { e.seenAs = (e.seenAs || []).concat([{ date: e.date, amountCents: e.amountCents, description: e.description }]).slice(-3); Object.assign(e, { date: r.date, amountCents: r.amountCents, description: r.description, pending: false }); updated++; }
        continue;
      }
      const t = { id: newId('t'), date: r.date, description: r.description, amountCents: r.amountCents, accountId, categoryId: null, catSource: null, suggestId: null, suggestWhy: null,
        priority: null, notes: '', pending: !!r.pending, pairId: null, source: (meta && meta.source) || 'csv', importId, createdAt: now };
      const fromText = r.categoryText ? categoryFromText(wb, r.categoryText) : null;
      if (fromText) Object.assign(t, { categoryId: fromText, catSource: 'csv' });
      else Object.assign(t, categorize(t, ctx));
      wb.transactions.push(t);
      added++;
    }
    // A pending row whose posted version arrived unchanged is no longer pending.
    for (const r of staged.rows) if (r.dupeOf && !r.pending) { const e = wb.transactions.find((t) => t.id === r.dupeOf); if (e && e.pending) e.pending = false; }
    const skipped = staged.rows.length - added - updated;
    recheckTransfers(wb, starterText);
    wb.imports = (wb.imports || []).concat([{ id: importId, at: now, name: (meta && meta.name) || 'Import', accountId, added, updated, skipped }]).slice(-50);
    return { importId, added, updated, skipped };
  }
  /** Re-sort rows that a new or changed rule now covers. A row the person sorted by hand is never touched. */
  function applyRuleToExisting(wb, rule, starterText) {
    const prepared = prepareRules([rule]);
    const changed = [];
    for (const t of wb.transactions) {
      if (!isActive(t) || t.catSource === 'user' || t.catSource === 'kapok' || t.catSource === 'transfer' || t.categoryId === rule.categoryId) continue;
      if (matchRule(t.description, prepared)) { changed.push(t.id); Object.assign(t, { categoryId: rule.categoryId, catSource: 'rule', suggestId: null, suggestWhy: null }); }
    }
    if (changed.length) recheckTransfers(wb, starterText);
    return changed;
  }
  /** Rows that look the same as a typed-in row (same day ±1, same amount, same account). */
  function similarRows(wb, t) {
    return (wb.transactions || []).filter((e) => isActive(e) && e.id !== t.id && e.accountId === t.accountId && e.amountCents === t.amountCents && Math.abs(daysBetween(e.date, t.date)) <= 1);
  }

  /* ------------------------------------------------------------------ *
   * Backup / restore / CSV export / KAPOK Base backups
   * ------------------------------------------------------------------ */
  const TXN_FIELDS = ['id', 'date', 'description', 'amountCents', 'accountId', 'categoryId', 'catSource', 'suggestId', 'suggestWhy', 'priority', 'notes', 'pending', 'pairId', 'transferKind', 'source', 'importId', 'createdAt', 'seenAs'];
  function makeBackup(wb) {
    if (wb.kind !== 'personal') throw new Error('Only your own workbook can be backed up.');
    const clean = JSON.parse(JSON.stringify(wb));
    clean.transactions = clean.transactions.filter(isActive);
    return { app: 'kapok-lite', kind: 'backup', schema: 1, exported: new Date().toISOString(), workbook: clean };
  }
  /** Validate everything before anything is replaced. Never throws. */
  function readBackup(json) {
    const fail = (error) => ({ ok: false, error });
    try {
      if (!json || typeof json !== 'object' || Array.isArray(json)) return fail('This file doesn’t look like a KAPOK Lite backup.');
      if (json.schema === 2 && Array.isArray(json.accounts)) return fail('This is a KAPOK Base backup. Use “Start from a KAPOK Base backup” instead.');
      if (json.app !== 'kapok-lite' || json.kind !== 'backup' || !json.workbook) return fail('This file doesn’t look like a KAPOK Lite backup.');
      if (json.schema > 1) return fail('This backup was made by a newer version of KAPOK Lite. Update the app, then restore.');
      const w = json.workbook;
      if (!Array.isArray(w.transactions) || !Array.isArray(w.categories) || !Array.isArray(w.accounts)) return fail('This backup is incomplete or damaged, so nothing was changed.');
      const wb = normalizeWorkbook(w, 'personal');
      const bad = w.transactions.length - wb.transactions.length;
      return { ok: true, workbook: wb, exported: json.exported || null, dropped: bad };
    } catch (e) { return fail('This backup is incomplete or damaged, so nothing was changed.'); }
  }
  /** Fill defaults and drop anything malformed (hand-edited or older files). */
  function normalizeWorkbook(w, kind) {
    const wb = blankWorkbook(kind || w.kind || 'personal');
    wb.createdAt = typeof w.createdAt === 'string' ? w.createdAt : wb.createdAt;
    const str = (v, n) => String(v == null ? '' : v).slice(0, n || 200);
    if (Array.isArray(w.accounts) && w.accounts.length) wb.accounts = w.accounts.filter((a) => a && a.id).map((a) => ({ id: str(a.id, 80), name: str(a.name || 'Account', 60), type: ACCOUNT_TYPES[a.type] ? a.type : 'other' }));
    if (!wb.accounts.length) wb.accounts = blankWorkbook().accounts;
    if (Array.isArray(w.categories) && w.categories.length) {
      wb.categories = w.categories.filter((c) => c && c.id && KINDS.includes(c.kind)).map((c) => ({ id: str(c.id, 80), name: str(c.name || 'Category', 60), kind: c.kind, bill: !!c.bill, note: str(c.note, 200),
        planned: Number.isFinite(c.planned) ? Math.round(c.planned) : null }));
    }
    const catIds = new Set(wb.categories.map((c) => c.id)), acctIds = new Set(wb.accounts.map((a) => a.id));
    wb.transactions = (w.transactions || []).filter((t) => t && isISO(t.date) && Number.isFinite(t.amountCents)).map((t) => {
      const o = {};
      TXN_FIELDS.forEach((f) => { if (t[f] !== undefined) o[f] = t[f]; });
      o.id = str(o.id || newId('t'), 80); o.description = str(o.description, 300); o.notes = str(o.notes, 500); o.amountCents = Math.round(o.amountCents);
      if (!acctIds.has(o.accountId)) o.accountId = wb.accounts[0].id;
      if (o.categoryId && !catIds.has(o.categoryId)) { o.categoryId = null; o.catSource = null; }
      if (o.suggestId && !catIds.has(o.suggestId)) o.suggestId = null;
      if (o.priority && !SPENDING.includes(o.priority)) o.priority = null;
      o.pending = !!o.pending;
      return o;
    });
    wb.rules = (w.rules || []).filter((r) => r && r.keyword && catIds.has(r.categoryId)).map((r) => ({ id: str(r.id || newId('r'), 80), keyword: str(r.keyword, 80), categoryId: r.categoryId, source: r.source === 'kapok' ? 'kapok' : 'user', createdAt: r.createdAt || null }));
    wb.billDecisions = (w.billDecisions || []).filter((d) => d && d.id && ['confirmed', 'dismissed'].includes(d.status));
    wb.goals = (w.goals || []).filter((g) => g && g.id).map((g) => ({ id: str(g.id, 80), name: str(g.name, 80), targetCents: Math.max(0, Math.round(g.targetCents || 0)), savedCents: Math.max(0, Math.round(g.savedCents || 0)),
      monthlyCents: Math.max(0, Math.round(g.monthlyCents || 0)), baseline: g.baseline === 'plan' ? 'plan' : 'average', cuts: (g.cuts && typeof g.cuts === 'object') ? Object.fromEntries(Object.entries(g.cuts).filter(([k, v]) => catIds.has(k) && Number.isFinite(v))) : {}, appliedAt: g.appliedAt || null }));
    wb.imports = Array.isArray(w.imports) ? w.imports.slice(-50) : [];
    wb.mappings = w.mappings && typeof w.mappings === 'object' ? w.mappings : {};
    wb.settings = Object.assign({ lastBackupAt: null }, w.settings && typeof w.settings === 'object' ? w.settings : {});
    return wb;
  }
  const csvCell = (v) => { const s = String(v == null ? '' : v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  function exportCSV(wb, rows) {
    const cats = catMap(wb), accts = acctMap(wb);
    const head = ['Date', 'Description', 'Amount', 'Category', 'Spending priority', 'Account', 'Notes', 'Status'];
    const lines = [head.join(',')];
    for (const t of rows) {
      const k = kindOf(t, cats);
      const status = [t.pending ? 'Pending' : '', !t.categoryId ? (t.suggestId ? 'Suggested: ' + (cats.get(t.suggestId) || {}).name : 'Not sorted') : '', t.priority ? 'Priority set on this row' : ''].filter(Boolean).join('; ');
      lines.push([t.date, t.description, (t.amountCents / 100).toFixed(2), t.categoryId ? (cats.get(t.categoryId) || {}).name : '', KIND_LABEL[k], (accts.get(t.accountId) || {}).name || '', t.notes || '', status].map(csvCell).join(','));
    }
    return lines.join('\n') + '\n';
  }

  /** KAPOK Base categories → KAPOK Lite kinds (same reading Spending Freedom uses). */
  const KAPOK_CLASS = { committed: 'committed', adjustable: 'adjustable', discretionary: 'discretionary' };
  const KAPOK_ACCT = { checking: 'checking', savings: 'savings', 'credit card': 'credit', cash: 'cash', other: 'other' };
  const NAME_DEFAULTS = [
    [/\b(housing|mortgage|rent|insurance|child ?care|day ?care|tuition)\b/i, 'committed'],
    [/\b(groceries|grocery|transportation|fuel|gas|health|medical|pharmacy|household|utilit(y|ies))\b/i, 'adjustable'],
    [/\b(dining|restaurants?|entertainment|shopping|subscriptions?|travel|gifts?|personal care|hobbies|fun|other)\b/i, 'discretionary'],
  ];
  /**
   * Read a KAPOK Base backup (schema 2, or the older single-account version 1) into a new workbook.
   * One-way: KAPOK Lite does not write KAPOK Base files. Never throws.
   */
  function fromKapokBackup(json) {
    try {
      const v2 = json && json.schema === 2 && Array.isArray(json.accounts);
      const v1 = json && json.version === 1 && Array.isArray(json.transactions);
      if (!v2 && !v1) return { ok: false, error: 'This is not a KAPOK Base backup (kapok-backup-<date>.json).' };
      const sp = (json.spendingPriorities && json.spendingPriorities.classes) || {};
      const excluded = new Set(Array.isArray(json.excludedCategories) ? json.excludedCategories : []);
      const kindFor = (name) => {
        const l = name.toLowerCase();
        if (excluded.has(name) || l === 'transfer' || l === 'financial') return { kind: 'transfer', basis: 'movement' };
        if (l === 'income') return { kind: 'income', basis: 'income' };
        if (/\b(savings?|invest(ing|ments?)?|retirement)\b/i.test(name)) return { kind: 'savings', basis: 'savings' };
        if (KAPOK_CLASS[sp[name]]) return { kind: KAPOK_CLASS[sp[name]], basis: 'priority' };
        for (const [re, k] of NAME_DEFAULTS) if (re.test(name)) return { kind: k, basis: 'name' };
        return { kind: 'discretionary', basis: 'guess' };
      };
      const wb = blankWorkbook('personal');
      wb.categories = [];
      const catByName = new Map();
      const addCat = (name) => {
        if (catByName.has(name)) return catByName.get(name);
        const k = kindFor(name);
        const id = 'k-' + slug(name || 'other') + (catByName.size ? '' : '');
        let uid = id, n = 2;
        while (wb.categories.some((c) => c.id === uid)) uid = id + '-' + n++;
        const c = { id: uid, name: String(name).slice(0, 60), kind: k.kind, bill: k.kind === 'committed' || /utilit|subscription|insurance|phone|internet/i.test(name), note: k.basis === 'guess' ? 'Placed as Discretionary on import. Check it.' : '', planned: null, basis: k.basis };
        wb.categories.push(c); catByName.set(name, c);
        return c;
      };
      (Array.isArray(json.categories) ? json.categories : []).forEach((n) => { if (typeof n === 'string' && n) addCat(n); });
      const accounts = v2 ? json.accounts.filter((a) => a && typeof a === 'object') : [{ id: 'restored', name: 'Restored account', type: 'checking', transactions: json.transactions }];
      wb.accounts = accounts.map((a, i) => ({ id: 'k-' + slug(a.id || a.name || 'acct-' + i) || 'k-acct-' + i, name: String(a.name || 'Account').slice(0, 60), type: KAPOK_ACCT[a.type] || 'other' }));
      let bad = 0, uncategorized = 0;
      accounts.forEach((a, i) => {
        const accountId = wb.accounts[i].id;
        (Array.isArray(a.transactions) ? a.transactions : []).forEach((t, j) => {
          const cents = t ? toCents(t.amount) : NaN;
          if (!t || !isISO(t.date) || !Number.isFinite(cents)) { bad++; return; }
          const cat = t.category ? addCat(String(t.category)) : null;
          if (!cat) uncategorized++;
          wb.transactions.push({ id: 'k:' + accountId + ':' + String(t.id || j).slice(0, 60), date: t.date, description: String(t.description || '').slice(0, 300), amountCents: cents, accountId,
            categoryId: cat ? cat.id : null, catSource: cat ? 'kapok' : null, suggestId: null, suggestWhy: null, priority: null, notes: '', pending: !!t.pending, pairId: null, source: 'kapok', importId: 'kapok-base' });
        });
      });
      wb.rules = (Array.isArray(json.rules) ? json.rules : []).filter((r) => r && r.keyword && r.category).map((r) => ({ id: 'kr-' + slug(r.id || r.keyword), keyword: String(r.keyword).slice(0, 80), categoryId: addCat(String(r.category)).id, source: 'kapok', createdAt: null }));
      if (!wb.categories.some((c) => c.kind === 'income')) wb.categories.push({ id: 'k-income', name: 'Income', kind: 'income', bill: false, note: '', planned: null });
      if (!wb.categories.some((c) => c.kind === 'transfer')) wb.categories.push({ id: 'transfer', name: 'Transfers', kind: 'transfer', bill: false, note: '', planned: null });
      if (!wb.categories.some((c) => c.kind === 'savings')) wb.categories.push({ id: 'savings', name: 'Savings transfers', kind: 'savings', bill: false, note: '', planned: null });
      const report = {
        exported: json.exported || null, accounts: wb.accounts.length, transactions: wb.transactions.length, skipped: bad, uncategorized,
        categories: wb.categories.map((c) => ({ name: c.name, kind: c.kind, basis: c.basis || 'added' })), rules: wb.rules.length,
        prioritiesSet: Object.keys(sp).length,
      };
      wb.categories.forEach((c) => { delete c.basis; });
      if (!wb.transactions.length) return { ok: false, error: 'The file has no transactions with a readable date and amount.' };
      return { ok: true, workbook: wb, report };
    } catch (e) { return { ok: false, error: 'The file could not be read as a KAPOK Base backup.' }; }
  }

  return {
    // utilities
    sum, median, mean, stdev, toCents, parseDate, addDays, daysBetween, addMonths, localToday, monthKey, monthStart, monthEnd, shiftMonth, isISO, newId, titleCase, slug,
    // categories
    KINDS, SPENDING, KIND_LABEL, KIND_SHORT, KAPOK_LABEL, KIND_HELP, ACCOUNT_TYPES, defaultCategories, blankWorkbook, kindOf, catMap, acctMap, isActive,
    // merchants and rules
    merchantKey, displayMerchant, relatedKeys, normText, prepareRules, matchRule, ruleKeywordFor, categorizeContext, categorize, applyRuleToExisting,
    detectTransferPairs, recheckTransfers, similarRows,
    // history
    coverage, monthInfo, monthSummary, categoryMonthTable, recentCompleteMonths, categoryAverages,
    // bills
    CADENCES, CADENCE_ORDER, monthlyEquivalent, occurrencesBetween, detectRecurring, applyBillDecisions, matchBills, occurrenceState, billsForMonth, priceChange,
    // year, budget, goals
    yearView, PATTERN_NOTES, suggestPlan, fillEmptyPlans, planTotals, goalProjection,
    // import / export
    parseDelimited, detectHeader, guessMapping, readSign, buildRows, stageImport, commitImport, categoryFromText,
    makeBackup, readBackup, normalizeWorkbook, exportCSV, fromKapokBackup,
  };
});
