# Ishga tushirish: python apps/web/scripts/fasl_ikona.py  (PIL, numpy). Natija: res/mipmap-*/ic_launcher_{qish,kuz,bahor}*.
# Fasliy ilova belgilari (qish / kuz / bahor) — Android adaptive icon qatlamlari va eski (API<26) PNG belgilar.
# Asos: res/mipmap-*/ic_launcher_{foreground,background}.png; bezak 4x o'lchamda chiziladi va kichraytiriladi.
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw

RES = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'android', 'app', 'src', 'main', 'res')
OUT_PREVIEW = os.environ.get('TEMP', '.')  # ko'rinish varag'i (fasl-ikonalar.png) shu yerga
ZICHLIK = {'ldpi': 81, 'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
S = 4  # 4x chizish
N = 432

fg0 = Image.open(os.path.join(RES, 'mipmap-xxxhdpi', 'ic_launcher_foreground.png')).convert('RGBA')
bg0 = Image.open(os.path.join(RES, 'mipmap-xxxhdpi', 'ic_launcher_background.png')).convert('RGBA')
alfa = np.array(fg0)[:, :, 3]

# Bezak koordinatalari ESKI joylashuvdagi old qatlam (432×432) bo'yicha yozilgan (2026-11-30): logotip burilmagan,
# emblema.png 239/515 masshtabda (110, 106) da. 2026-12-01 dan logotip burilgan va markazlangan (scripts/ikonkalar.cjs
# → assets/ikonka-joylashuv.json) — har bir nuqta T() bilan yangi joyga o'tadi, o'lchamlar SK ga, burchaklar BUR ga.
import json
ESKI_S, ESKI_CHAP, ESKI_TEPA = 239 / 515, 110, 106
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'ikonka-joylashuv.json'), encoding='utf-8') as _fh:
    JOY = json.load(_fh)
_m, _j = JOY['manba'], JOY['joy']
_TH = math.radians(JOY['burilish'])
_K = _j['boyi'] / _m['kesimBoyi']
SK = _K / ESKI_S
BUR = JOY['burilish']

def T(x, y):
    """Eski old qatlamdagi nuqta → yangi old qatlamdagi o'sha nuqta (emblema orqali)"""
    u, v = (x - ESKI_CHAP) / ESKI_S, (y - ESKI_TEPA) / ESKI_S
    dx, dy = u - _m['eni'] / 2, v - _m['boyi'] / 2
    xr = _m['burilganEni'] / 2 + dx * math.cos(_TH) - dy * math.sin(_TH)
    yr = _m['burilganBoyi'] / 2 + dx * math.sin(_TH) + dy * math.cos(_TH)
    return _j['chap'] + (xr - _m['kesimChap']) * _K, _j['tepa'] + (yr - _m['kesimTepa']) * _K

def yangi():
    return Image.new('RGBA', (N * S, N * S), (0, 0, 0, 0))

def kichrayt(im):
    return im.resize((N, N), Image.LANCZOS)

def p(x, y):
    return (x * S, y * S)

# ---------- shakllar ----------
def qor_parcha(d, cx, cy, r, w=2.2, rang=(255, 255, 255, 255)):
    for k in range(6):
        a = math.radians(k * 60 + 90)
        x2, y2 = cx + r * math.cos(a), cy - r * math.sin(a)
        d.line([p(cx, cy), p(x2, y2)], fill=rang, width=int(w * S))
        for s in (-1, 1):  # shoxchalar
            bx, by = cx + 0.58 * r * math.cos(a), cy - 0.58 * r * math.sin(a)
            b = a + s * math.radians(42)
            d.line([p(bx, by), p(bx + 0.34 * r * math.cos(b), by - 0.34 * r * math.sin(b))], fill=rang, width=int(w * 0.85 * S))
    d.ellipse([p(cx - w * 0.9, cy - w * 0.9), p(cx + w * 0.9, cy + w * 0.9)], fill=rang)

def nuqta(d, cx, cy, r, rang=(255, 255, 255, 235)):
    d.ellipse([p(cx - r, cy - r), p(cx + r, cy + r)], fill=rang)

def barg(d, cx, cy, uzun, burchak, rang, tomir):
    """Bodom shaklidagi barg: o'rta tomir va bandi bilan"""
    a = math.radians(burchak)
    en = uzun * 0.46
    nuq = []
    for i in range(0, 41):
        t = i / 40
        nuq.append((t * uzun - uzun / 2, -(en / 2) * math.sin(math.pi * t) ** 0.85))
    for i in range(40, -1, -1):
        t = i / 40
        nuq.append((t * uzun - uzun / 2, (en / 2) * math.sin(math.pi * t) ** 0.85))
    buril = lambda x, y: (cx + x * math.cos(a) - y * math.sin(a), cy + x * math.sin(a) + y * math.cos(a))
    d.polygon([p(*buril(x, y)) for x, y in nuq], fill=rang)
    x1, y1 = buril(-uzun / 2 - uzun * 0.16, 0)
    x2, y2 = buril(uzun / 2 * 0.86, 0)
    d.line([p(x1, y1), p(x2, y2)], fill=tomir, width=int(max(1.4, uzun * 0.045) * S))
    for t in (-0.22, 0.05, 0.3):  # yon tomirlar
        bx, by = buril(t * uzun, 0)
        for s in (-1, 1):
            ex, ey = buril(t * uzun + uzun * 0.13, s * en * 0.3)
            d.line([p(bx, by), p(ex, ey)], fill=tomir, width=int(max(1, uzun * 0.03) * S))

def gul(d, cx, cy, r, rang, markaz=(250, 204, 21, 255)):
    for k in range(5):
        a = math.radians(k * 72 - 90)
        px, py = cx + 0.52 * r * math.cos(a), cy + 0.52 * r * math.sin(a)
        pr = 0.46 * r
        d.ellipse([p(px - pr, py - pr), p(px + pr, py + pr)], fill=rang)
    mr = 0.3 * r
    d.ellipse([p(cx - mr, cy - mr), p(cx + mr, cy + mr)], fill=markaz)

def yaproq(d, cx, cy, uzun, burchak):
    barg(d, cx, cy, uzun, burchak, (76, 175, 80, 255), (46, 125, 50, 255))

# ---------- qor qalpog'i: logotipning yuqori qirrasi bo'ylab ----------
def qor_qalpoq(d):
    ytop = {}
    for x in range(100, 350):
        ust = np.where(alfa[:, x] > 140)[0]
        if len(ust):
            ytop[x] = float(ust[0])
    xs = sorted(ytop)
    sil = {}
    for x in xs:  # silliqlash (5 piksel)
        q = [ytop[k] for k in range(x - 2, x + 3) if k in ytop]
        sil[x] = sum(q) / len(q)
    # qiyalik: faqat qor turadigan (tik bo'lmagan) joylar
    yaroqli = [x for x in xs if x - 3 in sil and x + 3 in sil and abs(sil[x + 3] - sil[x - 3]) / 6 < 0.95]
    # uzluksiz bo'laklar
    bolaklar, joriy = [], []
    for x in yaroqli:
        if joriy and x != joriy[-1] + 1:
            bolaklar.append(joriy); joriy = []
        joriy.append(x)
    if joriy:
        bolaklar.append(joriy)
    for b in bolaklar:
        if len(b) < 14:
            continue
        ust, ost = [], []
        for x in b:
            uch = min(x - b[0], b[-1] - x)
            torayish = min(1.0, uch / 12.0)
            torayish = torayish * torayish * (3 - 2 * torayish)  # smoothstep
            t = (10.5 + 2.6 * math.sin(x * 0.21) + 1.6 * math.sin(x * 0.53 + 1.3)) * torayish
            ust.append(p(x, sil[x] - t))
            ost.append(p(x, sil[x] + 2.8))
        d.polygon(ust + ost[::-1], fill=(255, 255, 255, 255))
        # yuqori chetida juda och ko'k chiziq — qor hajmi seziladi
        d.line(ust, fill=(214, 230, 245, 255), width=int(1.2 * S))

# ---------- fasllar ----------
def qish():
    old = yangi(); d = ImageDraw.Draw(old)
    qor_qalpoq(d)
    fon = yangi(); f = ImageDraw.Draw(fon)
    for cx, cy, r in [(122, 112, 10), (296, 102, 13), (350, 262, 8), (294, 320, 11), (148, 328, 9), (94, 232, 11),
                      (228, 230, 9), (198, 88, 8), (244, 354, 8), (352, 180, 7)]:
        x, y = T(cx, cy)
        qor_parcha(f, x, y, r * SK, w=max(1.8, r * SK * 0.2))
    for cx, cy, r in [(178, 100, 2.6), (332, 298, 2.4), (108, 282, 2.6), (262, 334, 2.2), (90, 180, 2.4), (318, 132, 2.2), (166, 352, 2.2)]:
        nuqta(f, *T(cx, cy), r * SK)
    return old, fon, 'Autostart❄️'

def kuz():
    old = yangi(); d = ImageDraw.Draw(old)
    # yuqori qirradagi y — barg logotip ustida "yotsin"
    yt = lambda x: float(np.where(alfa[:, int(round(x))] > 140)[0][0])
    # eski joylashuvda x=262 dagi yuqori qirra (y=128) ustida yotgan barg — yangi joyda ham qirra ustida
    bx, _ = T(262, 128)
    barg(d, bx, yt(bx) - 7 * SK, 58 * SK, -18 + BUR, (240, 138, 36, 255), (150, 72, 14, 255))
    barg(d, *T(150, 330), 46 * SK, 38 + BUR, (217, 83, 43, 255), (128, 40, 18, 255))
    barg(d, *T(336, 252), 40 * SK, -62 + BUR, (224, 165, 38, 255), (140, 96, 10, 255))
    fon = yangi(); f = ImageDraw.Draw(fon)
    for cx, cy, l, a, rg, tm in [(118, 112, 26, 25, (181, 86, 42, 255), (110, 48, 20, 255)),
                                  (300, 100, 30, -35, (201, 162, 39, 255), (120, 90, 12, 255)),
                                  (96, 236, 24, 70, (140, 59, 29, 255), (86, 34, 14, 255)),
                                  (232, 232, 20, 10, (201, 120, 40, 255), (120, 66, 18, 255)),
                                  (292, 322, 26, -10, (181, 86, 42, 255), (110, 48, 20, 255)),
                                  (200, 90, 18, 60, (224, 165, 38, 255), (140, 96, 10, 255))]:
        barg(f, *T(cx, cy), l * SK, a + BUR, rg, tm)
    return old, fon, 'Autostart🍂'

def bahor():
    old = yangi(); d = ImageDraw.Draw(old)
    yaproq(d, *T(312, 300), 30 * SK, -30 + BUR)
    yaproq(d, *T(276, 326), 26 * SK, 20 + BUR)
    gul(d, *T(298, 292), 23 * SK, (244, 114, 182, 255))
    gul(d, *T(330, 260), 16 * SK, (249, 168, 212, 255))
    gul(d, *T(268, 320), 14 * SK, (253, 226, 239, 255))
    gul(d, *T(132, 128), 15 * SK, (249, 168, 212, 255))
    fon = yangi(); f = ImageDraw.Draw(fon)
    for cx, cy, r, rg in [(118, 102, 9, (249, 168, 212, 230)), (300, 100, 11, (244, 114, 182, 230)), (94, 236, 8, (253, 226, 239, 230)),
                          (228, 230, 8, (249, 168, 212, 230)), (156, 334, 9, (244, 114, 182, 230)), (352, 196, 7, (253, 226, 239, 230)),
                          (200, 88, 7, (244, 114, 182, 230))]:
        gul(f, *T(cx, cy), r * SK, rg)
    return old, fon, 'Autostart🌸'

def saqla(nom, old_bezak, fon_bezak):
    oldingi = Image.alpha_composite(fg0, kichrayt(old_bezak))
    fon = Image.alpha_composite(bg0, kichrayt(fon_bezak))
    for dz, o in ZICHLIK.items():
        papka = os.path.join(RES, 'mipmap-' + dz)
        oldingi.resize((o, o), Image.LANCZOS).save(os.path.join(papka, f'ic_launcher_{nom}_foreground.png'), optimize=True)
        fon.resize((o, o), Image.LANCZOS).save(os.path.join(papka, f'ic_launcher_{nom}_background.png'), optimize=True)
        # Eski (API<26) belgilar: asl belgidagi ramka (masshtab 0.6185, markazda) va asl shakl niqobi
        for qoshimcha in ('', '_round'):
            asl = Image.open(os.path.join(papka, f'ic_launcher{qoshimcha}.png')).convert('RGBA')
            o2 = asl.size[0]
            k = 310.4
            kesim = Image.alpha_composite(fon, oldingi).crop((216 - k / 2, 216 - k / 2, 216 + k / 2, 216 + k / 2)).resize((o2, o2), Image.LANCZOS)
            kesim.putalpha(asl.getchannel('A'))
            kesim.save(os.path.join(papka, f'ic_launcher_{nom}{qoshimcha}.png'), optimize=True)
    for qoshimcha in ('', '_round'):
        with open(os.path.join(RES, 'mipmap-anydpi-v26', f'ic_launcher_{nom}{qoshimcha}.xml'), 'w', encoding='utf-8', newline='\n') as fh:
            fh.write('<?xml version="1.0" encoding="utf-8"?>\n'
                     f'<!-- Fasliy belgi ({nom}) — apps/web/scripts/fasl_ikona.py bilan yasalgan -->\n'
                     '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
                     f'    <background android:drawable="@mipmap/ic_launcher_{nom}_background" />\n'
                     f'    <foreground android:drawable="@mipmap/ic_launcher_{nom}_foreground" />\n'
                     '    <monochrome android:drawable="@mipmap/ic_launcher_monochrome" />\n'
                     '</adaptive-icon>\n')
    return Image.alpha_composite(fon, oldingi)

if __name__ == '__main__':
    os.makedirs(OUT_PREVIEW, exist_ok=True)
    asosiy = Image.alpha_composite(bg0, fg0)
    natija = [('asosiy', asosiy)]
    for nom, fn in [('qish', qish), ('kuz', kuz), ('bahor', bahor)]:
        o, f, _ = fn()
        natija.append((nom, saqla(nom, o, f)))
    # Ko'rinish: launcher kabi doira (66dp xavfsiz zona emas — 72dp ko'rinadigan qism) va katta nusxa
    varaq = Image.new('RGBA', (4 * 260 + 20, 560), (40, 44, 52, 255))
    for i, (nom, im) in enumerate(natija):
        ko = im.crop((72, 72, 360, 360)).resize((240, 240), Image.LANCZOS)
        niqob = Image.new('L', (960, 960), 0); ImageDraw.Draw(niqob).ellipse([0, 0, 959, 959], fill=255)
        ko.putalpha(niqob.resize((240, 240), Image.LANCZOS))
        varaq.alpha_composite(ko, (20 + i * 260, 20))
        kichik = ko.resize((64, 64), Image.LANCZOS)
        varaq.alpha_composite(kichik, (20 + i * 260 + 88, 300))
        legacy = Image.open(os.path.join(RES, 'mipmap-xxxhdpi', 'ic_launcher.png' if nom == 'asosiy' else f'ic_launcher_{nom}.png')).convert('RGBA')
        varaq.alpha_composite(legacy.resize((150, 150), Image.LANCZOS), (20 + i * 260 + 45, 390))
    varaq.save(os.path.join(OUT_PREVIEW, 'fasl-ikonalar.png'))
    print('tayyor:', os.path.join(OUT_PREVIEW, 'fasl-ikonalar.png'))
