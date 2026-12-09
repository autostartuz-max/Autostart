# Oddiy DOM (stdlib html.parser): lex.uz hujjatini elementlar ro'yxatiga aylantirish uchun
from html.parser import HTMLParser
BOSH = {'br', 'img', 'hr', 'meta', 'link', 'input', 'col', 'wbr', 'source', 'area', 'base'}
class Tugun:
    def __init__(s, teg, att, ota):
        s.teg, s.att, s.ota, s.bola = teg, dict(att), ota, []
    def matn(s):
        q = []
        for b in s.bola:
            if isinstance(b, str): q.append(b)
            elif b.teg == 'br': q.append('\n')
            elif b.teg in ('script', 'style'): pass
            else: q.append(b.matn())
        return ''.join(q)
    def sinf(s): return s.att.get('class', '') or ''
    def hammasi(s):
        for b in s.bola:
            if not isinstance(b, str):
                yield b
                yield from b.hammasi()
class Qurgich(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True)
        s.ildiz = Tugun('#', [], None); s.joy = s.ildiz
    def handle_starttag(s, teg, att):
        t = Tugun(teg, att, s.joy); s.joy.bola.append(t)
        if teg not in BOSH: s.joy = t
    def handle_startendtag(s, teg, att):
        s.joy.bola.append(Tugun(teg, att, s.joy))
    def handle_endtag(s, teg):
        if teg in BOSH: return
        j = s.joy
        while j is not None and j.teg != teg: j = j.ota
        if j is not None and j.ota is not None: s.joy = j.ota
    def handle_data(s, d): s.joy.bola.append(d)
def qur(html):
    q = Qurgich(); q.feed(html); q.close(); return q.ildiz
