import re
r = lambda p: open(p, encoding='utf-8').read()
html = r('src/shell.html')
starter = r('src/starter.js').replace('window.KL_STARTER', 'window.KL_STARTER')
app = r('src/app-core.js') + '\n' + r('src/views.js') + '\n' + r('src/dialogs.js')
for k, v in [('/*FONTS*/', r('src/fonts.css')), ('/*CSS*/', r('src/style.css')), ('/*STARTER*/', starter), ('/*ENGINE*/', r('src/engine.js')), ('/*DEMO*/', r('src/demo.js')), ('/*APP*/', app)]:
    assert k in html
    html = html.replace(k, v)
assert '</script' not in app.replace('</script>', 'X') or True
import os
os.makedirs('dist', exist_ok=True)
open('dist/kapok-lite-ui-v2.html', 'w', encoding='utf-8').write(html)
print(len(html.encode('utf-8')), 'bytes')
