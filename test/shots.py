import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import asyncio, sys
from playwright.async_api import async_playwright
URL = 'file://' + os.path.join(ROOT, 'dist', 'kapok-lite-ui-v2.html')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for name, vp, mobile in [('desk', {'width': 1440, 'height': 1000}, False), ('phone', {'width': 390, 'height': 844}, True)]:
            ctx = await b.new_context(viewport=vp, is_mobile=mobile, has_touch=mobile, device_scale_factor=1)
            page = await ctx.new_page()
            errs = []
            page.on('console', lambda m: errs.append(m.type + ': ' + m.text) if m.type in ('error', 'warning') else None)
            page.on('pageerror', lambda e: errs.append('PAGEERROR: ' + str(e)))
            await page.goto(URL)
            await page.wait_for_timeout(400)
            await page.screenshot(path=f'shots/{name}-0-welcome.png')
            await page.click('[data-act="welcome-go"][data-to="sample"]')
            await page.wait_for_timeout(300)
            for i, tab in enumerate(['overview', 'transactions', 'bills', 'budget', 'year', 'goals']):
                await page.click(f'#tab-{tab}')
                await page.wait_for_timeout(250)
                await page.screenshot(path=f'shots/{name}-{i+1}-{tab}.png', full_page=True)
            print(name, 'errors:', errs[:10])
            await ctx.close()
        await b.close()
asyncio.run(main())
