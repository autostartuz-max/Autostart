import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { prisma } from '../prisma';
import { requireUser } from '../auth';
import { bepulPremiumRaqamlar, tarifDarajasi } from '../tarif';
import { daraja } from '../ball';
import { nashrSavollari } from './user';
import { telegramgaYubor, esc } from '../notify';
import { pushSozlangan, pushYubor } from '../push';
import { erpGuruh, erpGuruhNomi, erpQisqaIsm, type ErpGuruh } from '../erp';

/**
 * Avtomaktab (2026-12-04, egasi: "Foydalanuvchi oynasi shunaqa bo'lishi kerak" — maket: Profil → AVTOMAKTAB →
 * "Guruhim" va "Ustoz bo'lish"; ustozning guruh sahifasi va o'quvchi sahifasi).
 * Egasining qarorlari: ustoz — ariza, admin tasdiqlaydi (raqami ustozlar/BepulPremium ro'yxatiga qo'shiladi);
 * o'quvchi — ustoz bergan taklif kodi yoki havola bilan o'zi qo'shiladi; o'quvchi "Guruhim"da faqat o'z
 * natijasi va o'rnini ko'radi, boshqalarning foizi faqat ustozga.
 *
 * Tayyorlik — oxirgi javobi to'g'ri savollar ulushi. Savol holati (har savolning OXIRGI javobi bo'yicha):
 *   o'zlashtirilgan — to'g'ri va hech qachon xato qilinmagan; takrorlashda — to'g'ri, lekin avval xato bo'lgan;
 *   o'rganilmoqda — oxirgisi xato ("ochiq xato"); ko'rilmagan — javob yo'q.
 */
export const avtomaktabRouter = Router();
export const avtomaktabAdminRouter = Router();

const ah =
  (fn: (req: Request, res: Response) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);

const uid = (req: Request) => (req as any).userId as number;

/** Tayyor: 95% dan, yaqin: 70% dan (maket: "0 tayyor · 95%+", "1 yaqin · 70%+") */
export const TAYYOR_FOIZ = 95;
export const YAQIN_FOIZ = 70;
const GURUH_CHEGARA = 30; // bir ustozda guruhlar
const AZO_CHEGARA = 300; // bir guruhda o'quvchilar
// Taklif kodi: chalkash belgilarsiz (0/O, 1/I/L)
const KOD_BELGILAR = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function yangiKod() {
  const b = crypto.randomBytes(6);
  return Array.from(b, (x) => KOD_BELGILAR[x % KOD_BELGILAR.length]).join('');
}

/** Ustoz: raqami ustozlar ro'yxatida (admin qo'shgan yoki ariza tasdiqlangan) yoki xodim (sinov uchun) */
async function ustozmi(userId: number) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, phone: true } });
  if (!u) return false;
  if (u.role === 'owner' || u.role === 'admin') return true;
  return !!u.phone && (await bepulPremiumRaqamlar()).has(u.phone);
}

/** Nashr qilingan savollar soni va har shablondagi savollar soni (biletlar) */
async function bankOlchami() {
  const s = await nashrSavollari();
  const shablon = new Map<number, number>();
  for (const q of s) if (q.shablon != null) shablon.set(q.shablon, (shablon.get(q.shablon) || 0) + 1);
  return { jami: s.length, shablon };
}

interface Holat {
  ozl: number; // o'zlashtirilgan
  takror: number; // takrorlashda
  organ: number; // o'rganilmoqda (ochiq xato)
  yechgan: number; // javob berilgan savollar
  togriBolgan: number; // kamida bir marta to'g'ri javob berilgan (Pilot sharti)
  oxirgi: Date | null; // oxirgi javob vaqti
}
const BOSH_HOLAT: Holat = { ozl: 0, takror: 0, organ: 0, yechgan: 0, togriBolgan: 0, oxirgi: null };

// Guruh sahifasi tez-tez ochiladi, faol o'quvchida o'n minglab javob bor — 1 daqiqa kesh (server 2 GB RAM)
const holatKesh = new Map<number, { t: number; h: Holat }>();
const KESH_MS = 60_000;

/** Bir nechta o'quvchining savol holati — bitta SQL agregatsiya (UserAnswer xotiraga yuklanmaydi) */
async function holatlar(idlar: number[]): Promise<Map<number, Holat>> {
  const natija = new Map<number, Holat>();
  const kerak: number[] = [];
  const hozir = Date.now();
  for (const id of idlar) {
    const k = holatKesh.get(id);
    if (k && hozir - k.t < KESH_MS) natija.set(id, k.h);
    else kerak.push(id);
  }
  if (kerak.length) {
    const qatorlar = await prisma.$queryRaw<{ u: number; ozl: number; takror: number; organ: number; yechgan: number; togri: number; oxirgi: Date | null }[]>`
      WITH s AS (
        SELECT ua."userId" AS u, ua."questionId" AS q,
          (array_agg(ua."isCorrect" ORDER BY ua."answeredAt" DESC, ua.id DESC))[1] AS oxirgi,
          bool_or(NOT ua."isCorrect") AS xato_bolgan,
          bool_or(ua."isCorrect") AS togri_bolgan,
          max(ua."answeredAt") AS vaqt
        FROM "UserAnswer" ua
        JOIN "Question" qq ON qq.id = ua."questionId" AND qq.status = 'published'
        WHERE ua."userId" = ANY(${kerak})
        GROUP BY ua."userId", ua."questionId"
      )
      SELECT u,
        count(*) FILTER (WHERE oxirgi AND NOT xato_bolgan)::int AS ozl,
        count(*) FILTER (WHERE oxirgi AND xato_bolgan)::int AS takror,
        count(*) FILTER (WHERE NOT oxirgi)::int AS organ,
        count(*)::int AS yechgan,
        count(*) FILTER (WHERE togri_bolgan)::int AS togri,
        max(vaqt) AS oxirgi
      FROM s GROUP BY u`;
    const topildi = new Map(qatorlar.map((r) => [r.u, r]));
    for (const id of kerak) {
      const r = topildi.get(id);
      const h: Holat = r
        ? { ozl: r.ozl, takror: r.takror, organ: r.organ, yechgan: r.yechgan, togriBolgan: r.togri, oxirgi: r.oxirgi }
        : BOSH_HOLAT;
      holatKesh.set(id, { t: hozir, h });
      natija.set(id, h);
    }
    // Kesh o'sib ketmasin
    if (holatKesh.size > 5000) for (const [k, v] of holatKesh) if (hozir - v.t > KESH_MS) holatKesh.delete(k);
  }
  return natija;
}

const tayyorlikFoiz = (h: Holat, jami: number) => (jami ? Math.round(((h.ozl + h.takror) / jami) * 100) : 0);

/** Guruh o'quvchilari tayyorlik bo'yicha (ko'pi yuqorida) — ustoz sahifasi va o'quvchining o'rni uchun */
async function guruhReytingi(guruhId: number) {
  const azolar = await prisma.guruhAzo.findMany({
    where: { guruhId },
    select: { userId: true, createdAt: true, user: { select: { firstName: true, avatarUrl: true } } },
  });
  const [{ jami }, h] = await Promise.all([bankOlchami(), holatlar(azolar.map((a) => a.userId))]);
  return azolar
    .map((a) => {
      const x = h.get(a.userId) || BOSH_HOLAT;
      return {
        id: a.userId,
        ism: a.user.firstName,
        av: a.user.avatarUrl,
        tayyorlik: tayyorlikFoiz(x, jami),
        yechgan: x.yechgan,
        oxirgi: x.oxirgi,
      };
    })
    .sort((a, b) => b.tayyorlik - a.tayyorlik || b.yechgan - a.yechgan || a.ism.localeCompare(b.ism));
}

/**
 * ERP guruhi (Autostart avtomaktabi, 2026-12-04): guruhdoshlar telefon raqami bo'yicha ilovadagi hisobga bog'lanadi.
 * Ilovada hisobi borlar tayyorlik bo'yicha; hisobi yo'qlar alohida ("ilovaga hali kirmagan"). Ism — ERP'dagi
 * (avtomaktab ro'yxatidagi) qisqa ism; telefonlar javobga chiqmaydi.
 */
async function erpReytingi(erp: ErpGuruh) {
  const telefonlar = [...new Set(erp.azolar.map((a) => a.telefon).filter((t): t is string => !!t))];
  const users = telefonlar.length
    ? await prisma.user.findMany({
        where: { phone: { in: telefonlar.map((t) => '+998' + t) } },
        select: { id: true, phone: true, avatarUrl: true },
      })
    : [];
  const telUser = new Map(users.map((u) => [u.phone!.slice(-9), u]));
  const [{ jami }, h] = await Promise.all([bankOlchami(), holatlar(users.map((u) => u.id))]);
  const korilgan = new Set<number>();
  const ilovada: { id: number; ism: string; av: string | null; tayyorlik: number; yechgan: number; oxirgi: Date | null }[] = [];
  const ilovadaYoq: { ism: string }[] = [];
  for (const a of erp.azolar) {
    const u = a.telefon ? telUser.get(a.telefon) : undefined;
    if (!u) {
      ilovadaYoq.push({ ism: erpQisqaIsm(a.ism) });
      continue;
    }
    if (korilgan.has(u.id)) continue; // bir raqam bilan ikki o'quvchi (ota-ona raqami) — hisob bitta
    korilgan.add(u.id);
    const x = h.get(u.id) || BOSH_HOLAT;
    ilovada.push({ id: u.id, ism: erpQisqaIsm(a.ism), av: u.avatarUrl, tayyorlik: tayyorlikFoiz(x, jami), yechgan: x.yechgan, oxirgi: x.oxirgi });
  }
  ilovada.sort((a, b) => b.tayyorlik - a.tayyorlik || b.yechgan - a.yechgan || a.ism.localeCompare(b.ism));
  return { ilovada, ilovadaYoq };
}

/** Joriy foydalanuvchining ERP guruhi (telefoni bo'yicha); ERP o'chiq yoki topilmasa — null */
async function menErp(userId: number) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { phone: true } });
  return u?.phone ? erpGuruh(u.phone) : null;
}

/** O'quvchi sahifasi (maket 1-rasm): tayyorlik, daraja, tarif, savollar holati, imtihon, biletlar, ochiq xato */
async function oquvchiBatafsil(userId: number) {
  const [u, bank, hm, tarifH, imtihonlar, shablonlar] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { id: true, firstName: true, avatarUrl: true, ball: true, examDate: true } }),
    bankOlchami(),
    holatlar([userId]),
    tarifDarajasi(userId),
    prisma.imtihonNatija.groupBy({ by: ['otdi'], where: { userId }, _count: { _all: true } }),
    // Biletlar (shablonlar): hamma savoliga javob berilgan va xato 3 tadan kam — shablon coini qoidasi (ball.ts)
    prisma.$queryRaw<{ sh: number; javob: number; xato: number }[]>`
      SELECT qq.shablon AS sh, count(*)::int AS javob, count(*) FILTER (WHERE NOT s.oxirgi)::int AS xato
      FROM (
        SELECT ua."questionId" AS q, (array_agg(ua."isCorrect" ORDER BY ua."answeredAt" DESC, ua.id DESC))[1] AS oxirgi
        FROM "UserAnswer" ua WHERE ua."userId" = ${userId} GROUP BY ua."questionId"
      ) s
      JOIN "Question" qq ON qq.id = s.q AND qq.status = 'published' AND qq.shablon IS NOT NULL
      GROUP BY qq.shablon`,
  ]);
  if (!u) return null;
  const h = hm.get(userId) || BOSH_HOLAT;
  const d = daraja(u.ball, h.togriBolgan >= bank.jami);
  const biletYechilgan = shablonlar.filter((s) => s.javob >= (bank.shablon.get(s.sh) || Infinity) && s.xato < 3).length;
  const otdi = imtihonlar.find((x) => x.otdi)?._count._all || 0;
  const imtihonJami = imtihonlar.reduce((s, x) => s + x._count._all, 0);
  return {
    id: u.id,
    ism: u.firstName,
    av: u.avatarUrl,
    imtihonSana: u.examDate,
    tayyorlik: tayyorlikFoiz(h, bank.jami),
    daraja: d.nom,
    // Xodim (owner/admin) obunasiz ham hammasi ochiq — "Bepul tarif" deb chiqmasin
    tarif: tarifH.joriy ? tarifH.joriy.nom : tarifH.daraja >= 3 ? 'Xodim' : null,
    oxirgi: h.oxirgi,
    savollar: {
      jami: bank.jami,
      ozl: h.ozl,
      takror: h.takror,
      organ: h.organ,
      korilmagan: Math.max(0, bank.jami - h.yechgan),
    },
    yechgan: h.yechgan,
    imtihon: { otdi, jami: imtihonJami },
    bilet: { yechilgan: biletYechilgan, jami: bank.shablon.size },
    ochiqXato: h.organ,
  };
}

/* ────────────────────────────── Profil: Avtomaktab bo'limi ────────────────────────────── */
avtomaktabRouter.get(
  '/avtomaktab',
  requireUser,
  ah(async (req, res) => {
    const men = uid(req);
    const [ustoz, ariza, azo, u, guruhlarSoni] = await Promise.all([
      ustozmi(men),
      prisma.ustozAriza.findUnique({ where: { userId: men }, select: { holat: true, maktab: true, ism: true } }),
      prisma.guruhAzo.findUnique({ where: { userId: men }, select: { guruh: { select: { id: true, nom: true } } } }),
      prisma.user.findUnique({ where: { id: men }, select: { phone: true } }),
      prisma.guruh.count({ where: { ustozId: men } }),
    ]);
    // Autostart o'quvchisi — guruhi ERP'dan (ilovadagi kod bilan qo'shilgan guruhdan ustun)
    const erp = u?.phone ? await erpGuruh(u.phone) : null;
    const guruhim = erp ? { id: 0, nom: erpGuruhNomi(erp.guruh) } : azo?.guruh ?? null;
    res.json({ ustoz, ariza, telefon: !!u?.phone, guruhim, guruhlarSoni });
  })
);

/** "Ustoz bo'lish" arizasi. Admin tasdiqlasa raqam ustozlar ro'yxatiga qo'shiladi (shuning uchun telefon shart) */
avtomaktabRouter.post(
  '/avtomaktab/ariza',
  requireUser,
  ah(async (req, res) => {
    const men = uid(req);
    const ism = String(req.body?.ism || '').trim().slice(0, 80);
    const maktab = String(req.body?.maktab || '').trim().slice(0, 120);
    if (ism.length < 2) return res.status(400).json({ error: 'Ism-familiyangizni yozing' });
    if (maktab.length < 2) return res.status(400).json({ error: 'Qaysi avtomaktabda dars berishingizni yozing' });
    const u = await prisma.user.findUnique({ where: { id: men }, select: { phone: true } });
    if (!u?.phone) return res.status(400).json({ error: 'Ariza uchun hisobingizda telefon raqami bo‘lishi kerak' });
    if (await ustozmi(men)) return res.status(400).json({ error: 'Siz allaqachon ustozsiz — guruh ochishingiz mumkin' });
    const ariza = await prisma.ustozAriza.upsert({
      where: { userId: men },
      update: { ism, maktab, holat: 'kutilmoqda' },
      create: { userId: men, ism, maktab },
      select: { holat: true, maktab: true, ism: true },
    });
    void telegramgaYubor(
      `🧑‍🏫 <b>Yangi ustoz arizasi</b>\n${esc(ism)} — ${esc(maktab)}\nTelefon: ${esc(u.phone)} · ID ${men}\n` +
        'Admin panel → Tariflar → Ustozlar bo‘limida tasdiqlang.',
    ).catch(() => {});
    res.json({ ariza });
  })
);

/* ────────────────────────────── O'quvchi: Guruhim ────────────────────────────── */
avtomaktabRouter.get(
  '/guruhim',
  requireUser,
  ah(async (req, res) => {
    const men = uid(req);
    // "Mening sahifam" ham shu javobni ishlatadi (2026-12-04): o'z natijasi guruh bo'lmasa ham qaytadi
    const erp = await menErp(men);
    if (erp) {
      const [r, batafsil] = await Promise.all([erpReytingi(erp), oquvchiBatafsil(men)]);
      return res.json({
        manba: 'erp',
        guruh: {
          id: 0,
          nom: erpGuruhNomi(erp.guruh),
          imtihon: null,
          ustoz: erp.guruh.ustoz || '—',
          soni: r.ilovada.length + r.ilovadaYoq.length,
          tugash: erp.guruh.tugash,
          filial: erp.guruh.filial,
        },
        qoshilgan: erp.oquvchi.shartnomaSana,
        orin: r.ilovada.findIndex((x) => x.id === men) + 1,
        men: batafsil,
      });
    }
    const azo = await prisma.guruhAzo.findUnique({
      where: { userId: men },
      select: {
        createdAt: true,
        guruh: { select: { id: true, nom: true, imtihon: true, ustoz: { select: { firstName: true } } } },
      },
    });
    if (!azo) return res.json({ guruh: null, men: await oquvchiBatafsil(men) });
    const [reyting, batafsil] = await Promise.all([guruhReytingi(azo.guruh.id), oquvchiBatafsil(men)]);
    const orin = reyting.findIndex((x) => x.id === men) + 1;
    res.json({
      manba: 'ilova',
      guruh: { id: azo.guruh.id, nom: azo.guruh.nom, imtihon: azo.guruh.imtihon, ustoz: azo.guruh.ustoz.firstName, soni: reyting.length },
      qoshilgan: azo.createdAt,
      orin,
      men: batafsil,
    });
  })
);

/**
 * ERP guruhi sahifasi (maket 3-rasm, egasi: "1-rasmdagi guruhga bosgandagi holati"): o'quvchi guruhdoshlari
 * reytingini ko'radi — o'rtacha tayyorlik, tayyor/yaqin/qolgan, o'quvchilar foizi. Faqat ERP guruhi uchun:
 * ilovadagi kod bilan ochilgan guruhlarda boshqalarning foizi avvalgidek faqat ustozga.
 */
avtomaktabRouter.get(
  '/guruhim/guruh',
  requireUser,
  ah(async (req, res) => {
    const men = uid(req);
    const erp = await menErp(men);
    if (!erp) return res.status(404).json({ error: 'Siz avtomaktab guruhiga biriktirilmagansiz' });
    const { ilovada, ilovadaYoq } = await erpReytingi(erp);
    const n = ilovada.length;
    res.json({
      nom: erpGuruhNomi(erp.guruh),
      ustoz: erp.guruh.ustoz,
      filial: erp.guruh.filial,
      boshlanish: erp.guruh.boshlanish,
      tugash: erp.guruh.tugash,
      ortacha: n ? Math.round(ilovada.reduce((s, x) => s + x.tayyorlik, 0) / n) : 0,
      tayyor: ilovada.filter((x) => x.tayyorlik >= TAYYOR_FOIZ).length,
      yaqin: ilovada.filter((x) => x.tayyorlik >= YAQIN_FOIZ && x.tayyorlik < TAYYOR_FOIZ).length,
      oquvchilar: ilovada.map((x) => ({ ...x, men: x.id === men })),
      ilovadaYoq,
    });
  })
);

/** Taklif kodi bilan qo'shilish. Boshqa guruhda bo'lsa — 409, ilova so'raydi va almashtir: true bilan qayta yuboradi */
avtomaktabRouter.post(
  '/guruhim/qoshil',
  requireUser,
  ah(async (req, res) => {
    const men = uid(req);
    const kod = String(req.body?.kod || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (kod.length !== 6) return res.status(400).json({ error: 'Guruh kodi 6 ta belgidan iborat' });
    const guruh = await prisma.guruh.findUnique({ where: { kod }, select: { id: true, nom: true, ustozId: true } });
    if (!guruh) return res.status(404).json({ error: 'Bunday kodli guruh topilmadi. Kodni ustozingizdan qayta so‘rang' });
    if (guruh.ustozId === men) return res.status(400).json({ error: 'Bu o‘zingizning guruhingiz — o‘quvchilaringiz qo‘shiladi' });
    const joriy = await prisma.guruhAzo.findUnique({ where: { userId: men }, select: { guruhId: true, guruh: { select: { nom: true } } } });
    if (joriy?.guruhId === guruh.id) return res.json({ guruh: { id: guruh.id, nom: guruh.nom } });
    if (joriy && req.body?.almashtir !== true) {
      return res.status(409).json({ error: `Siz «${joriy.guruh.nom}» guruhidasiz`, joriy: joriy.guruh.nom, yangi: guruh.nom });
    }
    if ((await prisma.guruhAzo.count({ where: { guruhId: guruh.id } })) >= AZO_CHEGARA) {
      return res.status(400).json({ error: 'Guruh to‘lgan. Ustozingizga ayting' });
    }
    await prisma.guruhAzo.upsert({
      where: { userId: men },
      update: { guruhId: guruh.id, createdAt: new Date() },
      create: { userId: men, guruhId: guruh.id },
    });
    res.json({ guruh: { id: guruh.id, nom: guruh.nom } });
  })
);

avtomaktabRouter.post(
  '/guruhim/chiq',
  requireUser,
  ah(async (req, res) => {
    await prisma.guruhAzo.deleteMany({ where: { userId: uid(req) } });
    res.json({ ok: true });
  })
);

/* ────────────────────────────── Ustoz: guruhlar ────────────────────────────── */
async function ustozTalab(req: Request, res: Response) {
  if (await ustozmi(uid(req))) return true;
  res.status(403).json({ error: 'Bu bo‘lim faqat ustozlar uchun. Profil → Avtomaktab → "Ustoz bo‘lish"' });
  return false;
}

/** Ustozning o'z guruhi (boshqa ustozning guruhini ko'rib bo'lmaydi) */
async function mening(req: Request, res: Response) {
  const id = Number(req.params.id);
  const g = Number.isInteger(id) ? await prisma.guruh.findUnique({ where: { id } }) : null;
  if (!g || g.ustozId !== uid(req)) {
    res.status(404).json({ error: 'Guruh topilmadi' });
    return null;
  }
  return g;
}

/** "2026-12-20" → Date (Toshkent yarim tuni emas, UTC 00:00 — sana sifatida ishlatiladi); bo'sh → null */
function sanaOl(v: unknown): Date | null | undefined {
  if (v === null || v === '') return null;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
  const d = new Date(v + 'T00:00:00Z');
  return Number.isNaN(+d) ? undefined : d;
}

avtomaktabRouter.get(
  '/guruhlar',
  requireUser,
  ah(async (req, res) => {
    if (!(await ustozTalab(req, res))) return;
    const guruhlar = await prisma.guruh.findMany({
      where: { ustozId: uid(req) },
      orderBy: { createdAt: 'asc' },
      select: { id: true, nom: true, kod: true, imtihon: true, azolar: { select: { userId: true } } },
    });
    const [{ jami }, h] = await Promise.all([bankOlchami(), holatlar(guruhlar.flatMap((g) => g.azolar.map((a) => a.userId)))]);
    res.json({
      list: guruhlar.map((g) => {
        const foizlar = g.azolar.map((a) => tayyorlikFoiz(h.get(a.userId) || BOSH_HOLAT, jami));
        return {
          id: g.id, nom: g.nom, kod: g.kod, imtihon: g.imtihon, soni: g.azolar.length,
          ortacha: foizlar.length ? Math.round(foizlar.reduce((s, x) => s + x, 0) / foizlar.length) : 0,
        };
      }),
    });
  })
);

avtomaktabRouter.post(
  '/guruhlar',
  requireUser,
  ah(async (req, res) => {
    if (!(await ustozTalab(req, res))) return;
    const men = uid(req);
    const nom = String(req.body?.nom || '').trim().slice(0, 60);
    if (nom.length < 1) return res.status(400).json({ error: 'Guruh nomini yozing (masalan: 15-guruh (kechki))' });
    const imtihon = sanaOl(req.body?.imtihon);
    if (imtihon === undefined && req.body?.imtihon !== undefined) return res.status(400).json({ error: 'Imtihon sanasi noto‘g‘ri' });
    if ((await prisma.guruh.count({ where: { ustozId: men } })) >= GURUH_CHEGARA) {
      return res.status(400).json({ error: `Ko‘pi bilan ${GURUH_CHEGARA} ta guruh` });
    }
    for (let i = 0; i < 5; i++) {
      try {
        const g = await prisma.guruh.create({ data: { ustozId: men, nom, kod: yangiKod(), imtihon: imtihon ?? null } });
        return res.json({ id: g.id, nom: g.nom, kod: g.kod, imtihon: g.imtihon, soni: 0, ortacha: 0 });
      } catch (e: any) {
        if (e?.code !== 'P2002') throw e; // kod band — boshqasini olamiz
      }
    }
    res.status(500).json({ error: 'Kod yaratib bo‘lmadi, qayta urinib ko‘ring' });
  })
);

/** Guruh sahifasi (maket 2-rasm): o'rtacha tayyorlik, tayyor/yaqin/qolgan, imtihongacha kun, o'quvchilar */
avtomaktabRouter.get(
  '/guruhlar/:id',
  requireUser,
  ah(async (req, res) => {
    if (!(await ustozTalab(req, res))) return;
    const g = await mening(req, res);
    if (!g) return;
    const oquvchilar = await guruhReytingi(g.id);
    const n = oquvchilar.length;
    res.json({
      id: g.id, nom: g.nom, kod: g.kod, imtihon: g.imtihon,
      ortacha: n ? Math.round(oquvchilar.reduce((s, x) => s + x.tayyorlik, 0) / n) : 0,
      tayyor: oquvchilar.filter((x) => x.tayyorlik >= TAYYOR_FOIZ).length,
      yaqin: oquvchilar.filter((x) => x.tayyorlik >= YAQIN_FOIZ && x.tayyorlik < TAYYOR_FOIZ).length,
      oquvchilar,
    });
  })
);

avtomaktabRouter.patch(
  '/guruhlar/:id',
  requireUser,
  ah(async (req, res) => {
    if (!(await ustozTalab(req, res))) return;
    const g = await mening(req, res);
    if (!g) return;
    const data: { nom?: string; imtihon?: Date | null; kod?: string } = {};
    if (req.body?.nom !== undefined) {
      const nom = String(req.body.nom || '').trim().slice(0, 60);
      if (!nom) return res.status(400).json({ error: 'Guruh nomini yozing' });
      data.nom = nom;
    }
    if (req.body?.imtihon !== undefined) {
      const s = sanaOl(req.body.imtihon);
      if (s === undefined) return res.status(400).json({ error: 'Imtihon sanasi noto‘g‘ri' });
      data.imtihon = s;
    }
    // Kod tarqalib ketgan bo'lsa — yangisi (eski kod bilan endi qo'shilib bo'lmaydi)
    if (req.body?.yangiKod === true) data.kod = yangiKod();
    const y = await prisma.guruh.update({ where: { id: g.id }, data });
    res.json({ id: y.id, nom: y.nom, kod: y.kod, imtihon: y.imtihon });
  })
);

avtomaktabRouter.delete(
  '/guruhlar/:id',
  requireUser,
  ah(async (req, res) => {
    if (!(await ustozTalab(req, res))) return;
    const g = await mening(req, res);
    if (!g) return;
    await prisma.guruh.delete({ where: { id: g.id } }); // a'zolik yozuvlari ham o'chadi (cascade)
    res.json({ ok: true });
  })
);

/** O'quvchi sahifasi (maket 1-rasm) — faqat shu guruh ustoziga */
avtomaktabRouter.get(
  '/guruhlar/:id/oquvchi/:uid',
  requireUser,
  ah(async (req, res) => {
    if (!(await ustozTalab(req, res))) return;
    const g = await mening(req, res);
    if (!g) return;
    const oid = Number(req.params.uid);
    const azo = await prisma.guruhAzo.findUnique({ where: { userId: oid } });
    if (!azo || azo.guruhId !== g.id) return res.status(404).json({ error: 'O‘quvchi bu guruhda emas' });
    const [reyting, batafsil] = await Promise.all([guruhReytingi(g.id), oquvchiBatafsil(oid)]);
    if (!batafsil) return res.status(404).json({ error: 'O‘quvchi topilmadi' });
    res.json({
      guruh: { id: g.id, nom: g.nom, soni: reyting.length },
      qoshilgan: azo.createdAt,
      orin: reyting.findIndex((x) => x.id === oid) + 1,
      oquvchi: batafsil,
    });
  })
);

avtomaktabRouter.delete(
  '/guruhlar/:id/oquvchi/:uid',
  requireUser,
  ah(async (req, res) => {
    if (!(await ustozTalab(req, res))) return;
    const g = await mening(req, res);
    if (!g) return;
    const r = await prisma.guruhAzo.deleteMany({ where: { userId: Number(req.params.uid), guruhId: g.id } });
    res.json({ ok: r.count > 0 });
  })
);

/* ────────────────────────────── Haqiqiy imtihon natijasi ────────────────────────────── */
/**
 * Ilova haqiqiy imtihon tugaganda yuboradi: { savollar: [id...], boshlandi: ms, kalit }. Server o'zi hisoblaydi —
 * imtihon boshlangandan (ko'pi bilan 3 soat) beri shu savollarga berilgan oxirgi javoblar; javobsiz qolgan savol
 * xato hisoblanadi. O'tdi — hammasiga javob berilgan va xato 3 tadan kam (imtihon qoidasi, 20 savoldan 2 xato).
 */
avtomaktabRouter.post(
  '/imtihon/natija',
  requireUser,
  ah(async (req, res) => {
    const men = uid(req);
    const idlar = [...new Set((Array.isArray(req.body?.savollar) ? req.body.savollar : []).map(Number).filter((x: number) => x > 0))] as number[];
    const kalit = String(req.body?.kalit || '').slice(0, 64);
    if (idlar.length < 10 || idlar.length > 100 || !kalit) return res.status(400).json({ error: 'Noto‘g‘ri so‘rov' });
    const engEski = Date.now() - 3 * 3600_000;
    const boshlandi = Math.max(engEski, Number(req.body?.boshlandi) || engEski);
    const javoblar = await prisma.userAnswer.findMany({
      where: { userId: men, questionId: { in: idlar }, answeredAt: { gte: new Date(boshlandi - 5_000) } },
      orderBy: { answeredAt: 'desc' },
      select: { questionId: true, isCorrect: true },
    });
    const oxirgi = new Map<number, boolean>();
    for (const a of javoblar) if (!oxirgi.has(a.questionId)) oxirgi.set(a.questionId, a.isCorrect);
    if (!oxirgi.size) return res.json({ ok: false }); // bitta ham javob yo'q — urinish hisoblanmaydi
    const xato = idlar.length - [...oxirgi.values()].filter(Boolean).length;
    const otdi = oxirgi.size === idlar.length && xato < 3;
    await prisma.imtihonNatija.upsert({
      where: { userId_kalit: { userId: men, kalit } },
      update: {},
      create: { userId: men, kalit, jami: idlar.length, xato, otdi },
    });
    res.json({ ok: true, otdi, xato });
  })
);

/* ────────────────────────────── Admin: ustoz arizalari ────────────────────────────── */
avtomaktabAdminRouter.get(
  '/arizalar',
  ah(async (_req, res) => {
    const list = await prisma.ustozAriza.findMany({
      orderBy: [{ createdAt: 'desc' }],
      take: 300,
      include: { user: { select: { id: true, firstName: true, phone: true } } },
    });
    // Kutilayotganlari tepada
    list.sort((a, b) => Number(b.holat === 'kutilmoqda') - Number(a.holat === 'kutilmoqda'));
    res.json({ list });
  })
);

/** Tasdiqlash — raqam ustozlar (BepulPremium) ro'yxatiga qo'shiladi: guruh ochadi va bepul Premium oladi */
avtomaktabAdminRouter.post(
  '/arizalar/:id',
  ah(async (req, res) => {
    const holat = req.body?.holat;
    if (holat !== 'tasdiqlandi' && holat !== 'rad') return res.status(400).json({ error: 'Holat: tasdiqlandi yoki rad' });
    const a = await prisma.ustozAriza.findUnique({ where: { id: Number(req.params.id) }, include: { user: { select: { phone: true } } } });
    if (!a) return res.status(404).json({ error: 'Ariza topilmadi' });
    if (holat === 'tasdiqlandi') {
      if (!a.user.phone) return res.status(400).json({ error: 'Foydalanuvchining telefon raqami yo‘q' });
      const ism = `${a.ism} (${a.maktab})`.slice(0, 80);
      await prisma.bepulPremium.upsert({ where: { phone: a.user.phone }, update: { ism }, create: { phone: a.user.phone, ism } });
      bepulPremiumRaqamlar.tozala();
    }
    const y = await prisma.ustozAriza.update({ where: { id: a.id }, data: { holat } });
    if (pushSozlangan()) {
      const x = holat === 'tasdiqlandi'
        ? { sarlavha: 'Ustozlik tasdiqlandi 🎉', matn: 'Endi guruh ochib, o‘quvchilaringiz tayyorgarligini kuzatishingiz mumkin', link: '/guruhlar' }
        : { sarlavha: 'Ustozlik arizasi', matn: 'Arizangiz tasdiqlanmadi. Savollar bo‘lsa — Aloqa bo‘limi orqali yozing', link: '/men' };
      void pushYubor(x, [a.userId]).catch(() => {});
    }
    res.json(y);
  })
);
