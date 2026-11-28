import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
"""KAPOK Lite UI v2: checks for the redesign (hierarchy, expanders, a11y, contrast, touch targets, fonts)."""
from playwright.sync_api import sync_playwright
import json, sys
URL = 'file://' + os.path.join(ROOT, 'dist', 'kapok-lite-ui-v2.html')
results = []
def check(name, cond, detail=''):
    results.append(('PASS ' if cond else 'FAIL ') + name + ('' if cond else '  -> ' + str(detail)[:600]))

AUDIT = r"""() => {
  const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
  const alpha = (c) => { const m = c.match(/[\d.]+/g); return m.length > 3 ? +m[3] : 1; };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none' && !e.matches('select')) return null; const b = cs.backgroundColor; if (alpha(b) > 0.9) return b; } return 'rgb(247,245,239)'; };
  const out = { unnamed: [], lowContrast: [], fonts: new Set(), small: [] };
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !el.closest('details:not([open]) > :not(summary)'); };
  document.querySelectorAll('button, input, select, textarea, summary, [role=tab], a[href], label.mi').forEach((el) => {
    if (!vis(el) || el.type === 'file' || el.classList.contains('sr')) return;
    let name = (el.getAttribute('aria-label') || '').trim();
    if (!name && el.id) { const l = document.querySelector('label[for="' + el.id + '"]'); if (l) name = l.innerText.trim(); }
    if (!name && el.closest('label')) name = el.closest('label').innerText.trim();
    if (!name && el.getAttribute('aria-labelledby')) name = el.getAttribute('aria-labelledby').split(' ').map((i) => (document.getElementById(i) || {}).innerText || '').join(' ').trim();
    if (!name && !['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) name = el.innerText.trim();
    if (!name) name = (el.getAttribute('title') || '').trim();
    if (!name) out.unnamed.push(el.outerHTML.slice(0, 140));
  });
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  while (walker.nextNode()) {
    const n = walker.currentNode; if (!n.textContent.trim()) continue;
    const el = n.parentElement; if (!el || seen.has(el) || !vis(el)) continue; seen.add(el);
    if (el.closest('.sr, option, [aria-hidden=true], :disabled, .dim')) continue;
    const cs = getComputedStyle(el);
    out.fonts.add(cs.fontFamily.split(',')[0].replace(/['"]/g, '').trim());
    if (+cs.opacity < 1) continue;
    const bg = bgOf(el); if (!bg) continue;
    const a = lum(cs.color), b = lum(bg); const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700;
    const need = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5;
    if (ratio < need) out.lowContrast.push(ratio.toFixed(2) + ' ' + cs.color + ' on ' + bg + ' "' + n.textContent.trim().slice(0, 40) + '"');
    if (size < 12) out.small.push(size + 'px "' + n.textContent.trim().slice(0, 30) + '"');
  }
  out.fonts = [...out.fonts];
  return out;
}"""
TARGETS = r"""() => {
  const bad = [];
  document.querySelectorAll('button, select, input:not([type=file]), summary, [role=tab], label.mi').forEach((el) => {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height || el.closest('details:not([open]) > :not(summary)')) return;
    if (el.classList.contains('sr') || el.classList.contains('linkbtn')) return;   // inline text links inside sentences
    if (r.height < 36 || r.width < 32) bad.push(Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + (el.getAttribute('aria-label') || el.innerText || el.className).trim().slice(0, 40));
  });
  return bad;
}"""

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    for label, vp, mobile in [('desktop', {'width': 1440, 'height': 1000}, False), ('phone', {'width': 390, 'height': 844}, True)]:
        ctx = b.new_context(viewport=vp, is_mobile=mobile, has_touch=mobile)
        p = ctx.new_page()
        errs, reqs = [], []
        p.on('pageerror', lambda e: errs.append(str(e)))
        p.on('request', lambda r: reqs.append(r.url))
        p.goto(URL); p.wait_for_timeout(300)
        check(f'{label}: DM Sans embedded font is loaded', p.evaluate("document.fonts.check('16px \"DM Sans\"') && [...document.fonts].some(f => f.family.includes('DM Sans') && f.status === 'loaded')"))
        p.click('[data-act="welcome-go"][data-to="sample"]'); p.wait_for_timeout(250)
        p.evaluate("document.querySelectorAll('.toast .tx').forEach(b=>b.click())")
        allfonts, contrast, unnamed, small, targets = set(), [], [], [], []
        def audit(where):
            r = p.evaluate(AUDIT)
            allfonts.update(r['fonts']); contrast.extend([where + ': ' + x for x in r['lowContrast']]); unnamed.extend([where + ': ' + x for x in r['unnamed']]); small.extend(r['small'])
            if mobile: targets.extend([where + ': ' + x for x in p.evaluate(TARGETS)])
        # Overview
        txt = p.inner_text('#sheet')
        check(f'{label}: overview leads with the four figures', [p.inner_text(f'.kpis .kpi:nth-child({i}) .l') for i in range(1, 5)] == ['Income received', 'Total spending', 'Bills remaining', 'Discretionary left'])
        check(f'{label}: three bucket bars actual vs planned', p.locator('.bk .bar').count() == 3 and all(x in txt for x in ['Fixed essentials', 'Flexible essentials', 'Discretionary']))
        check(f'{label}: unsorted spending warning stays visible', 'still needs sorting' in txt)
        check(f'{label}: secondary detail is collapsed by default', p.locator('details.xp:not([open])').count() == 2 and 'Projected spending' not in p.inner_text('#sheet'))
        audit('overview')
        p.click('details.xp[data-keep="ov-more"] > summary'); p.wait_for_timeout(80)
        check(f'{label}: "More about" reveals secondary calculations', 'Projected spending' in p.inner_text('#sheet') and 'not your bank balance' in p.inner_text('#sheet'))
        audit('overview-open')
        p.click('[data-act="month-step"][data-step="1"]'); p.wait_for_timeout(120)
        p.click('[data-act="month-step"][data-step="-1"]'); p.wait_for_timeout(120)
        check(f'{label}: expanded section stays open after a redraw', p.locator('details.xp[data-keep="ov-more"][open]').count() == 1)
        p.click('.urow[data-act="open-bill"]'); p.wait_for_timeout(200)
        check(f'{label}: an upcoming bill opens its details on Bills', p.get_attribute('#tab-bills', 'aria-selected') == 'true' and p.locator('details.bill[open]').count() == 1)
        # Bills
        t = p.inner_text('#sheet')
        check(f'{label}: bills lead with expected, paid, remaining', [p.inner_text(f'.kpis .kpi:nth-child({i}) .l') for i in range(1, 4)] == ['Expected bills', 'Bills paid', 'Estimated remaining'])
        check(f'{label}: merchant details hold history, regularity, monthly amount', all(x in t for x in ['Payment history', 'About per month', 'Matches transactions']))
        audit('bills')
        n_sugg = p.locator('[data-act="bill-confirm"]').count()
        p.locator('details.bill:not([open]) > summary').first.click(); p.wait_for_timeout(60)
        opened = p.locator('details.bill[open]').count()
        p.locator('.li [data-act="bill-confirm"]').first.click(); p.wait_for_timeout(150)
        check(f'{label}: confirming a suggestion keeps open details open', p.locator('details.bill[open]').count() == opened and p.locator('[data-act="bill-confirm"]').count() < n_sugg, (opened, p.locator('details.bill[open]').count()))
        p.click('[data-act="undo"]'); p.wait_for_timeout(120)
        check(f'{label}: undo restores the suggestion', p.locator('[data-act="bill-confirm"]').count() == n_sugg)
        for d in ['b-unsched', 'b-legend']:
            if p.locator(f'details[data-keep="{d}"]').count(): p.click(f'details[data-keep="{d}"] > summary')
        audit('bills-open')
        # Other sheets
        for tab in ['transactions', 'budget', 'year', 'goals']:
            p.click(f'#tab-{tab}'); p.wait_for_timeout(150)
            p.evaluate("document.querySelectorAll('details.xp:not([open]) > summary').forEach(s=>s.click())"); p.wait_for_timeout(60)
            audit(tab)
        p.click('#tab-transactions'); p.wait_for_timeout(100)
        p.click('[data-act="toggle-open"][data-key="txn-filters"]'); p.wait_for_timeout(80)
        check(f'{label}: more filters reveal category, priority, account', p.locator('[data-edit="txn-cat"]').count() == 1 and p.locator('[data-edit="txn-prio"]').count() == 1)
        p.select_option('[data-edit="txn-prio"]', 'discretionary'); p.wait_for_timeout(100)
        check(f'{label}: an active filter keeps the filter row open', p.locator('[data-edit="txn-prio"]').count() == 1 and 'Filters on' in p.inner_text('.toolbar'))
        p.click('[data-act="txn-clear"]'); p.wait_for_timeout(80)
        # Dialogs
        p.click('.wbbtn'); p.wait_for_timeout(120); audit('menu'); p.click('[data-act="close-dialog"]'); p.wait_for_timeout(80)
        p.click('#tab-overview'); p.wait_for_timeout(80)
        p.locator('[data-act="open-import"]').first.click(); p.wait_for_timeout(120); audit('import'); p.click('[data-act="close-dialog"]'); p.wait_for_timeout(80)
        check(f'{label}: no script errors', not errs, errs[:3])
        ext = [u for u in reqs if not u.startswith(('file:', 'data:', 'blob:'))]
        check(f'{label}: no network requests', not ext, ext[:3])
        check(f'{label}: only DM Sans (no serif) in rendered text', all(f in ('DM Sans', 'ui-monospace') for f in allfonts), allfonts)
        check(f'{label}: every control has an accessible name', not unnamed, unnamed[:6])
        check(f'{label}: text contrast meets WCAG AA', not contrast, contrast[:12])
        check(f'{label}: no text under 12px', not small, small[:6])
        if mobile: check(f'{label}: touch targets at least 36px', not targets, sorted(set(targets))[:15])
        ctx.close()
    b.close()
print('\n'.join(results)); print(sum(r.startswith('PASS') for r in results), 'passed,', sum(r.startswith('FAIL') for r in results), 'failed')
