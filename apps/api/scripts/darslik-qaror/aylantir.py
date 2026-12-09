# lex.uz dagi 172-son qaror (MHTML nusxa) -> Darslik paketi (boblar -> darslar -> bloklar) + rasmlar.
# Ishlatish: python -I aylantir.py <qaror.mht> <chiqish papkasi>
# Matn o'zgartirilmaydi: faqat lex.uz izohlari (o'zgartirish tarixi, "oldingi tahrirga qarang", tasnif) tashlanadi.
import email, json, os, re, sys
from email import policy
sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dom import qur

MHT, CHIQ = sys.argv[1], sys.argv[2]
os.makedirs(os.path.join(CHIQ, 'rasm'), exist_ok=True)

# ---------- MHTML: asosiy HTML va rasmlar ----------
# Qismlar "Content-Transfer-Encoding: binary" — baytma-bayt ajratiladi (email kutubxonasi qator oxirlarini o'zgartirib,
# JPEG fayllarni buzadi).
xom = open(MHT, 'rb').read()
chegara = b'--' + re.search(rb'boundary="([^"]+)"', xom).group(1)
html, rasmlar = None, {}
for qism_b in xom.split(chegara)[1:]:
    if qism_b.startswith(b'--'):
        break
    bosh, _, tana = qism_b.lstrip(b'\r\n').partition(b'\r\n\r\n')
    if tana.endswith(b'\r\n'):
        tana = tana[:-2]
    sarl = dict(re.findall(rb'^([A-Za-z-]+): (.*?)\r?$', bosh, re.M))
    t = sarl.get(b'Content-Type', b'').decode().split(';')[0].strip()
    loc = sarl.get(b'Content-Location', b'').decode()
    kod = sarl.get(b'Content-Transfer-Encoding', b'binary').decode().lower()
    if kod == 'quoted-printable':
        import quopri; tana = quopri.decodestring(tana)
    elif kod == 'base64':
        import base64; tana = base64.b64decode(tana)
    if t == 'text/html' and html is None:
        html = tana.decode('utf8')
    elif t.startswith('image/') and 'lex.uz/files/' in loc:
        rasmlar[loc] = (t, tana)
holat = re.search(rb'Snapshot-Content-Location: \S*ONDATE=([0-9.]+)', xom)
holat = re.match(r'(.*)', holat.group(1).decode()) if holat else None

ildiz = qur(html)
cont = next(t for t in ildiz.hammasi() if t.att.get('id') == 'divCont')

# ---------- Matn ----------
YUQORI = str.maketrans('0123456789', '⁰¹²³⁴⁵⁶⁷⁸⁹')

def yuqori(s):
    s = s.strip()
    if s == 'o':
        return '°'
    return s.translate(YUQORI) if re.fullmatch(r'[0-9]+', s) else s

def qatorlar(t, qalin=False):
    """Tugun -> [(matn, qalinmi)] bo'laklari; <br> -> '\n', <p> -> xatboshi."""
    q = []
    for b in t.bola:
        if isinstance(b, str):
            q.append((b, qalin))
        elif b.teg == 'br':
            q.append(('\n', False))
        elif b.teg in ('script', 'style', 'img', 'table'):
            pass
        elif b.teg == 'sup':
            q.append((yuqori(b.matn()), qalin))
        elif b.teg in ('strong', 'b'):
            q.extend(qatorlar(b, True))
        elif b.teg == 'p':
            q.append(('\n\n', False))
            q.extend(qatorlar(b, qalin))
            q.append(('\n\n', False))
        else:
            q.extend(qatorlar(b, qalin))
    return q

def matn(t, qalin_ruxsat=True):
    """Bo'laklarni yig'ish: qalin -> **...**, '*' -> '∗' (aks holda **qalin** belgisi bilan aralashadi)."""
    bol = [(s.replace(' ', ' ').replace('*', '∗'), q and qalin_ruxsat) for s, q in qatorlar(t)]
    # Ketma-ket qalin bo'laklar (orasida faqat bo'sh joy) bitta bo'lsin
    birl = []
    for s, q in bol:
        if birl and birl[-1][1] == q:
            birl[-1] = (birl[-1][0] + s, q)
        elif birl and q and not s.strip() == '' and len(birl) >= 2 and birl[-2][1] and not birl[-1][0].strip() and '\n' not in birl[-1][0]:
            ora = birl.pop()
            birl[-1] = (birl[-1][0] + ora[0] + s, True)
        else:
            birl.append((s, q))
    chiq = []
    for s, q in birl:
        if q and s.strip():
            bosh = s[:len(s) - len(s.lstrip())]
            oxir = s[len(s.rstrip()):]
            ichi = re.sub(r'\s+', ' ', s.strip())
            chiq.append(bosh + '**' + ichi + '**' + oxir)
        else:
            chiq.append(s)
    m = ''.join(chiq)
    m = re.sub(r'[ \t\r\f\v]+', ' ', m)
    m = re.sub(r' *\n *', '\n', m)
    m = re.sub(r'\n{3,}', '\n\n', m)
    return m.strip()

def jadval_matni(t):
    qator = []
    for i, tr in enumerate(x for x in t.hammasi() if x.teg == 'tr'):
        h = [re.sub(r'\s+', ' ', matn(td, False)).strip() for td in tr.bola if not isinstance(td, str) and td.teg in ('td', 'th')]
        h = [x for x in h if x]
        if not h:
            continue
        s = ' — '.join(h)
        qator.append(s)
    return '\n'.join(qator)

def rasm_srclari(t):
    return [x.att.get('src', '') for x in t.hammasi() if x.teg == 'img' and 'lex.uz/files/' in x.att.get('src', '')]

# ---------- Elementlar ketma-ketligi ----------
elementlar = []
for e in cont.bola:
    if isinstance(e, str):
        continue
    s = e.sinf()
    if 'lx_no_select' in s:  # lex.uz izohlari: o'zgartirish tarixi, "oldingi tahrirga qarang", tasnif
        continue
    tur = s.replace(' lx_elem', '').strip()
    if tur == 'PUBLICATION_ORIGIN':
        ichki = e
    else:
        ichki = next((b for b in e.bola if not isinstance(b, str) and 'lx_elem2' not in b.sinf()), None)
        if ichki is None:
            continue
    elementlar.append((tur, ichki))

# ---------- Bo'limlarga ajratish ----------
boblar = []      # {nom, darslar: [{nom, tavsif, bloklar}]}
bob = dars = None
tamp = []        # joriy matn xatboshilari
rasm_fayllar = {}

def yangi_bob(nom):
    global bob, dars
    yopish()
    bob = {'nom': nom, 'darslar': []}
    boblar.append(bob)
    dars = None

def yangi_dars(nom, tavsif=''):
    global dars
    yopish()
    dars = {'nom': nom, 'tavsif': tavsif, 'bloklar': []}
    bob['darslar'].append(dars)

def yopish():
    """Yig'ilgan xatboshilarni 'matn' bloklariga (har biri <= 15000 belgi)."""
    global tamp
    if dars is None or not tamp:
        tamp = []
        return
    joriy = ''
    for p in tamp:
        if joriy and len(joriy) + 2 + len(p) > 15000:
            dars['bloklar'].append({'tur': 'matn', 'matn': joriy})
            joriy = ''
        joriy = (joriy + '\n\n' + p) if joriy else p
    if joriy:
        dars['bloklar'].append({'tur': 'matn', 'matn': joriy})
    tamp = []

def blok(b):
    yopish()
    dars['bloklar'].append(b)

buzuq_rasm = False  # lex.uz dagi rasm buzuq bo'lsa, keyingi belgi raqami katalogdan ko'rsatiladi

def rasm_blok(src):
    global buzuq_rasm
    if src not in rasmlar:
        print('RASM YOQ:', src)
        return
    try:
        import io
        from PIL import Image
        Image.open(io.BytesIO(rasmlar[src][1])).load()
    except Exception as e:
        print('BUZUQ RASM (brauzer ham ko\'rsatmaydi), o\'rniga katalogdagi belgi:', src, str(e)[:60])
        buzuq_rasm = True
        return
    nom = re.sub(r'\D', '', src.split('/files/')[1].split('.')[0]) + '.jpg'
    open(os.path.join(CHIQ, 'rasm', nom), 'wb').write(rasmlar[src][1])
    rasm_fayllar[nom] = src
    blok({'tur': 'rasm', 'fayl': 'rasm/' + nom, 'izoh': ''})

# Yo'l belgisi sarlavhasi: "1.18.1 — 1.18.3. “Yo'lning torayishi”", "2.3.2, 2.3.3. “...”", "1.25.2. Pastlab uchuvchi qushlar"
RAQ = r'\d+\.\d+(?:\.\d+)?'
BELGI = re.compile(r'^\s*(?:\*\*)?(' + RAQ + r'\.?(?:\s*(?:,|va|—|–|-)\s*' + RAQ + r'\.?)*)\s*(“|"|[A-ZʻOʼÂÀ])')

def belgi_raqamlari(bosh):
    raqamlar = []
    qism = re.split(r'\s*(,|va)\s*', bosh)
    for q in qism:
        if q in (',', 'va') or not q.strip():
            continue
        r = re.match(r'(' + RAQ + r')\.?\s*(?:—|–|-)\s*(' + RAQ + r')\.?$', q.strip())
        if r:
            a, b = r.group(1).split('.'), r.group(2).split('.')
            if a[:-1] == b[:-1] and int(a[-1]) < int(b[-1]) <= int(a[-1]) + 30:
                raqamlar += ['.'.join(a[:-1] + [str(i)]) for i in range(int(a[-1]), int(b[-1]) + 1)]
                continue
            raqamlar += [r.group(1), r.group(2)]
        else:
            raqamlar.append(q.strip().rstrip('.'))
    return raqamlar

def bandlar_oraligi(d):
    """Dars tavsifi: Qoidalarning band raqamlari oralig'i (masalan "12–23-bandlar")."""
    raq = []
    for b in d['bloklar']:
        if b['tur'] != 'matn':
            continue
        for p in b['matn'].split('\n\n'):
            m = re.match(r'^(\d+[⁰¹²³⁴⁵⁶⁷⁸⁹]*)\. ', p)
            if m:
                raq.append(m.group(1))
    if not raq:
        return ''
    return f'{raq[0]}-band' if len(raq) == 1 or raq[0] == raq[-1] else f'{raq[0]}–{raq[-1]}-bandlar'

qism = 'qaror'
belgi_qismi = False
statistika = {'xatboshi': 0, 'belgi_bloki': 0, 'rasm': 0, 'jadval': 0}
belgi_hammasi = []

yangi_bob('Vazirlar Mahkamasining 172-son qarori')
yangi_dars('Qaror matni', '2022-yil 12-aprel, 172-son')

for tur, t in elementlar:
    m = matn(t) if tur not in ('TEXT_HEADER_DEFAULT', 'ACT_TITLE_APPL', 'APPL_BANNER_LANDSCAPE_TITLE') else matn(t, False)
    srclar = rasm_srclari(t)
    jadvallar = [x for x in t.hammasi() if x.teg == 'table']

    if tur == 'APPL_BANNER_LANDSCAPE_TITLE':
        b = re.sub(r'\s+', ' ', m)
        if 'qaroriga 1-ILOVA' in b:
            qism = 'yhq'; yangi_bob('Yoʻl harakati qoidalari')
        elif 'qoidalariga 1-ILOVA' in b:
            qism = 'belgilar'; yangi_bob('Yoʻl belgilari (Qoidalarga 1-ilova)')
        elif 'qoidalariga 2-ILOVA' in b:
            qism = 'chiziqlar'; yangi_bob('Yoʻl chiziqlari (Qoidalarga 2-ilova)')
        elif 'qoidalariga 3-ILOVA' in b:
            qism = 'texnik'; yangi_bob('Transport vositalaridan foydalanishni taqiqlovchi shartlar (Qoidalarga 3-ilova)')
        elif 'qoidalariga 4-ILOVA' in b:
            qism = 'xavflilik'; yangi_bob('Xavflilik belgilari (Qoidalarga 4-ilova)')
            yangi_dars('Xavflilik belgilari', 'Xavfli yuk tashiydigan transport vositalarining belgilari')
        elif 'qaroriga 2-ILOVA' in b:
            qism = 'qaror2'; bob = boblar[0]
            yopish()
            dars = None
            yangi_dars('Kuchini yoʻqotgan qarorlar roʻyxati', 'Qarorga 2-ilova')
        else:
            print('NOMALUM BANNER:', b)
        continue
    if tur == 'ACT_TITLE_APPL':
        if qism == 'qaror2':
            blok({'tur': 'sarlavha', 'matn': m})
        continue  # ilova nomi bob nomida
    if tur == 'TEXT_HEADER_DEFAULT':
        yangi_dars(m)
        continue

    # 3-ilova: "1. Tormoz tizimlari" kabi qisqa raqamli sarlavhalar -> alohida dars
    if qism == 'texnik' and tur == 'ACT_TEXT':
        if re.fullmatch(r'\d+\. [A-ZʻOʼGʻ][^.;:]{2,70}[.:]?', m):
            yangi_dars(m.rstrip('.:'))
            continue
        if dars is None:
            yangi_dars('Umumiy qoidalar')
        if m.startswith('Ushbu ilovada'):
            yangi_dars('Transport vositalarining toifalari', 'M, N, O va L toifalar')
    # 1-ilova oxiri: svetoforlar va tasvirlar
    if qism == 'belgilar' and tur == 'TEXT_CENTER' and m.startswith('Transport svetoforlari'):
        yangi_dars('Svetoforlar va belgilar jadvali', 'Svetofor turlari; yoʻl belgilari, svetoforlar va taniqlik belgilari rasmlari')
        blok({'tur': 'sarlavha', 'matn': m.rstrip('.')})
        continue
    if qism == 'belgilar' and tur == 'TEXT_CENTER' and m.startswith('Piyodalar svetoforlari'):
        blok({'tur': 'sarlavha', 'matn': m.rstrip('.')})
        continue
    if qism == 'qaror' and tur == 'ACT_FORM' and tamp:
        tamp[-1] = tamp[-1] + ' ' + m  # "O'zbekiston Respublikasi Vazirlar Mahkamasining" + "qarori" — bitta qator
        continue
    if qism == 'qaror' and tur == 'ACT_TITLE':
        blok({'tur': 'sarlavha', 'matn': m})
        continue
    if qism == 'qaror2' and tur == 'ACT_FORM':
        tamp.append('**' + m + '**')
        continue

    for src in srclar:
        rasm_blok(src); statistika['rasm'] += 1
    for j in jadvallar:
        jm = jadval_matni(j)
        if jm:
            tamp.append(jm); statistika['jadval'] += 1
    if not m or (jadvallar and tur == 'BY_DEFAULT'):
        continue
    if dars is None:
        print('DARSSIZ MATN:', tur, m[:80]); continue

    # Yo'l belgisi sarlavhasi oldidan — katalogdagi rasm va nom
    if qism == 'belgilar' and (dars['nom'][:1].isdigit() or buzuq_rasm) and tur in ('ACT_TEXT', 'TEXT_BOLD_CENTER'):
        buzuq_rasm = False
        r = BELGI.match(m)
        if r:
            raq = belgi_raqamlari(r.group(1))
            if raq:
                blok({'tur': 'belgilar', 'raqamlar': raq[:24]})
                belgi_hammasi += raq
                statistika['belgi_bloki'] += 1
    tamp.append(m)
    statistika['xatboshi'] += 1

yopish()

# Tavsiflar
for b in boblar:
    for d in b['darslar']:
        if b['nom'] == 'Yoʻl harakati qoidalari':
            d['tavsif'] = bandlar_oraligi(d)
        elif b['nom'].startswith(('Yoʻl belgilari', 'Yoʻl chiziqlari')) and d['nom'][:1].isdigit():
            raq = []
            for x in d['bloklar']:
                if x['tur'] == 'belgilar':
                    raq += x['raqamlar']
                elif x['tur'] == 'matn' and b['nom'].startswith('Yoʻl chiziqlari'):
                    raq += re.findall(r'(?:^|\n\n)(\d+\.\d+(?:\.\d+)?) [—(-]', x['matn'])
            if raq:
                d['tavsif'] = f'{raq[0]} – {raq[-1]}'

paket = {
    'manba': 'https://lex.uz/docs/-5953883' + (f' ({holat.group(1)} holatidagi tahrir)' if holat else ''),
    'boblar': boblar,
}
json.dump(paket, open(os.path.join(CHIQ, 'paket.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
json.dump(sorted(set(belgi_hammasi), key=lambda s: [int(x) for x in s.split('.')]), open(os.path.join(CHIQ, 'belgilar.json'), 'w'), ensure_ascii=False)

print('Statistika:', statistika, 'rasm fayllari:', len(rasm_fayllar))
for b in boblar:
    print('BOB:', b['nom'], '—', len(b['darslar']), 'dars')
    for d in b['darslar']:
        uz = sum(len(x.get('matn', '')) for x in d['bloklar'])
        print(f"   {d['nom'][:70]:70s} | {d['tavsif'][:34]:34s} | {len(d['bloklar']):3d} blok, {uz:6d} belgi")
