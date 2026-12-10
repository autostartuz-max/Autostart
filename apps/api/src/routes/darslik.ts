import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { prisma } from '../prisma';
import { requireUser } from '../auth';
import { TARIFLAR, tarifDarajasi } from '../tarif';
import { keshla } from '../kesh';
import { BELGI_TANLOV } from '../belgilar';
import { qidiruvSozi } from '../qidiruv';

/**
 * Darslik — nazariy darslar (2026-12-04, egasi: "darslik oynasiga darsliklarni qo'yadigan oyna kerak yo'q ekan").
 * Tuzilma: bob → darslar. Dars matni bloklardan iborat (sarlavha, matn, rasm, eslatma, ro'yxat, yo'l belgilari) —
 * admin saytda (/darslik/boshqaruv) yozadi, ilova "O'rganish → Darslik"da ko'rsatadi. Kirill va rus tiliga ilova
 * sahifani o'zi o'giradi (i18n.ts), shuning uchun matn bitta — lotinda.
 * Har dars kimga ochiqligi: 0 — hammaga, 1–3 — Standart/Silver/Premium tarifidan; tarifi yetmaganga dastlabki
 * bloklar namuna sifatida va qulf.
 */
export const darslikRouter = Router();
export const darslikAdminRouter = Router();

const ah =
  (fn: (req: Request, res: Response) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);
const uid = (req: Request) => (req as any).userId as number;

/* ────────────────────────── Bloklar ────────────────────────── */
export type Blok =
  | { tur: 'sarlavha'; matn: string }
  | { tur: 'matn'; matn: string }
  | { tur: 'rasm'; rasm: number; izoh: string }
  | { tur: 'eslatma'; turi: 'diqqat' | 'eslab'; matn: string }
  | { tur: 'royxat'; raqamli: boolean; bandlar: string[] }
  | { tur: 'belgilar'; raqamlar: string[] };

const BLOK_CHEGARA = 300;
/** Tarifi yetmaganga ko'rsatiladigan dastlabki bloklar soni */
const NAMUNA_BLOK = 2;
const RASM_CHEGARA = 150; // bir darsda
const matnOl = (x: unknown, n: number) => String(x ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').trim().slice(0, n);

/**
 * Admin yuborgan bloklarni tekshirib tozalash: noma'lum tur va bo'sh bloklar tashlanadi, matnlar cheklanadi.
 * ro'yxat bandlari va belgi raqamlari massiv yoki matn (har qatorda / vergul bilan) bo'lib kelishi mumkin.
 */
export function bloklarniTozala(x: unknown): Blok[] {
  if (!Array.isArray(x)) return [];
  const natija: Blok[] = [];
  for (const b of x.slice(0, BLOK_CHEGARA) as any[]) {
    const tur = b?.tur;
    if (tur === 'sarlavha') {
      const matn = matnOl(b.matn, 300).replace(/\s*\n\s*/g, ' ');
      if (matn) natija.push({ tur, matn });
    } else if (tur === 'matn') {
      const matn = matnOl(b.matn, 20000);
      if (matn) natija.push({ tur, matn });
    } else if (tur === 'eslatma') {
      const matn = matnOl(b.matn, 5000);
      if (matn) natija.push({ tur, turi: b.turi === 'eslab' ? 'eslab' : 'diqqat', matn });
    } else if (tur === 'rasm') {
      const rasm = Number(b.rasm);
      if (Number.isInteger(rasm) && rasm > 0) natija.push({ tur, rasm, izoh: matnOl(b.izoh, 500).replace(/\s*\n\s*/g, ' ') });
    } else if (tur === 'royxat') {
      const xom: unknown[] = Array.isArray(b.bandlar) ? b.bandlar : String(b.matn ?? '').split('\n');
      const bandlar = xom
        .map((s) => matnOl(s, 2000).replace(/^([-•*–]|\d{1,3}[.)])\s+/, ''))
        .filter(Boolean)
        .slice(0, 100);
      if (bandlar.length) natija.push({ tur, raqamli: !!b.raqamli, bandlar });
    } else if (tur === 'belgilar') {
      const xom: unknown[] = Array.isArray(b.raqamlar) ? b.raqamlar : String(b.matn ?? '').split(/[\s,;]+/);
      const raqamlar = [...new Set(xom.map((s) => String(s ?? '').trim().replace(/\.$/, '').slice(0, 20)))]
        .filter((s) => /^[0-9A-Za-zА-Яа-яЁё.]+$/.test(s))
        .slice(0, 24);
      if (raqamlar.length) natija.push({ tur, raqamlar });
    }
  }
  return natija;
}

/** Bloklardagi rasm raqamlari */
const rasmlari = (bloklar: Blok[]) => bloklar.flatMap((b) => (b.tur === 'rasm' ? [b.rasm] : []));

/** "Yo'l belgilari" bloklaridagi raqamlar → katalogdagi nomi va rasmi: { "2.1": { nom, rasm } } (topilmasa — yo'q) */
async function belgilarniOl(bloklar: Blok[]) {
  const raqamlar = [...new Set(bloklar.flatMap((b) => (b.tur === 'belgilar' ? b.raqamlar : [])))];
  if (!raqamlar.length) return {};
  const rows = await prisma.roadSign.findMany({
    where: { raqam: { in: raqamlar }, toifa: { gt: 0 } },
    select: BELGI_TANLOV,
    orderBy: [{ toifa: 'asc' }, { id: 'asc' }],
  });
  const m: Record<string, { id: number; nom: string; rasm: string | null }> = {};
  for (const r of rows) if (!m[r.raqam]) m[r.raqam] = { id: r.id, nom: r.name, rasm: r.imageUrl };
  return m;
}

const tarifNomi = (daraja: number) => TARIFLAR.find((t) => t.daraja === daraja)?.nom ?? null;
const darajaOl = (x: unknown) => Math.max(0, Math.min(3, Math.trunc(Number(x) || 0)));

/* ────────────────────────── Ilova: ro'yxat va dars ────────────────────────── */
/** E'lon qilingan darslar boblari bilan (bo'sh boblar ko'rinmaydi) — 1 daqiqa kesh, admin o'zgartirsa tozalanadi */
const tuzilma = keshla(60_000, async () => {
  const boblar = await prisma.darslikBob.findMany({
    orderBy: [{ tartib: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      nom: true,
      darslar: {
        where: { status: 'published' },
        orderBy: [{ tartib: 'asc' }, { id: 'asc' }],
        select: { id: true, nom: true, tavsif: true, daraja: true },
      },
    },
  });
  return boblar.filter((b) => b.darslar.length);
});

darslikRouter.get('/darslik', requireUser, ah(async (req, res) => {
  const [boblar, t] = await Promise.all([tuzilma(), tarifDarajasi(uid(req))]);
  res.json({
    boblar: boblar.map((b) => ({
      id: b.id,
      nom: b.nom,
      darslar: b.darslar.map((d) => ({ ...d, qulf: d.daraja > t.daraja, tarif: d.daraja > 0 ? tarifNomi(d.daraja) : null })),
    })),
  });
}));

/* ────────────────────────── Ilova: atama bo'yicha qidiruv ────────────────────────── */
/**
 * Darslik ichidan qidiruv (2026-12-10, @Hisobchi: "Terminlar bo'yicha poiskni ochish va zarur so'zlarni yozganda shu
 * mavzudagi jumlalarni oson topish"). Barcha e'lon qilingan darslar jumlalarga bo'linadi (1 daqiqa kesh); so'rovdagi
 * har bir so'z (2 harfdan) jumlada bo'lsa — topildi. Katta-kichik harf va apostrof turlari farq qilmaydi, kirillcha
 * yozilsa lotinchaga o'giriladi (qidiruvSozi). Tarifi yetmagan darsning faqat namuna bloklaridagi jumlasi ko'rinadi.
 */
type Jumla = { darsId: number; blok: number; matn: string; kalit: string };
const kalitla = (s: string) => s.toLowerCase().replace(/[‘’ʻʼ`´]/g, "'");
/** Xatboshi → jumlalar: gap oxiri (. ! ?) dan keyin bosh harf yoki raqam kelsa — yangi jumla */
const jumlalargaBol = (s: string) =>
  s.replace(/\*\*/g, '').split(/\n+/).flatMap((x) => x.split(/(?<=[.!?…])\s+(?=[A-ZА-ЯЁЎҚҒҲ0-9«"“(])/)).map((x) => x.trim()).filter(Boolean);
const jumlalar = keshla(60_000, async () => {
  const darslar = await prisma.darslikDars.findMany({ where: { status: 'published' }, select: { id: true, bloklar: true } });
  const natija: Jumla[] = [];
  for (const d of darslar) {
    bloklarniTozala(d.bloklar).forEach((b, blok) => {
      const matnlar = b.tur === 'royxat' ? b.bandlar : b.tur === 'rasm' ? [b.izoh] : b.tur === 'belgilar' ? [] : [b.matn];
      for (const m of matnlar) for (const matn of jumlalargaBol(m)) natija.push({ darsId: d.id, blok, matn, kalit: kalitla(matn) });
    });
  }
  return natija;
});
const QIDIRUV_CHEGARA = 60;
const DARSDA_KOPI = 4;
/** Uzun jumla — topilgan so'z atrofidan ~220 belgi */
function parcha(matn: string, kalit: string, soz: string) {
  if (matn.length <= 240) return matn;
  const i = Math.max(0, kalit.indexOf(soz));
  const bosh = Math.max(0, Math.min(i - 70, matn.length - 220));
  return (bosh > 0 ? '…' : '') + matn.slice(bosh, bosh + 220).trim() + (bosh + 220 < matn.length ? '…' : '');
}

darslikRouter.get('/darslik/qidir', requireUser, ah(async (req, res) => {
  const sozlar = [...new Set(qidiruvSozi(String(req.query.q || '')).split(' ').filter((s) => s.length >= 2))].slice(0, 6);
  if (!sozlar.length) return res.json({ sozlar, natijalar: [], jami: 0 });
  const [boblar, t, hammasi] = await Promise.all([tuzilma(), tarifDarajasi(uid(req)), jumlalar()]);
  // Darslar ilovadagi tartibda (boblar ketma-ket) — natija ham shu tartibda
  const darslar = new Map<number, { nom: string; bob: string; daraja: number; tartib: number }>();
  boblar.forEach((b) => b.darslar.forEach((d) => darslar.set(d.id, { nom: d.nom, bob: b.nom, daraja: d.daraja, tartib: darslar.size })));
  const topildi = (kalit: string) => sozlar.every((s) => kalit.includes(s));
  const natijalar: { darsId: number; darsNom: string; bobNom: string; blok: number; matn: string | null; qulf: boolean; tarif: string | null }[] = [];
  const darsdagi = new Map<number, number>();
  let jami = 0;
  // Dars nomida topilsa — darsning o'zi (blok -1, sahifa boshi)
  for (const [id, d] of darslar) {
    if (!topildi(kalitla(d.nom))) continue;
    jami++;
    darsdagi.set(id, 1);
    natijalar.push({ darsId: id, darsNom: d.nom, bobNom: d.bob, blok: -1, matn: null, qulf: d.daraja > t.daraja, tarif: d.daraja > 0 ? tarifNomi(d.daraja) : null });
  }
  const mos = hammasi.filter((j) => darslar.has(j.darsId) && topildi(j.kalit))
    .sort((a, b) => darslar.get(a.darsId)!.tartib - darslar.get(b.darsId)!.tartib || a.blok - b.blok);
  for (const j of mos) {
    jami++;
    const n = darsdagi.get(j.darsId) || 0;
    if (n >= DARSDA_KOPI || natijalar.length >= QIDIRUV_CHEGARA) continue;
    darsdagi.set(j.darsId, n + 1);
    const d = darslar.get(j.darsId)!;
    const qulf = d.daraja > t.daraja;
    // Yopiq darsdan faqat hammaga ko'rinadigan namuna bloklaridagi jumla
    const korinadi = !qulf || j.blok < NAMUNA_BLOK;
    natijalar.push({
      // -2 — yopiq darsdagi jumla (o'zi ko'rsatilmaydi, ilova "yana N ta joyda" deydi); -1 — dars nomida topilgan
      darsId: j.darsId, darsNom: d.nom, bobNom: d.bob, blok: korinadi ? j.blok : -2,
      matn: korinadi ? parcha(j.matn, j.kalit, sozlar[0]) : null, qulf, tarif: d.daraja > 0 ? tarifNomi(d.daraja) : null,
    });
  }
  // Natijalar darslar tartibida: nomda topilgan dars ham o'z o'rnida turadi
  natijalar.sort((a, b) => darslar.get(a.darsId)!.tartib - darslar.get(b.darsId)!.tartib || a.blok - b.blok);
  res.json({ sozlar, natijalar, jami });
}));

darslikRouter.get('/darslik/:id', requireUser, ah(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const d = await prisma.darslikDars.findUnique({
    where: { id },
    include: { bob: { select: { id: true, nom: true } }, mavzu: { select: { id: true, name: true } } },
  });
  if (!d || d.status !== 'published') return res.status(404).json({ error: 'Dars topilmadi' });
  const [t, boblar] = await Promise.all([tarifDarajasi(uid(req)), tuzilma()]);
  const qulf = d.daraja > t.daraja;
  const bloklar = bloklarniTozala(d.bloklar);
  const korinadi = qulf ? bloklar.slice(0, NAMUNA_BLOK) : bloklar;
  // Oldingi va keyingi dars — ilovadagi tartibda (boblar ketma-ket)
  const tekis = boblar.flatMap((b) => b.darslar.map((x) => ({ id: x.id, nom: x.nom })));
  const i = tekis.findIndex((x) => x.id === id);
  res.json({
    id: d.id,
    nom: d.nom,
    tavsif: d.tavsif,
    bob: d.bob,
    daraja: d.daraja,
    qulf,
    tarif: d.daraja > 0 ? tarifNomi(d.daraja) : null,
    bloklar: korinadi,
    blokSoni: bloklar.length,
    belgilar: await belgilarniOl(korinadi),
    mavzu: d.mavzu ? { id: d.mavzu.id, nom: d.mavzu.name } : null,
    oldingi: i > 0 ? tekis[i - 1] : null,
    keyingi: i >= 0 && i < tekis.length - 1 ? tekis[i + 1] : null,
  });
}));

/** Rasm: o'zgarmaydi (almashtirilsa yangi raqam oladi) — 1 yil keshlanadi. <img> sarlavha yubora olmaydi — ochiq */
darslikRouter.get('/darslik/rasm/:id', ah(async (req, res) => {
  const r = await prisma.darslikRasm.findUnique({ where: { id: Number(req.params.id) || 0 }, select: { data: true, mime: true } });
  if (!r) return res.status(404).json({ error: 'Rasm topilmadi' });
  res.setHeader('Content-Type', r.mime || 'image/webp');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(Buffer.from(r.data));
}));

/* ────────────────────────── Admin ────────────────────────── */
const bobJson = (b: { id: number; nom: string; tartib: number }) => ({ id: b.id, nom: b.nom, tartib: b.tartib });
const darsJson = (d: any) => ({
  id: d.id,
  bobId: d.bobId,
  nom: d.nom,
  tavsif: d.tavsif,
  status: d.status,
  tartib: d.tartib,
  daraja: d.daraja,
  mavzuId: d.mavzuId,
  v: d.updatedAt.getTime(),
});

/** Butun tuzilma (hamma holatdagi darslar, bloklarsiz) va savollar bankidagi mavzular */
darslikAdminRouter.get('/', ah(async (_req, res) => {
  const [boblar, mavzular] = await Promise.all([
    prisma.darslikBob.findMany({
      orderBy: [{ tartib: 'asc' }, { id: 'asc' }],
      include: { darslar: { orderBy: [{ tartib: 'asc' }, { id: 'asc' }] } },
    }),
    prisma.topic.findMany({ orderBy: [{ order: 'asc' }, { id: 'asc' }], select: { id: true, name: true } }),
  ]);
  res.json({
    boblar: boblar.map((b) => ({
      ...bobJson(b),
      darslar: b.darslar.map((d) => ({ ...darsJson(d), blokSoni: Array.isArray(d.bloklar) ? d.bloklar.length : 0 })),
    })),
    mavzular: mavzular.map((m) => ({ id: m.id, nom: m.name })),
  });
}));

/** Bitta dars to'liq (tahrir uchun) + belgilar ko'rinishi */
darslikAdminRouter.get('/dars/:id', ah(async (req, res) => {
  const d = await prisma.darslikDars.findUnique({ where: { id: Number(req.params.id) || 0 } });
  if (!d) return res.status(404).json({ error: 'Dars topilmadi' });
  const bloklar = bloklarniTozala(d.bloklar);
  res.json({ dars: { ...darsJson(d), bloklar }, belgilar: await belgilarniOl(bloklar) });
}));

/** Oldindan ko'rish: yozilayotgan "Yo'l belgilari" bloki uchun ?r=2.1,2.4 */
darslikAdminRouter.get('/belgilar', ah(async (req, res) => {
  const raqamlar = String(req.query.r || '').split(',');
  res.json({ belgilar: await belgilarniOl(bloklarniTozala([{ tur: 'belgilar', raqamlar }])) });
}));

darslikAdminRouter.post('/bob', ah(async (req, res) => {
  const nom = matnOl(req.body?.nom, 200).replace(/\s*\n\s*/g, ' ');
  if (!nom) return res.status(400).json({ error: 'Bob nomini yozing' });
  const oxirgi = await prisma.darslikBob.aggregate({ _max: { tartib: true } });
  const b = await prisma.darslikBob.create({ data: { nom, tartib: (oxirgi._max.tartib ?? -1) + 1 } });
  tuzilma.tozala();
  jumlalar.tozala();
  res.json({ bob: bobJson(b) });
}));

darslikAdminRouter.patch('/bob/:id', ah(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const nom = matnOl(req.body?.nom, 200).replace(/\s*\n\s*/g, ' ');
  if (!nom) return res.status(400).json({ error: 'Bob nomi bo‘sh bo‘lmasin' });
  const bor = await prisma.darslikBob.findUnique({ where: { id }, select: { id: true } });
  if (!bor) return res.status(404).json({ error: 'Bob topilmadi' });
  const b = await prisma.darslikBob.update({ where: { id }, data: { nom } });
  tuzilma.tozala();
  jumlalar.tozala();
  res.json({ bob: bobJson(b) });
}));

/** Bo'sh bobgina o'chadi — darslar tasodifan yo'qolmasin (avval ularni o'chirish yoki boshqa bobga o'tkazish kerak) */
darslikAdminRouter.delete('/bob/:id', ah(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const soni = await prisma.darslikDars.count({ where: { bobId: id } });
  if (soni) return res.status(400).json({ error: `Bobda ${soni} ta dars bor — avval ularni o‘chiring yoki boshqa bobga o‘tkazing` });
  await prisma.darslikBob.deleteMany({ where: { id } });
  tuzilma.tozala();
  jumlalar.tozala();
  res.json({ ok: true });
}));

/**
 * Tartib: { boblar: [{ id, darslar: [darsId, …] }, …] } — boblar va har bob ichidagi darslar shu ketma-ketlikda.
 * Dars boshqa bob ro'yxatida kelsa — o'sha bobga o'tadi. Ro'yxatda yo'q bob/dars o'zgarmaydi.
 */
darslikAdminRouter.put('/tartib', ah(async (req, res) => {
  const kirish = Array.isArray(req.body?.boblar) ? req.body.boblar : null;
  if (!kirish) return res.status(400).json({ error: 'Tartib noto‘g‘ri' });
  const boblar: { id: number; darslar: number[] }[] = kirish.slice(0, 500).map((b: any) => ({
    id: Number(b?.id) || 0,
    darslar: (Array.isArray(b?.darslar) ? b.darslar : []).map((x: any) => Number(x) || 0).filter((x: number) => x > 0).slice(0, 2000),
  }));
  const bobIdlar = boblar.map((b) => b.id);
  const darsIdlar = boblar.flatMap((b) => b.darslar);
  if (new Set(bobIdlar).size !== bobIdlar.length || new Set(darsIdlar).size !== darsIdlar.length) {
    return res.status(400).json({ error: 'Tartibda takror bor' });
  }
  const [bobSoni, darsSoni] = await Promise.all([
    prisma.darslikBob.count({ where: { id: { in: bobIdlar } } }),
    prisma.darslikDars.count({ where: { id: { in: darsIdlar } } }),
  ]);
  if (bobSoni !== bobIdlar.length || darsSoni !== darsIdlar.length) {
    return res.status(409).json({ error: 'Ro‘yxat eskirgan (boshqa admin o‘zgartirgan bo‘lishi mumkin) — sahifani yangilang' });
  }
  // To'g'ridan-to'g'ri SQL: Prisma update "updatedAt"ni yangilab yuborardi — tahrirda ochiq dars versiyasi (v)
  // eskirib, faqat tartib o'zgargani uchun "boshqa admin o'zgartirgan" (409) chiqardi
  await prisma.$transaction([
    ...boblar.map((b, i) => prisma.$executeRaw`UPDATE "DarslikBob" SET "tartib" = ${i} WHERE "id" = ${b.id}`),
    ...boblar.flatMap((b) =>
      b.darslar.map((d, j) => prisma.$executeRaw`UPDATE "DarslikDars" SET "bobId" = ${b.id}, "tartib" = ${j} WHERE "id" = ${d}`),
    ),
  ]);
  tuzilma.tozala();
  jumlalar.tozala();
  res.json({ ok: true });
}));

darslikAdminRouter.post('/dars', ah(async (req, res) => {
  const bobId = Number(req.body?.bobId) || 0;
  const nom = matnOl(req.body?.nom, 200).replace(/\s*\n\s*/g, ' ') || 'Yangi dars';
  const bob = await prisma.darslikBob.findUnique({ where: { id: bobId }, select: { id: true } });
  if (!bob) return res.status(404).json({ error: 'Bob topilmadi' });
  const oxirgi = await prisma.darslikDars.aggregate({ where: { bobId }, _max: { tartib: true } });
  const d = await prisma.darslikDars.create({ data: { bobId, nom, tartib: (oxirgi._max.tartib ?? -1) + 1 } });
  tuzilma.tozala();
  jumlalar.tozala();
  res.json({ dars: { ...darsJson(d), bloklar: [] } });
}));

/**
 * Darsni saqlash. v — tahrir boshlangandagi versiya: orada boshqa admin saqlagan bo'lsa 409 (birining ishi
 * ikkinchisini jimgina o'chirib yubormasin). Bloklardan olib tashlangan rasmlar (1 soatdan eski) o'chiriladi.
 */
darslikAdminRouter.patch('/dars/:id', ah(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const b = req.body || {};
  const eski = await prisma.darslikDars.findUnique({ where: { id } });
  if (!eski) return res.status(404).json({ error: 'Dars topilmadi' });
  if (b.v !== undefined && Number(b.v) !== eski.updatedAt.getTime()) {
    return res.status(409).json({ error: 'Bu darsni orada boshqa admin o‘zgartirgan. Sahifani yangilang (o‘zgarishlaringizni nusxalab oling).' });
  }
  const data: any = {};
  if (b.nom !== undefined) {
    data.nom = matnOl(b.nom, 200).replace(/\s*\n\s*/g, ' ');
    if (!data.nom) return res.status(400).json({ error: 'Dars nomi bo‘sh bo‘lmasin' });
  }
  if (b.tavsif !== undefined) data.tavsif = matnOl(b.tavsif, 500).replace(/\s*\n\s*/g, ' ');
  if (b.status !== undefined) data.status = b.status === 'published' ? 'published' : 'draft';
  if (b.daraja !== undefined) data.daraja = darajaOl(b.daraja);
  if (b.mavzuId !== undefined) {
    const m = b.mavzuId === null || b.mavzuId === '' ? null : Number(b.mavzuId) || 0;
    if (m !== null && !(await prisma.topic.findUnique({ where: { id: m }, select: { id: true } }))) {
      return res.status(400).json({ error: 'Mavzu topilmadi' });
    }
    data.mavzuId = m;
  }
  if (b.bobId !== undefined && Number(b.bobId) !== eski.bobId) {
    const bobId = Number(b.bobId) || 0;
    if (!(await prisma.darslikBob.findUnique({ where: { id: bobId }, select: { id: true } }))) return res.status(400).json({ error: 'Bob topilmadi' });
    const oxirgi = await prisma.darslikDars.aggregate({ where: { bobId }, _max: { tartib: true } });
    data.bobId = bobId;
    data.tartib = (oxirgi._max.tartib ?? -1) + 1; // yangi bobning oxiriga
  }
  let bloklar: Blok[] | null = null;
  if (b.bloklar !== undefined) {
    bloklar = bloklarniTozala(b.bloklar);
    // Faqat shu darsga yuklangan rasmlar (boshqa darsniki o'sha dars o'chsa yo'qolardi)
    const idlar = rasmlari(bloklar);
    const bor = new Set(
      idlar.length
        ? (await prisma.darslikRasm.findMany({ where: { id: { in: idlar }, darsId: id }, select: { id: true } })).map((r) => r.id)
        : [],
    );
    bloklar = bloklar.filter((x) => x.tur !== 'rasm' || bor.has(x.rasm));
    data.bloklar = bloklar as any;
  }
  const d = await prisma.darslikDars.update({ where: { id }, data });
  if (bloklar) {
    await prisma.darslikRasm.deleteMany({
      where: { darsId: id, id: { notIn: rasmlari(bloklar) }, createdAt: { lt: new Date(Date.now() - 3600_000) } },
    });
  }
  tuzilma.tozala();
  jumlalar.tozala();
  const toliq = bloklarniTozala(d.bloklar);
  res.json({ dars: { ...darsJson(d), bloklar: toliq }, belgilar: await belgilarniOl(toliq) });
}));

darslikAdminRouter.delete('/dars/:id', ah(async (req, res) => {
  await prisma.darslikDars.deleteMany({ where: { id: Number(req.params.id) || 0 } }); // rasmlari ham (Cascade)
  tuzilma.tozala();
  jumlalar.tozala();
  res.json({ ok: true });
}));

/* Rasm yuklash: istalgan rasm → WebP, eni 1280 px gacha (telefon ekraniga yetarli), EXIF bo'yicha buriladi */
let sharpYuk: Promise<any | null> | null = null;
const sharpOl = () => (sharpYuk ??= Promise.resolve().then(() => require('sharp')).catch(() => null));
const rasmYukla = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => (/^image\//.test(file.mimetype) ? cb(null, true) : cb(new Error('Faqat rasm yuklash mumkin (JPG, PNG, WEBP…)'))),
});

darslikAdminRouter.post('/dars/:id/rasm', (req, res, next) =>
  rasmYukla.single('rasm')(req, res, (err: any) => {
    if (!err) return next();
    res.status(400).json({ error: err?.code === 'LIMIT_FILE_SIZE' ? 'Rasm juda katta — eng ko‘pi 15 MB' : err?.message || 'Rasmni yuklab bo‘lmadi' });
  }),
ah(async (req, res) => {
  const darsId = Number(req.params.id) || 0;
  if (!req.file) return res.status(400).json({ error: 'Rasm tanlanmagan' });
  const dars = await prisma.darslikDars.findUnique({ where: { id: darsId }, select: { id: true } });
  if (!dars) return res.status(404).json({ error: 'Dars topilmadi' });
  if ((await prisma.darslikRasm.count({ where: { darsId } })) >= RASM_CHEGARA) {
    return res.status(400).json({ error: `Bir darsda ko‘pi bilan ${RASM_CHEGARA} ta rasm` });
  }
  const sharp = await sharpOl();
  if (!sharp) return res.status(500).json({ error: 'Serverda rasmni qayta ishlab bo‘lmadi' });
  let chiqish: { data: Buffer; info: { width: number; height: number } };
  try {
    chiqish = await sharp(req.file.buffer, { animated: false })
      .rotate()
      .resize({ width: 1280, height: 4000, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    return res.status(400).json({ error: 'Rasm o‘qilmadi — boshqa rasm tanlang (JPG, PNG yoki WEBP)' });
  }
  const r = await prisma.darslikRasm.create({
    data: { darsId, data: new Uint8Array(chiqish.data), mime: 'image/webp', eni: chiqish.info.width, boyi: chiqish.info.height },
    select: { id: true, eni: true, boyi: true },
  });
  res.json({ rasm: r.id, eni: r.eni, boyi: r.boyi, hajm: chiqish.data.length });
}));
