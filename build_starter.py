import re, json, sys
src = open(sys.argv[1], encoding='utf-8').read().split('\n')
start = next(i for i,l in enumerate(src) if l.startswith('const STARTER_BANK = ['))
end = next(i for i in range(start, len(src)) if src[i].startswith('];'))
entries = re.findall(r'\["([^"]+)","([^"]+)",\'([asm])\'\]', '\n'.join(src[start:end]))
BASE = {'@groceries':'groceries','@dining':'dining','Subscriptions':'subscriptions','Shopping':'shopping','Transportation':'transportation',
 'Utilities':'utilities','Health':'health','Entertainment':'entertainment','Other':'fees','Housing':'household','Insurance':'insurance',
 'Income':'other-income','Savings & Investing':'savings','Transfer':'transfer','Education':'childcare'}
def rx(p): return re.compile(p)
OVR = [  # (kapok category or None, keyword regex, lite id or None to drop, forced tier or None)
 ('Housing', rx(r'mortgage|rent payment|^hoa$|property management|apartment|realty|leasing office|escrow'), 'housing', None),
 ('Transportation', rx(r'air|airline|airport|rental car|hertz|avis|enterprise rent|budget rent|national car|alamo|turo|amtrak|greyhound|megabus'), 'travel', None),
 ('Transportation', rx(r'financial|ford credit|capital|motor accept|motor finance|ally auto'), 'car-payment', None),
 ('Utilities', rx(r'verizon|at and t|t mobile|tmobile|sprint|xfinity|comcast|spectrum|charter comm|cox comm|optimum|frontier comm|centurylink|windstream|mediacom|google fiber|starlink|hughesnet|viasat|mint mobile|visible wireless|cricket|boost mobile|metro pcs|straight talk|tracfone|consumer cellular|us cellular|internet service'), 'phone-internet', None),
 ('Health', rx(r'gym|fitness|ymca|peloton|classpass|crossfit|equinox|orange ?theory'), 'subscriptions', None),
 ('Health', rx(r'veterinar|animal hospital'), 'pets', None),
 ('Shopping', rx(r'petco|petsmart|chewy'), 'pets', None),
 ('Shopping', rx(r'dollar general|dollar tree|family dollar|home depot|lowe s|menards|ace hardware'), 'household', 's'),
 ('Shopping', rx(r'^(walmart|target|costco|amazon|amzn.*|sams club|bj s wholesale)$'), 'shopping', 's'),
 ('Education', rx(r'student loan|navient|nelnet|mohela|sallie mae|great lakes'), 'debt', None),
 ('Other', rx(r'church|tithe|donation|charity|red cross|united way|st jude|aspca|gofundme'), 'giving', None),
 ('Other', rx(r'salon|barber|clips|supercuts|nail spa|day spa'), 'personal', None),
 ('Other', rx(r'^atm withdrawal$|^mobile banking$|^online banking$|^money order$|^cashier check$'), None, None),
 ('Income', rx(r'^(b pr payment|state of nc|nc dept|workday|refund)$'), None, None),
 ('Income', rx(r'payroll|direct dep|salary|wages|paycheck|paychex'), 'paycheck', None),
 ('Transfer', rx(r'mobile deposit|mobile check deposit|remote deposit|online payment|bill pay'), None, None),
 ('Transfer', rx(r'credit card payment|card payment|autopay|pmt|crcardpmt|credit crd|card online|e ?payment|payment thank you'), 'card-payment', None),
 ('Transfer', rx(r'transfer to sav'), 'savings', None),
 ('Transfer', rx(r'zelle|venmo|cash app|apple cash|western union|moneygram|wire transfer'), 'transfer', 's'),
 ('Subscriptions', rx(r'annual fee'), 'fees', None),
]
out = []
for kw, cat, tier in entries:
  lid = BASE.get(cat); t = 'a' if tier == 'a' else 's'
  for (c, r, l, ft) in OVR:
    if c == cat and r.search(kw):
      lid = l; t = ft or t; break
  if lid: out.append(f'{kw}|{lid}|{t}')
extra = ['payment thank you|card-payment|a','autopay payment|card-payment|a','interest charge|fees|a','finance charge|fees|a',
         'reimbursement|other-income|s','tax refund|other-income|s','interest earned|other-income|a']
seen = set(); final = []
for e in out + extra:
  k = e.split('|')[0]
  if k in seen: continue
  seen.add(k); final.append(e)
open('src/starter.js','w').write('/* Starter keyword bank: adapted from KAPOK Base STARTER_BANK (%d entries), mapped to KAPOK Lite categories. a = applied automatically, s = suggested (needs a tap to confirm). */\nwindow.KL_STARTER = %s;\n' % (len(final), json.dumps('\n'.join(final))))
print(len(entries), 'kapok entries ->', len(final), 'lite entries')
from collections import Counter
print(Counter(x.split('|')[1] for x in final))
print(Counter(x.split('|')[2] for x in final))
