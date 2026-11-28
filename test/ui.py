import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import json, os, re, sys, time
from playwright.sync_api import sync_playwright
URL = 'file://' + os.path.join(ROOT, 'dist', 'kapok-lite-ui-v2.html')
FX = os.path.join(ROOT, 'test', 'fixtures') + '/'
results = []
def check(name, cond, detail=''):
    results.append(('PASS ' if cond else 'FAIL ') + name + ('' if cond else '  -> ' + str(detail)))
    print(results[-1], flush=True)
def toast_text(p): return p.inner_text('#toasts') if p.query_selector('#toasts .toast') else ''
def close_toasts(p):
    p.evaluate("document.querySelectorAll('[data-act=toast-close]').forEach(b=>b.click())")

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
    p = ctx.new_page()
    errs, reqs = [], []
    p.on('pageerror', lambda e: errs.append(str(e)))
    p.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    p.on('request', lambda r: reqs.append(r.url))
    p.goto(URL); p.wait_for_timeout(300)

    # ---------- first run & navigation ----------
    check('welcome dialog on first run with restore entry point', p.is_visible('text=Returning? Restore a backup file'))
    p.click('[data-act="welcome-go"][data-to="sample"]'); p.wait_for_timeout(200)
    for tab in ['transactions', 'bills', 'budget', 'year', 'goals', 'overview']:
        p.click(f'#tab-{tab}'); p.wait_for_timeout(120)
        check(f'navigate to {tab}', p.get_attribute(f'#tab-{tab}', 'aria-selected') == 'true' and p.inner_text('#sheet .kicker').lower() == tab)
    p.focus('#tab-overview'); p.keyboard.press('ArrowRight'); p.wait_for_timeout(100)
    check('keyboard arrows move between worksheet tabs', p.get_attribute('#tab-transactions', 'aria-selected') == 'true')
    p.click('[data-act="month-step"][data-step="1"]'); p.wait_for_timeout(100)
    check('shared month selector moves to previous month', 'October 2026' in p.inner_text('#sheet h1'))
    p.click('[data-act="month-step"][data-step="-1"]'); p.wait_for_timeout(100)

    # ---------- sample: rule from a sort, undo ----------
    p.set_default_timeout(4000)
    p.click('#tab-transactions'); p.wait_for_timeout(100)
    p.select_option('[data-edit="txn-show"]', 'review'); p.wait_for_timeout(100)
    rows_before = p.eval_on_selector_all('[data-f="category"]', 'els => els.length')
    farm = p.query_selector('input[data-f="description"][value*="RIVERBEND"]')
    tid = farm.get_attribute('data-id')
    p.select_option(f'select[data-f="category"][data-id="{tid}"]', 'groceries'); p.wait_for_timeout(150)
    check('sorting a row offers to make a merchant rule', 'Always sort' in toast_text(p), toast_text(p))
    p.click('[data-act="toast-action"]:has-text("Make it a rule")'); p.wait_for_timeout(150)
    rules = p.evaluate("JSON.stringify(1)")
    check('row left the "not sorted" filter', p.eval_on_selector_all('[data-f="category"]', 'els => els.length') == rows_before - 1)
    p.click('[data-act="undo"]'); p.wait_for_timeout(100); p.click('[data-act="undo"]'); p.wait_for_timeout(150)
    check('undo restores the row to not sorted', p.query_selector(f'select[data-f="category"][data-id="{tid}"]') is not None and p.eval_on_selector(f'select[data-f="category"][data-id="{tid}"]', 'e => e.value') == '')
    # confirm a suggestion
    p.click('[data-act="confirm-all-suggestions"]'); p.wait_for_timeout(100)
    check('confirm suggestions sorts suggested rows', 'Confirmed 1 suggestion' in toast_text(p), toast_text(p))
    close_toasts(p)

    # ---------- sample: import with duplicates ----------
    p.click('[data-act="open-import"]'); p.wait_for_timeout(100)
    p.click('[data-act="imp-sample"]'); p.wait_for_timeout(150)
    check('sample card file reaches column matching', 'Match the columns' in p.inner_text('.dlg'))
    p.click('[data-act="imp-stage"]'); p.wait_for_timeout(150)
    txt = p.inner_text('.dlg')
    check('import review: already-present rows skipped', re.search(r'\d+ rows? already in your workbook', txt) is not None, txt[:400])
    check('import review: identical rows in the file are kept and labelled', 'match another row in this same file' in txt)
    check('import review: the posted version of a pending charge is offered as a possible match', 'may already be in your workbook' in txt)
    same = p.query_selector('[data-act="imp-maybe"][data-v="same"]')
    if same: same.click(); p.wait_for_timeout(100)
    n_before = p.evaluate("1")
    p.click('[data-act="imp-commit"]'); p.wait_for_timeout(250)
    t = toast_text(p)
    check('import adds new rows, updates the matched one, skips the rest', re.search(r'Added \d+ rows?, updated 1, skipped \d+', t) is not None, t)
    pend = p.query_selector('input[data-f="description"][value="MAIN ST GRILL"]')
    close_toasts(p)

    # ---------- sample never saved ----------
    stored = p.evaluate("localStorage.getItem('kapok_lite_workbook_v1')")
    check('sample edits are never written to storage', stored is None, str(stored)[:80])
    p.click('.wbbtn'); p.wait_for_timeout(100)
    p.click('[data-act="backup"]'); p.wait_for_timeout(100)
    check('sample cannot be backed up', 'can’t be backed up' in toast_text(p), toast_text(p))
    close_toasts(p)

    # ---------- personal workbook: manual entry ----------
    p.click('.wbbtn'); p.wait_for_timeout(100)
    p.click('[data-act="switch"][data-to="personal"]'); p.wait_for_timeout(200)
    check('switching opens an empty personal workbook', 'My workbook' in p.inner_text('.wb-ind') and p.query_selector('#new-desc') is not None)
    p.fill('#new-desc', 'KROGER #221'); p.fill('#new-amount', '64.18'); p.press('#new-amount', 'Enter'); p.wait_for_timeout(150)
    row = p.query_selector('input[data-f="description"][value="KROGER #221"]')
    check('manual entry adds a row (money out by default) and sorts a known merchant', row is not None and p.eval_on_selector('select[data-f="category"]', 'e=>e.value') == 'groceries')
    p.fill('#new-desc', 'ACME PAYROLL DIR DEP'); p.select_option('#new-dir', 'in'); p.fill('#new-amount', '2,100'); p.click('[data-act="add-row"]'); p.wait_for_timeout(150)
    amt = p.query_selector('input[data-f="description"][value="ACME PAYROLL DIR DEP"]')
    aid = amt.get_attribute('data-id')
    check('money-in entry is positive income', p.eval_on_selector(f'input[data-f="amount"][data-id="{aid}"]', 'e=>e.value') == '+2,100.00')
    kid = row.get_attribute('data-id')
    p.fill(f'input[data-f="amount"][data-id="{kid}"]', '70'); p.press(f'input[data-f="amount"][data-id="{kid}"]', 'Enter'); p.wait_for_timeout(150)
    check('editing an amount without a sign keeps the direction', p.eval_on_selector(f'input[data-f="amount"][data-id="{kid}"]', 'e=>e.value') == '−70.00')
    p.fill(f'input[data-f="amount"][data-id="{kid}"]', 'abc'); p.press(f'input[data-f="amount"][data-id="{kid}"]', 'Tab'); p.wait_for_timeout(150)
    check('an unreadable amount is refused and the old value kept', p.eval_on_selector(f'input[data-f="amount"][data-id="{kid}"]', 'e=>e.value') == '−70.00' and 'Enter the amount' in toast_text(p))
    close_toasts(p)
    p.fill('#new-desc', 'KROGER #221'); p.fill('#new-amount', '70'); p.press('#new-amount', 'Enter'); p.wait_for_timeout(150)
    check('typing in a row you already have warns about a duplicate', 'looks like a row you already have' in toast_text(p), toast_text(p))
    p.click('[data-act="toast-action"]:has-text("Undo the add")'); p.wait_for_timeout(150)
    check('undo removes the duplicate row', p.eval_on_selector_all('input[data-f="description"][value="KROGER #221"]', 'e=>e.length') == 1)
    p.click(f'[data-act="delete-row"][data-id="{kid}"]'); p.wait_for_timeout(150)
    gone = p.query_selector(f'input[data-id="{kid}"]') is None
    p.click('[data-act="toast-action"]:has-text("Undo")'); p.wait_for_timeout(150)
    check('delete row, then undo from the toast', gone and p.query_selector(f'input[data-id="{kid}"]') is not None)

    # ---------- personal: CSV upload and re-upload ----------
    p.click('[data-act="open-import"]'); p.wait_for_timeout(100)
    p.select_option('#imp-acct', '__new'); p.wait_for_timeout(100)
    p.fill('#imp-newname', 'Visa card'); p.select_option('#imp-newtype', 'credit')
    with p.expect_file_chooser() as fc: p.click('#dropzone')
    fc.value.set_files(FX + 'card-positive.csv'); p.wait_for_timeout(250)
    dtxt = p.inner_text('.dlg') if p.query_selector('.dlg') else ''
    check('positive-purchase card file: money out detected as positive', p.get_attribute('[data-act="imp-sign"][data-v="positive"]', 'aria-pressed') == 'true' if p.query_selector('[data-act="imp-sign"]') else False, dtxt[:300])
    p.click('[data-act="imp-stage"]'); p.wait_for_timeout(150)
    p.click('[data-act="imp-commit"]'); p.wait_for_timeout(250)
    check('file import adds 6 rows into the new card account', 'Added 6 rows' in toast_text(p), toast_text(p))
    close_toasts(p)
    p.click('[data-act="txn-scope"][data-v="all"]'); p.wait_for_timeout(100)
    vals = p.evaluate("Array.from(document.querySelectorAll('input[data-f=description]')).map(i=>i.value+'|'+i.closest('tr').querySelector('[data-f=amount]').value+'|'+i.closest('tr').querySelector('[data-f=category]').value)")
    check('card purchases stored as money out; card payment as money in', any(v.startswith('KROGER #0221|−64.18') for v in vals) and any(v.startswith('PAYMENT THANK YOU|+812.40|card-payment') for v in vals), vals)
    check('Netflix sorted automatically by the built-in list', any(v.startswith('NETFLIX.COM|−17.99|subscriptions') for v in vals), vals)
    # same file again
    p.click('[data-act="open-import"]'); p.wait_for_timeout(100)
    acct_id = p.evaluate("Array.from(document.querySelectorAll('#imp-acct option')).find(o=>o.textContent==='Visa card').value")
    p.select_option('#imp-acct', acct_id); p.wait_for_timeout(80)
    with p.expect_file_chooser() as fc: p.click('#dropzone')
    fc.value.set_files(FX + 'card-positive.csv'); p.wait_for_timeout(250)
    check('column choices are remembered for the account', 'using the columns you chose last time' in p.inner_text('.dlg'))
    p.click('[data-act="imp-stage"]'); p.wait_for_timeout(150)
    check('re-importing the same file finds 0 new rows', '0 new rows' in p.inner_text('.dlg') and p.is_disabled('[data-act="imp-commit"]'))
    p.click('[data-act="close-dialog"]'); p.wait_for_timeout(80)

    # ---------- paste rows ----------
    p.click('[data-act="open-paste"]'); p.wait_for_timeout(100)
    p.fill('#imp-text', 'Date\tDescription\tAmount\n11/20/2026\tSHELL OIL 5744\t-41.07\n11/21/2026\tVENMO PAYMENT\t-60.00\n')
    p.click('[data-act="imp-next-source"]'); p.wait_for_timeout(120)
    p.click('[data-act="imp-stage"]'); p.wait_for_timeout(120)
    p.click('[data-act="imp-commit"]'); p.wait_for_timeout(200)
    check('pasted spreadsheet rows import', 'Added 2 rows' in toast_text(p), toast_text(p))
    close_toasts(p)

    # ---------- persistence ----------
    p.reload(); p.wait_for_timeout(400)
    check('personal workbook survives a reload, opens without the welcome', 'My workbook' in p.inner_text('.wb-ind') and not p.query_selector('#dlg-title'))
    n_pers = p.evaluate("JSON.parse(localStorage.getItem('kapok_lite_workbook_v1')).transactions.length")
    check('personal workbook holds only personal rows (10)', n_pers == 10, n_pers)

    # ---------- budget ----------
    p.click('#tab-budget'); p.wait_for_timeout(120)
    p.fill('input[data-edit="plan"][data-id="groceries"]', '600'); p.press('input[data-edit="plan"][data-id="groceries"]', 'Enter'); p.wait_for_timeout(150)
    p.fill('input[data-edit="plan"][data-id="paycheck"]', '4,000'); p.press('input[data-edit="plan"][data-id="paycheck"]', 'Enter'); p.wait_for_timeout(150)
    sheet = p.inner_text('#sheet')
    check('budget accepts typed plans; plan check computes left to assign', '$3,400.00' in sheet, re.findall(r'Left to assign[^\n]*\n[^\n]*', sheet))
    p.select_option('select[data-edit="cat-kind"][data-id="phone-internet"]', 'adjustable'); p.wait_for_timeout(120)
    check('changing a category bucket moves it in the budget', 'now counts as Flexible essentials' in toast_text(p))
    close_toasts(p)

    # ---------- backup & restore ----------
    with p.expect_download() as dl:
        p.click('.wbbtn'); p.wait_for_timeout(80); p.click('[data-act="backup"]')
    path = dl.value.path(); data = json.load(open(path))
    check('backup file is a complete KAPOK Lite backup', data['app'] == 'kapok-lite' and len(data['workbook']['transactions']) == 10 and dl.value.suggested_filename.startswith('kapok-lite-backup-'))
    close_toasts(p)
    # wrong file
    p.click('.wbbtn'); p.wait_for_timeout(80)
    with p.expect_file_chooser() as fc: p.click('label.mi:has-text("Restore from a backup file")')
    fc.value.set_files(FX + 'chase-card.csv'); p.wait_for_timeout(250)
    check('restore refuses a wrong file and changes nothing', 'Can’t restore this file' in p.inner_text('.dlg'))
    p.click('[data-act="close-dialog"]')
    trunc = '/tmp/trunc.json'; open(trunc, 'w').write(open(path).read()[:4000])
    p.click('.wbbtn'); p.wait_for_timeout(80)
    with p.expect_file_chooser() as fc: p.click('label.mi:has-text("Restore from a backup file")')
    fc.value.set_files(trunc); p.wait_for_timeout(250)
    check('restore refuses a truncated backup', 'Can’t restore this file' in p.inner_text('.dlg'))
    p.click('[data-act="close-dialog"]')
    # clear then restore
    p.click('.wbbtn'); p.wait_for_timeout(80); p.click('[data-dlg="clear"]'); p.wait_for_timeout(80); p.click('[data-act="clear-confirm"]'); p.wait_for_timeout(150)
    n0 = p.evaluate("JSON.parse(localStorage.getItem('kapok_lite_workbook_v1')).transactions.length")
    p.click('.wbbtn'); p.wait_for_timeout(80)
    with p.expect_file_chooser() as fc: p.click('label.mi:has-text("Restore from a backup file")')
    fc.value.set_files(path); p.wait_for_timeout(250)
    p.click('[data-act="restore-confirm"]'); p.wait_for_timeout(200)
    n1 = p.evaluate("JSON.parse(localStorage.getItem('kapok_lite_workbook_v1')).transactions.length")
    plan = p.evaluate("JSON.parse(localStorage.getItem('kapok_lite_workbook_v1')).categories.find(c=>c.id==='groceries').planned")
    check('clear, then restore brings back rows and plan', n0 == 0 and n1 == 10 and plan == 60000, (n0, n1, plan))

    # ---------- KAPOK Base backup ----------
    p.click('.wbbtn'); p.wait_for_timeout(80)
    with p.expect_file_chooser() as fc: p.click('label.mi:has-text("Start from a KAPOK Base backup")')
    fc.value.set_files(FX + 'kapok-backup.json'); p.wait_for_timeout(300)
    check('KAPOK Base backup is read and summarized', 'Start from your KAPOK Base backup' in p.inner_text('.dlg'))
    p.click('[data-act="kapok-confirm"]'); p.wait_for_timeout(300)
    n2 = p.evaluate("JSON.parse(localStorage.getItem('kapok_lite_workbook_v1')).transactions.length")
    check('KAPOK Base history becomes the workbook (375 rows)', n2 == 375, n2)
    p.click('#tab-bills'); p.wait_for_timeout(200)
    check('bills found in KAPOK Base history', 'Hearthstone Mortgage' in p.inner_text('#sheet'))
    p.click('[data-act="undo"]'); p.wait_for_timeout(200)
    n3 = p.evaluate("JSON.parse(localStorage.getItem('kapok_lite_workbook_v1')).transactions.length")
    check('undo returns to the previous workbook', n3 == 10, n3)

    # ---------- goals ----------
    p.click('#tab-goals'); p.wait_for_timeout(100)
    p.click('[data-act="goal-new"]'); p.wait_for_timeout(120)
    p.fill('input[data-edit="goal"][data-f="targetCents"]', '1200'); p.press('input[data-edit="goal"][data-f="targetCents"]', 'Tab'); p.wait_for_timeout(100)
    p.fill('input[data-edit="goal"][data-f="monthlyCents"]', '100'); p.press('input[data-edit="goal"][data-f="monthlyCents"]', 'Tab'); p.wait_for_timeout(100)
    p.click('[data-act="goal-baseline"][data-v="plan"]'); p.wait_for_timeout(100)
    p.fill('input[data-edit="goal-cut"][data-id="groceries"]', '900'); p.press('input[data-edit="goal-cut"][data-id="groceries"]', 'Tab'); p.wait_for_timeout(150)
    check('a cut larger than the spending is limited to it', 'more than you spend' in toast_text(p) and p.eval_on_selector('input[data-edit="goal-cut"][data-id="groceries"]', 'e=>e.value') == '600.00')
    close_toasts(p)
    p.fill('input[data-edit="goal-cut"][data-id="groceries"]', '50'); p.press('input[data-edit="goal-cut"][data-id="groceries"]', 'Tab'); p.wait_for_timeout(150)
    res = p.inner_text('#sheet')
    check('goal projection: $150/mo → 8 months', '8 months' in res and '$150.00' in res, re.findall(r'Time to reach it[^\n]*\n?[^\n]*', res))
    plan_before = p.evaluate("JSON.parse(localStorage.getItem('kapok_lite_workbook_v1')).categories.find(c=>c.id==='groceries').planned")
    p.click('[data-act="goal-apply"]'); p.wait_for_timeout(100); p.click('[data-act="goal-apply-confirm"]'); p.wait_for_timeout(150)
    plan_after = p.evaluate("JSON.parse(localStorage.getItem('kapok_lite_workbook_v1')).categories.find(c=>c.id==='groceries').planned")
    check('experimenting leaves the budget alone; applying updates it', plan_before == 60000 and plan_after == 55000, (plan_before, plan_after))
    close_toasts(p)

    # ---------- bills ----------
    p.click('#tab-bills'); p.wait_for_timeout(100)
    p.click('[data-act="bill-add"]'); p.wait_for_timeout(100)
    p.fill('#b-name', 'Water bill'); p.fill('#b-match', 'City Water'); p.fill('#b-amount', '58'); p.fill('#b-next', '2026-12-20'); p.select_option('#b-cat', 'utilities')
    p.click('[data-act="bill-save"]'); p.wait_for_timeout(150)
    check('a bill can be scheduled by hand', 'Water bill' in p.inner_text('#sheet') and 'scheduled by you' in p.inner_text('#sheet').lower())

    # ---------- sample isolation after all this ----------
    p.click('.wbbtn'); p.wait_for_timeout(80); p.click('[data-act="switch"][data-to="sample"]'); p.wait_for_timeout(200)
    check('sample household still separate', 'Sample household' in p.inner_text('.wb-ind') and p.evaluate("JSON.parse(localStorage.getItem('kapok_lite_workbook_v1')).transactions.every(t=>t.source!=='sample')"))
    p.click('.wbbtn'); p.wait_for_timeout(80); p.click('[data-act="practice"]'); p.wait_for_timeout(100)
    p.click('[data-act="practice-pick"][data-v="committed"]'); p.wait_for_timeout(80)
    check('sorting practice gives feedback', 'Right.' in p.inner_text('.dlg'))
    p.keyboard.press('Escape'); p.wait_for_timeout(80)
    check('Escape closes a dialog', p.query_selector('.dlg') is None)

    # ---------- no network, no errors ----------
    ext = [u for u in reqs if not (u.startswith('file://') or u.startswith('data:') or u.startswith('blob:'))]
    check('no network requests at all', not ext, ext[:5])
    check('no script errors', not errs, errs[:5])
    ctx.close()

    # ---------- phone ----------
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
    p = ctx.new_page(); p.goto(URL); p.wait_for_timeout(300)
    p.tap('[data-act="welcome-go"][data-to="sample"]'); p.wait_for_timeout(200); close_toasts(p)
    over = []
    for tab in ['overview', 'transactions', 'bills', 'budget', 'year', 'goals']:
        p.tap(f'#tab-{tab}'); p.wait_for_timeout(150)
        w = p.evaluate("Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)")
        if w > 391: over.append((tab, w))
    check('phone: no sideways page scrolling on any sheet', not over, over)
    tabs_fit = p.evaluate("(()=>{const r=document.querySelector('.tabs-in');return r.scrollWidth<=r.clientWidth+1})()")
    check('phone: all six worksheet tabs fit on screen', tabs_fit)
    small = p.evaluate("Array.from(document.querySelectorAll('.tab, .btn, .period button, .undo, .wbbtn')).filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect().height).filter(h=>h<34).length")
    check('phone: tap targets at least 34px tall (most 40px+)', small == 0, small)
    p.tap('#tab-transactions'); p.wait_for_timeout(120)
    p.tap('.mitem >> nth=0'); p.wait_for_timeout(150)
    check('phone: tapping a row opens the row editor', 'Edit transaction' in p.inner_text('.dlg'))
    p.fill('#r-notes', 'phone note'); p.tap('[data-act="row-save"]'); p.wait_for_timeout(150)
    p.tap('.mitem >> nth=0'); p.wait_for_timeout(150)
    check('phone: edits save from the row editor', p.input_value('#r-notes') == 'phone note')
    ctx.close(); b.close()


print(sum(r.startswith('PASS') for r in results), 'passed,', sum(r.startswith('FAIL') for r in results), 'failed')
