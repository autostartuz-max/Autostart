# Paket matni asl hujjat bilan mosmi: har bir lex.uz elementi (izohlardan tashqari) matni paketda bormi,
# tartibi saqlanganmi, ortiqcha (asl hujjatda yo'q) matn qo'shilmaganmi.
import json, re, sys, os
sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dom import qur
import email
from email import policy

MHT, PAKET = sys.argv[1], sys.argv[2]
msg = email.message_from_binary_file(open(MHT, 'rb'), policy=policy.default)
html = next(q.get_payload(decode=True).decode('utf8') for q in msg.walk() if q.get_content_type() == 'text/html')
cont = next(t for t in qur(html).hammasi() if t.att.get('id') == 'divCont')

YUQ = str.maketrans('⁰¹²³⁴⁵⁶⁷⁸⁹°', '0123456789o')
def norm(s):
    s = s.replace('**', '').replace('∗', '*').replace(' ', ' ').translate(YUQ)
    return re.sub(r'\s+', '', s)  # bo'sh joylarsiz: faqat harflar ketma-ketligi solishtiriladi

asl = []
for e in cont.bola:
    if isinstance(e, str) or 'lx_no_select' in e.sinf():
        continue
    t = e if 'PUBLICATION_ORIGIN' in e.sinf() else next((b for b in e.bola if not isinstance(b, str) and 'lx_elem2' not in b.sinf()), None)
    if t is None:
        continue
    m = norm(t.matn())
    if m:
        asl.append((e.sinf(), m))

p = json.load(open(PAKET, encoding='utf8'))
qism = []
for b in p['boblar']:
    qism.append(norm(b['nom']))
    for d in b['darslar']:
        qism.append(norm(d['nom']))
        for x in d['bloklar']:
            if x['tur'] in ('matn', 'sarlavha'):
                qism.append(norm(x['matn']))
yangi = ''.join(qism)

# 1) Har bir asl element paketda, tartib bilan
joy, topilmadi, tartibsiz = 0, [], 0
for s, m in asl:
    i = yangi.find(m, joy)
    if i < 0:
        j = yangi.find(m)
        if j < 0:
            topilmadi.append((s, m[:90]))
        else:
            tartibsiz += 1
        continue
    joy = i + len(m)
print('Asl elementlar:', len(asl), '| topilmadi:', len(topilmadi), '| tartibi boshqa:', tartibsiz)
for s, m in topilmadi[:30]:
    print('  YO\'Q:', s, m)

# 2) Paketdagi ortiqcha matn (asl hujjatda yo'q bo'laklar): asl matnni olib tashlab qolganini ko'ramiz
qoldiq = yangi
for s, m in sorted(asl, key=lambda x: -len(x[1])):
    qoldiq = qoldiq.replace(m, '|', 1)
qoldiq = [q for q in qoldiq.split('|') if q]
print('Asl matnda yo\'q bo\'laklar (bob/dars nomlari kutiladi):', len(qoldiq))
for q in qoldiq:
    print('  +', q[:120])
