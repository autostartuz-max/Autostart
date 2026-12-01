// Lotinchadan kirillchaga transliteratsiya (o'zbek). Bir xil til — faqat yozuv o'zgaradi.
const CYR_MAP: Record<string, string> = {
  A: 'А', a: 'а', B: 'Б', b: 'б', V: 'В', v: 'в', G: 'Г', g: 'г', D: 'Д', d: 'д',
  E: 'Е', e: 'е', J: 'Ж', j: 'ж', Z: 'З', z: 'з', I: 'И', i: 'и', Y: 'Й', y: 'й',
  K: 'К', k: 'к', L: 'Л', l: 'л', M: 'М', m: 'м', N: 'Н', n: 'н', O: 'О', o: 'о',
  P: 'П', p: 'п', R: 'Р', r: 'р', S: 'С', s: 'с', T: 'Т', t: 'т', U: 'У', u: 'у',
  F: 'Ф', f: 'ф', X: 'Х', x: 'х', H: 'Ҳ', h: 'ҳ', Q: 'Қ', q: 'қ', C: 'К', c: 'к',
  // Tutuq belgisi: ta’lim → таълим, a’zo → аъзо (’ ham — matnlarda ko'pincha shu yozilgan)
  W: 'В', w: 'в', "'": 'ъ', 'ʼ': 'ъ', 'ʻ': 'ъ', '’': 'ъ',
};

// Rasmga ishora qiluvchi KALIT HARFLAR tilga qarab o'zgarmasligi kerak:
// "Faqat A", "Faqat C", "Faqat A va Г", "Faqat « А »", "Faqat M1 toifali" ...
// Aks holda C -> К, B -> Б bo'lib ketadi va javob rasmdagi belgiga mos kelmaydi.
// Yakka turgan bosh harf (ikki tomonida harf/apostrof yo'q) shunday belgi hisoblanadi.
const LETTER = "A-Za-zА-Яа-яЁёЎўҚқҒғҲҳ'ʻʼ`‘’";
const KEY_LETTER_RE = new RegExp(`(^|[^${LETTER}])([A-ZА-ЯЁЎҚҒҲ])(?=$|[^${LETTER}])`, 'g');
const MARK = '\u0001'; // matnda uchramaydigan ajratgich
const RESTORE_RE = new RegExp(`${MARK}(\\d+)${MARK}`, 'g');

// Brend nomi kirillchada ham lotinchada qoladi (2026-11-30, @Hisobchi: "Tarjima qilganda Autostart nomi
// krillga o'girilib qolmasin"): Autostart, AUTOSTART, AutoStart, autostart.uz. Qo'shimchasi bilan birga
// ("Autostartga") — butun so'z lotinchada, aks holda "Autostartга" kabi aralash yozuv chiqadi.
const BREND_RE = /\bauto[ -]?start(?:\.uz)?[A-Za-z'ʻʼ‘’`]*/gi;

// Lotinchada qoladigan boshqa nomlar va manzillar (2026-12-01, @Hisobchi: "Xujjatlar qismida korxona nomlari
// lotinda qolsa yaxshiroq. Gmail ni ham tarjima qilib qo'yibdi"). Tartib muhim: avval to'liq manzillar
// (e-pochta ichidagi "autostart.uz" brend qoidasiga ilinib, "@гмаил.ком" bo'lib qolmasin).
const LOTINDA_QOLADI: RegExp[] = [
  /\bhttps?:\/\/[^\s<>"«»]+/gi, // havola
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g, // e-pochta: autostart.uz@gmail.com
  /\b(?:www\.)?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.(?:uz|com|ru|org|net|me|io|app)\b(?:\/[^\s<>"«»]*)?/gi, // sayt: t.me/…
  BREND_RE,
  // Tashkilot va xizmat nomlari (qo'shimchasi bilan: "Telegramda")
  /\b(?:IZDOSH ACADEMY|Izdosh Academy|Telegram|Google Play|Google|Firebase|Click|Payme|App Store|Play Market)[A-Za-z'ʻʼ‘’`]*/g,
];

// So'z boshidagi va unlidan keyingi "e" kirillchada "э" (2026-12-01, @Hisobchi: "Krillga tarjimada E — Э"):
// eslatma → эслатма, ekran → экран, e'lon → эълон, aeroport → аэропорт. "ye" esa avvalgidek "е" (Yevropa → Европа).
const SOZ_BOSHI_E_RE = new RegExp(`(^|[^${LETTER}])([Ee])`, 'g');
const UNLIDAN_KEYIN_E_RE = /([AEIOUaeiouЎўЭэ])([Ee])/g;
const eE = (e: string) => (e === 'E' ? 'Э' : 'э');

export function latToCyr(s: string): string {
  if (!s) return s;
  // 1) Lotinda qoladigan nomlar va kalit harflarni vaqtincha chetga olamiz — transliteratsiya ularga tegmasin
  const keep: string[] = [];
  const chetga = (m: string) => {
    keep.push(m);
    return MARK + (keep.length - 1) + MARK;
  };
  let r = s;
  for (const re of LOTINDA_QOLADI) r = r.replace(re, chetga);
  r = r.replace(KEY_LETTER_RE, (_m, pre: string, ch: string) => pre + chetga(ch));
  const dg: [RegExp, string][] = [
    [/O[`'ʻʼ‘’]/g, 'Ў'], [/o[`'ʻʼ‘’]/g, 'ў'], [/G[`'ʻʼ‘’]/g, 'Ғ'], [/g[`'ʻʼ‘’]/g, 'ғ'],
    [/SH/g, 'Ш'], [/Sh/g, 'Ш'], [/sh/g, 'ш'], [/CH/g, 'Ч'], [/Ch/g, 'Ч'], [/ch/g, 'ч'],
    [/YO/g, 'Ё'], [/Yo/g, 'Ё'], [/yo/g, 'ё'], [/YU/g, 'Ю'], [/Yu/g, 'Ю'], [/yu/g, 'ю'],
    [/YA/g, 'Я'], [/Ya/g, 'Я'], [/ya/g, 'я'], [/YE/g, 'Е'], [/Ye/g, 'Е'], [/ye/g, 'е'],
    [/TS/g, 'Ц'], [/Ts/g, 'Ц'], [/ts/g, 'ц'],
  ];
  for (const [re, v] of dg) r = r.replace(re, v);
  r = r.replace(SOZ_BOSHI_E_RE, (_m, pre: string, e: string) => pre + eE(e));
  r = r.replace(UNLIDAN_KEYIN_E_RE, (_m, v: string, e: string) => v + eE(e));
  let out = '';
  for (const ch of r) out += CYR_MAP[ch] ?? ch;
  // 2) Chetga olinganlarni o'z holicha joyiga qaytaramiz
  return out.replace(RESTORE_RE, (_m, i: string) => keep[Number(i)]);
}
