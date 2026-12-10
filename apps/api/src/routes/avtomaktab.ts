import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { prisma } from '../prisma';
import { requireUser } from '../auth';
import { bepulPremiumRaqamlar, tarifDarajasi, telefonNorm } from '../tarif';
import { daraja } from '../ball';
import { nashrSavollari } from './user';
import { telegramgaYubor, esc } from '../notify';
import { pushSozlangan, pushYubor } from '../push';
import { erpGuruh, erpGuruhNomi, erpQisqaIsm, type ErpGuruh } from '../erp';
import { qidiruvSozi } from '../qidiruv';
import { keshla } from '../kesh';

/**
 * Avtomaktab (2026-12-04, egasi: "Foydalanuvchi oynasi shunaqa bo'lishi kerak" — maket: Profil → AVTOMAKTAB →
 * "Guruhim" va "Ustoz bo'lish"; ustozning guruh sahifasi va o'quvchi sahifasi).
 * Egasining qarorlari: ustoz — ariza, admin tasdiqlaydi (raqami ustozlar/BepulPremium ro'yxatiga qo'shiladi);
 * o'quvchi — ustoz bergan taklif kodi yoki havola bilan o'zi qo'shiladi; o'quvchi "Guruhim"da faqat o'z
 * natijasi va o'rnini ko'radi, boshqalarning foizi faqat ustozga.
 * 2026-12-10 (@Hisobchi, #39/#40; egasi: "ustozga o'z guruhidagi o'quvchilar natijalari ko'rinishi kerak, aynan qaysi
 * testlarda qiynalishmoqda"): "Ustoz bo'lish" → "Ustozlar sahifasi", ustoz o'z raqamini qo'shadi; o'quvchi
 * "Ustozimni guruhiga qo'shilish"da ustozni raqami yoki ismi bo'yicha topib qo'shiladi (Premium tarifida — kod bilan
 * ham); ustoz o'quvchining qiynalayotgan mavzulari, shablon testlari va xato savollarini ko'radi.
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
/**
 * Ustoz sahifasida avval oxirgi 3 kunda faol o'quvchilar (2026-12-10, @Hisobchi ovozli xabari: "yuzlab o'quvchi
 * bo'lib ketsa, oxirgi uch kunda kirgan 10–25 tasi birinchi chiqib tursin"); ro'yxatning boshida ko'pi bilan 25 ta.
 */
const FAOL_KUN = 3;
const FAOLLAR_CHEGARA = 25;
/** Ustoz guruhiga qo'shilish — Premium tarifida (@Hisobchi: "bosishdan avval Premiumni sotib olishni tavsiya qiladi;
 * oldin Premiumda turgan o'quvchi bemalol guruhlarga qo'shiladi") */
const PREMIUM_DARAJA = 3;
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

/* ────────────────────────────── Ustoz uchun tahlil (2026-12-10) ────────────────────────────── */
/**
 * @Hisobchi (2026-12-09, ovozli xabar): "ustoz o'z o'quvchilarini nazorat qila olishi kerak — qaysi testni nechta
 * yechyapti, qaysi mavzuda qiynalyapti". Egasi: "ustozga o'z guruhidagi o'quvchilar natijalari ko'rinishi kerak,
 * aynan qaysi testlarda qiynalishmoqda". Hammasi har savolning OXIRGI javobi bo'yicha (tayyorlik bilan bir xil qoida).
 */

/** Mavzu nomlari (42 ta, kam o'zgaradi) */
const mavzuNomlari = keshla(10 * 60_000, async () =>
  new Map((await prisma.topic.findMany({ select: { id: true, name: true } })).map((t) => [t.id, t.name])));

const faolmi = (oxirgi: Date | string | null | undefined) =>
  !!oxirgi && Date.now() - new Date(oxirgi).getTime() <= FAOL_KUN * 86400_000;

/** Oxirgi 7 kunda berilgan javoblar soni (har o'quvchiga) — "bu hafta N savol"; (userId, answeredAt) indeksi bilan */
async function haftalik(idlar: number[]): Promise<Map<number, number>> {
  if (!idlar.length) return new Map();
  const r = await prisma.$queryRaw<{ u: number; n: number }[]>`
    SELECT "userId" AS u, count(*)::int AS n FROM "UserAnswer"
    WHERE "userId" = ANY(${idlar}) AND "answeredAt" > now() - interval '7 days'
    GROUP BY "userId"`;
  return new Map(r.map((x) => [x.u, x.n]));
}

/**
 * "Qiynalayotgan mavzu" tartibi: to'g'ri javob ulushi eng pasti yuqorida (katta mavzular xato SONI bo'yicha doim
 * tepada qolardi — 87% to'g'ri bo'lsa ham). Tasodif bo'lmasin: kamida 5 ta javob bo'lgan mavzular avval.
 */
const QIYIN_KAM_JAVOB = 5;
const qiyinTartib = (a: { javob: number; foiz: number; xato: number }, b: { javob: number; foiz: number; xato: number }) =>
  Number(b.javob >= QIYIN_KAM_JAVOB) - Number(a.javob >= QIYIN_KAM_JAVOB) || a.foiz - b.foiz || b.xato - a.xato;

/**
 * Guruh qiynalayotgan mavzular: o'quvchilar oxirgi javobi xato bo'lgan savollar mavzu bo'yicha — to'g'ri ulushi eng
 * pastlari yuqorida (qiyinTartib). Guruh sahifasi tez-tez ochiladi — 1 daqiqa kesh.
 */
const guruhMavzuKesh = new Map<number, { t: number; v: { id: number; nom: string; xato: number; odam: number; foiz: number }[] }>();
async function guruhQiyinMavzular(guruhId: number, idlar: number[]) {
  const k = guruhMavzuKesh.get(guruhId);
  if (k && Date.now() - k.t < KESH_MS) return k.v;
  let v: { id: number; nom: string; xato: number; odam: number; foiz: number }[] = [];
  if (idlar.length) {
    const [r, nomlar] = await Promise.all([
      prisma.$queryRaw<{ t: number; javob: number; xato: number; odam: number }[]>`
        WITH s AS (
          SELECT ua."userId" AS u, ua."questionId" AS q,
            (array_agg(ua."isCorrect" ORDER BY ua."answeredAt" DESC, ua.id DESC))[1] AS oxirgi
          FROM "UserAnswer" ua WHERE ua."userId" = ANY(${idlar})
          GROUP BY ua."userId", ua."questionId"
        )
        SELECT qq."topicId" AS t, count(*)::int AS javob,
          count(*) FILTER (WHERE NOT s.oxirgi)::int AS xato,
          count(DISTINCT s.u) FILTER (WHERE NOT s.oxirgi)::int AS odam
        FROM s JOIN "Question" qq ON qq.id = s.q AND qq.status = 'published'
        WHERE qq."topicId" IS NOT NULL
        GROUP BY qq."topicId"`,
      mavzuNomlari(),
    ]);
    v = r
      .filter((x) => x.xato > 0)
      .map((x) => ({ id: x.t, nom: nomlar.get(x.t) || 'Mavzu', xato: x.xato, odam: x.odam, javob: x.javob, foiz: Math.round(((x.javob - x.xato) / x.javob) * 100) }))
      .sort(qiyinTartib)
      .slice(0, 5)
      .map(({ javob: _j, ...m }) => m);
  }
  guruhMavzuKesh.set(guruhId, { t: Date.now(), v });
  if (guruhMavzuKesh.size > 500) for (const [g, x] of guruhMavzuKesh) if (Date.now() - x.t > KESH_MS) guruhMavzuKesh.delete(g);
  return v;
}

/** Toshkent kuni "YYYY-MM-DD" */
const tkKun = (d: Date) => new Date(d.getTime() + 5 * 3600_000).toISOString().slice(0, 10);

/**
 * O'quvchi tahlili (ustoz sahifasi): qiynalayotgan mavzular, xato qilayotgan savollari (to'g'ri javobi bilan),
 * shablon testlari (bilet) holati, oxirgi 7 kun faolligi va haqiqiy imtihonlar.
 */
async function oquvchiTahlil(userId: number) {
  const [savollar, nomlar, qatorlar, kunlar, imtihonlar] = await Promise.all([
    nashrSavollari(),
    mavzuNomlari(),
    prisma.$queryRaw<{ q: number; oxirgi: boolean; xato: number; vaqt: Date }[]>`
      SELECT ua."questionId" AS q,
        (array_agg(ua."isCorrect" ORDER BY ua."answeredAt" DESC, ua.id DESC))[1] AS oxirgi,
        count(*) FILTER (WHERE NOT ua."isCorrect")::int AS xato,
        max(ua."answeredAt") AS vaqt
      FROM "UserAnswer" ua WHERE ua."userId" = ${userId}
      GROUP BY ua."questionId"`,
    // Toshkent vaqti bilan kunlar (answeredAt — UTC)
    prisma.$queryRaw<{ kun: string; n: number; togri: number }[]>`
      SELECT to_char("answeredAt" + interval '5 hours', 'YYYY-MM-DD') AS kun,
        count(*)::int AS n, count(*) FILTER (WHERE "isCorrect")::int AS togri
      FROM "UserAnswer"
      WHERE "userId" = ${userId} AND "answeredAt" > now() - interval '8 days'
      GROUP BY 1`,
    prisma.imtihonNatija.findMany({
      where: { userId }, orderBy: { createdAt: 'desc' }, take: 5,
      select: { createdAt: true, jami: true, xato: true, otdi: true },
    }),
  ]);
  const savol = new Map(savollar.map((q) => [q.id, q]));

  // Mavzular: jami savol, javob berilgan, oxirgisi to'g'ri / xato
  const mavzu = new Map<number, { jami: number; javob: number; togri: number; xato: number }>();
  const shablon = new Map<number, { jami: number; javob: number; xato: number }>();
  for (const q of savollar) {
    if (q.topicId != null) {
      const m = mavzu.get(q.topicId) || { jami: 0, javob: 0, togri: 0, xato: 0 };
      m.jami++;
      mavzu.set(q.topicId, m);
    }
    if (q.shablon != null) {
      const s = shablon.get(q.shablon) || { jami: 0, javob: 0, xato: 0 };
      s.jami++;
      shablon.set(q.shablon, s);
    }
  }
  for (const r of qatorlar) {
    const q = savol.get(r.q);
    if (!q) continue; // nashrdan olingan savol
    const m = q.topicId != null ? mavzu.get(q.topicId) : undefined;
    if (m) { m.javob++; if (r.oxirgi) m.togri++; else m.xato++; }
    const s = q.shablon != null ? shablon.get(q.shablon) : undefined;
    if (s) { s.javob++; if (!r.oxirgi) s.xato++; }
  }

  // Xato qilayotgan savollari: ko'p marta xato qilingani, keyin yaqindagisi yuqorida
  const xatolar = qatorlar
    .filter((r) => !r.oxirgi && savol.has(r.q))
    .sort((a, b) => b.xato - a.xato || new Date(b.vaqt).getTime() - new Date(a.vaqt).getTime())
    .slice(0, 20)
    .map((r) => {
      const q = savol.get(r.q)!;
      const togri = q.options.find((o) => o.isCorrect);
      return {
        id: q.id,
        matn: q.textLat,
        matnK: q.textCyr,
        rasm: q.imageUrl,
        shablon: q.shablon,
        mavzu: q.topicId != null ? nomlar.get(q.topicId) || null : null,
        xato: r.xato,
        vaqt: r.vaqt,
        togri: togri ? { matn: togri.textLat, matnK: togri.textCyr } : null,
      };
    });

  // Oxirgi 7 kun (bugun ham), bo'sh kunlar 0
  const kunMap = new Map(kunlar.map((k) => [k.kun, k]));
  const hafta = Array.from({ length: 7 }, (_, i) => {
    const kun = tkKun(new Date(Date.now() - (6 - i) * 86400_000));
    const k = kunMap.get(kun);
    return { kun, n: k?.n || 0, togri: k?.togri || 0 };
  });

  return {
    mavzular: [...mavzu.entries()]
      .filter(([, m]) => m.javob > 0)
      .map(([id, m]) => ({ id, nom: nomlar.get(id) || 'Mavzu', ...m, foiz: Math.round((m.togri / m.javob) * 100) }))
      // Qiynalayotgani yuqorida: ochiq xatosi borlari, ular orasida to'g'ri ulushi eng pasti (qiyinTartib)
      .sort((a, b) => Number(b.xato > 0) - Number(a.xato > 0) || qiyinTartib(a, b)),
    xatolar,
    shablonlar: [...shablon.entries()].sort((a, b) => a[0] - b[0]).map(([n, s]) => ({ n, ...s })),
    hafta,
    imtihonlar: imtihonlar.map((x) => ({ vaqt: x.createdAt, jami: x.jami, xato: x.xato, otdi: x.otdi })),
  };
}

/**
 * "+998911088668" → "+998 •• ••• •• 68": qidiruv natijasida ustoz raqamidan faqat oxirgi 2 raqam (2026-12-10,
 * deploy oldi tekshiruvi: operator kodi va oxirgi 4 raqam ochiq qolsa, qolgan 3 tasini qidiruv bilan topib olsa bo'lardi)
 */
function telYashir(t: string | null) {
  const d = String(t || '').replace(/\D/g, '');
  return d.length === 12 ? `+998 •• ••• •• ${d.slice(10)}` : '';
}

/** Ustoz qidiruvi: bir foydalanuvchiga 5 daqiqada 30 ta so'rov (raqamni taxmin qilib terib chiqishning oldini olish) */
const QIDIRUV_CHEGARA = 30;
const QIDIRUV_OYNA = 5 * 60_000;
const qidiruvlar = new Map<number, number[]>();
function qidiruvRuxsat(men: number) {
  const hozir = Date.now();
  const r = (qidiruvlar.get(men) || []).filter((t) => hozir - t < QIDIRUV_OYNA);
  const ruxsat = r.length < QIDIRUV_CHEGARA;
  if (ruxsat) r.push(hozir);
  qidiruvlar.set(men, r);
  if (qidiruvlar.size > 5000) {
    for (const [k, v] of qidiruvlar) if (!v.some((t) => hozir - t < QIDIRUV_OYNA)) qidiruvlar.delete(k);
  }
  return ruxsat;
}

/** Ustozga "yangi o'quvchi" push'i bir (o'quvchi, ustoz) juftligiga 24 soatda bir marta — chiqib-qo'shilib
 *  push yog'dirib bo'lmasin (2026-12-10, deploy oldi tekshiruvi) */
const azoPushVaqti = new Map<string, number>();
const AZO_PUSH_OYNA = 24 * 3600_000;

/**
 * O'quvchini guruhga a'zo qilish (taklif kodi ham, ustozni qidirib topish ham shu yerdan): boshqa guruhda bo'lsa —
 * 409 (ilova so'raydi va almashtir: true bilan qayta yuboradi). Ustozga push: yangi o'quvchi qo'shildi.
 */
async function azoQil(res: Response, men: number, guruh: { id: number; nom: string; ustozId: number }, almashtir: boolean) {
  const joriy = await prisma.guruhAzo.findUnique({ where: { userId: men }, select: { guruhId: true, guruh: { select: { nom: true } } } });
  if (joriy?.guruhId === guruh.id) return res.json({ guruh: { id: guruh.id, nom: guruh.nom } });
  if (joriy && !almashtir) {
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
  const pushKalit = men + ':' + guruh.ustozId;
  if (pushSozlangan() && Date.now() - (azoPushVaqti.get(pushKalit) || 0) > AZO_PUSH_OYNA) {
    azoPushVaqti.set(pushKalit, Date.now());
    if (azoPushVaqti.size > 20_000) azoPushVaqti.clear();
    const u = await prisma.user.findUnique({ where: { id: men }, select: { firstName: true } });
    void pushYubor(
      { sarlavha: 'Yangi o‘quvchi', matn: `${u?.firstName || 'O‘quvchi'} «${guruh.nom}» guruhingizga qo‘shildi`, link: '/guruhlar/' + guruh.id },
      [guruh.ustozId],
    ).catch(() => {});
  }
  res.json({ guruh: { id: guruh.id, nom: guruh.nom } });
}

/** Premium (yoki xodim/ustoz) — ustoz guruhiga qo'shila oladi */
async function premiumTalab(men: number, res: Response) {
  if ((await tarifDarajasi(men)).daraja >= PREMIUM_DARAJA) return true;
  res.status(402).json({ error: 'Ustoz guruhiga qo‘shilish Premium tarifida', premium: true });
  return false;
}

/* ────────────────────────────── Profil: Avtomaktab bo'limi ────────────────────────────── */
avtomaktabRouter.get(
  '/avtomaktab',
  requireUser,
  ah(async (req, res) => {
    const men = uid(req);
    const [ustoz, ariza, azo, u, guruhlarSoni, oquvchilarSoni] = await Promise.all([
      ustozmi(men),
      prisma.ustozAriza.findUnique({ where: { userId: men }, select: { holat: true, maktab: true, ism: true, telefon: true } }),
      prisma.guruhAzo.findUnique({ where: { userId: men }, select: { guruh: { select: { id: true, nom: true } } } }),
      prisma.user.findUnique({ where: { id: men }, select: { phone: true } }),
      prisma.guruh.count({ where: { ustozId: men } }),
      prisma.guruhAzo.count({ where: { guruh: { ustozId: men } } }),
    ]);
    // Autostart o'quvchisi — guruhi ERP'dan (ilovadagi kod bilan qo'shilgan guruhdan ustun)
    const erp = u?.phone ? await erpGuruh(u.phone) : null;
    const guruhim = erp ? { id: 0, nom: erpGuruhNomi(erp.guruh) } : azo?.guruh ?? null;
    res.json({
      ustoz, ariza, telefon: !!u?.phone,
      // Ustoz formasidagi raqam maydoni shu bilan to'ldiriladi (o'z raqami — o'ziga)
      hisobTelefon: u?.phone || null,
      guruhim, guruhlarSoni, oquvchilarSoni,
      // "Autostart o'quvchisi" belgisi (2026-12-10, @Hisobchi): ERP'dagi ism-sharifi va guruhi
      autostart: erp ? { ism: erp.oquvchi.ism, guruh: erpGuruhNomi(erp.guruh) } : null,
    });
  })
);

/**
 * "Ustozlar sahifasi" formasi (2026-12-04 — ariza; 2026-12-10, @Hisobchi: "ustoz o'zining tel raqamini qo'shsin —
 * o'quvchilar shu raqam bo'yicha topib, guruhiga qo'shiladi"). Ustoz bo'lmasa — ariza, admin tasdiqlasa hisob raqami
 * ustozlar ro'yxatiga qo'shiladi (shuning uchun hisobda telefon shart). Allaqachon ustoz bo'lsa — profilini
 * (ism, avtomaktab, raqam) yangilaydi va darhol qidiruvda chiqadi.
 */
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
    // Eski ilova raqam yubormaydi — hisob raqami olinadi
    const telefon = req.body?.telefon === undefined ? u.phone : telefonNorm(req.body.telefon);
    if (!telefon) return res.status(400).json({ error: 'Telefon raqamingizni to‘liq yozing, masalan: 90 123 45 67' });
    // Bir raqam — bitta ustoz: o'quvchi qidirganda adashmasin (2026-12-10, deploy oldi tekshiruvi: kutilayotgan
    // ariza boshqaning raqamini band qila olardi). Hisob raqami egasi o'z raqamini doim oladi — boshqa arizalardagi
    // shu raqam bo'shatiladi. Boshqa raqam: boshqa hisobning raqami yoki tasdiqlangan ustozniki bo'lsa — yo'q.
    const ozRaqami = telefon === u.phone;
    if (ozRaqami) {
      await prisma.ustozAriza.updateMany({ where: { telefon, userId: { not: men } }, data: { telefon: null } });
    } else {
      const [boshqaHisob, band] = await Promise.all([
        prisma.user.findFirst({ where: { phone: telefon, id: { not: men } }, select: { id: true } }),
        prisma.ustozAriza.findFirst({ where: { telefon, userId: { not: men }, holat: 'tasdiqlandi' }, select: { id: true } }),
      ]);
      if (boshqaHisob || band) return res.status(400).json({ error: 'Bu raqam boshqa foydalanuvchiga tegishli. O‘z raqamingizni yozing' });
    }
    const [ustoz, eski] = await Promise.all([
      ustozmi(men),
      prisma.ustozAriza.findUnique({ where: { userId: men }, select: { ism: true, maktab: true, telefon: true } }),
    ]);
    const holat = ustoz ? 'tasdiqlandi' : 'kutilmoqda';
    const ariza = await prisma.ustozAriza.upsert({
      where: { userId: men },
      update: { ism, maktab, telefon, holat },
      create: { userId: men, ism, maktab, telefon, holat },
      select: { holat: true, maktab: true, ism: true, telefon: true },
    });
    if (!ustoz) {
      void telegramgaYubor(
        `🧑‍🏫 <b>Yangi ustoz arizasi</b>\n${esc(ism)} — ${esc(maktab)}\nUstoz raqami: ${esc(telefon)}\n` +
          `Hisob: ${esc(u.phone)} · ID ${men}\nAdmin panel → Tariflar → Ustozlar bo‘limida tasdiqlang.`,
      ).catch(() => {});
    } else if (!eski || eski.ism !== ism || eski.maktab !== maktab || eski.telefon !== telefon) {
      // Tasdiqlangan ustoz ma'lumoti admin ko'rigisiz qidiruvda chiqadi — admin xabardor bo'lsin (kerak bo'lsa rad etadi)
      void telegramgaYubor(
        `✏️ <b>Ustoz ma'lumotini o'zgartirdi</b>\n${esc(ism)} — ${esc(maktab)}\nUstoz raqami: ${esc(telefon)}` +
          `${ozRaqami ? '' : ' (hisob raqamidan boshqa)'}\n` +
          `Avval: ${eski ? `${esc(eski.ism)} — ${esc(eski.maktab)}, ${esc(eski.telefon || '—')}` : '—'}\n` +
          `Hisob: ${esc(u.phone)} · ID ${men}`,
      ).catch(() => {});
    }
    res.json({ ariza, ustoz });
  })
);

/* ────────────────────────────── O'quvchi: ustozni topib qo'shilish (2026-12-10) ────────────────────────────── */
/**
 * @Hisobchi: "O'quvchi poiskda ustoz raqami yoki ismini yozsa ustozi chiqishi kerak; o'shandan tanlab ustoz guruhiga
 * qo'shilishni bosadi". Raqamning oxirgi 4 tasi (masalan "8668") yoki to'liq raqam, yoxud ismdan / avtomaktab nomidan
 * 3 ta harf (5–8 raqamli bo'lak — oxirgi 4 tasi bo'yicha).
 * Faqat tasdiqlangan va hali ham ustoz bo'lganlar; raqam yashirilgan holda qaytadi.
 */
avtomaktabRouter.get(
  '/ustozlar/qidir',
  requireUser,
  ah(async (req, res) => {
    const men = uid(req);
    if (!qidiruvRuxsat(men)) return res.status(429).json({ error: 'Juda ko‘p qidiruv. Birozdan keyin qayta urinib ko‘ring' });
    const q = String(req.query.q || '').slice(0, 60);
    const raqam = q.replace(/\D/g, '');
    const soz = qidiruvSozi(q.replace(/[\d+()\-]/g, ' '));
    let idlar: number[] = [];
    if (raqam.length >= 4) {
      // Faqat to'liq raqam (9 ta) yoki oxirgi 4 ta raqam: bo'lakni uzaytirib-uzaytirib yashirin raqamni topib bo'lmasin
      const r9 = raqam.slice(-9);
      const r = await prisma.ustozAriza.findMany({
        where: { holat: 'tasdiqlandi', telefon: { endsWith: r9.length === 9 ? r9 : r9.slice(-4) } },
        select: { userId: true }, take: 40,
      });
      idlar = r.map((x) => x.userId);
    } else if (soz.replace(/[^\p{L}]/gu, '').length >= 3) {
      const naqsh = '%' + soz.replace(/[\\%_]/g, (m) => '\\' + m) + '%';
      const xom = '%' + q.trim().toLowerCase().replace(/[\\%_]/g, (m) => '\\' + m) + '%';
      // Apostrof turlari (o‘ / o' / oʻ) bir xil — qidiruv.ts dagidek
      const apos = '‘’ʻʼ`´';
      const bir = "''''''";
      const r = await prisma.$queryRaw<{ u: number }[]>`
        SELECT "userId" AS u FROM "UstozAriza"
        WHERE holat = 'tasdiqlandi' AND (
          translate(lower(ism), ${apos}, ${bir}) LIKE ${naqsh} OR lower(ism) LIKE ${xom}
          OR translate(lower(maktab), ${apos}, ${bir}) LIKE ${naqsh} OR lower(maktab) LIKE ${xom}
        )
        ORDER BY "updatedAt" DESC LIMIT 40`;
      idlar = r.map((x) => x.u);
    } else {
      return res.status(400).json({ error: 'Ustoz raqamidan kamida 4 ta raqam yoki ismidan 3 ta harf yozing' });
    }
    idlar = idlar.filter((x) => x !== men);
    if (!idlar.length) return res.json({ list: [] });
    const [arizalar, users, guruhlar, bepul] = await Promise.all([
      prisma.ustozAriza.findMany({ where: { userId: { in: idlar } }, select: { userId: true, ism: true, maktab: true, telefon: true } }),
      prisma.user.findMany({ where: { id: { in: idlar } }, select: { id: true, role: true, phone: true, avatarUrl: true } }),
      prisma.guruh.findMany({
        where: { ustozId: { in: idlar } }, orderBy: { createdAt: 'asc' },
        select: { id: true, nom: true, ustozId: true, _count: { select: { azolar: true } } },
      }),
      bepulPremiumRaqamlar(),
    ]);
    const userMap = new Map(users.map((u) => [u.id, u]));
    const list = arizalar
      .filter((a) => {
        // Ro'yxatdan olib tashlangan (Premium yopilgan) ustoz qidiruvda chiqmaydi
        const u = userMap.get(a.userId);
        return !!u && (u.role === 'owner' || u.role === 'admin' || (!!u.phone && bepul.has(u.phone)));
      })
      .sort((a, b) => idlar.indexOf(a.userId) - idlar.indexOf(b.userId))
      .slice(0, 15)
      .map((a) => ({
        id: a.userId,
        ism: a.ism,
        maktab: a.maktab,
        tel: telYashir(a.telefon),
        av: userMap.get(a.userId)?.avatarUrl || null,
        guruhlar: guruhlar.filter((g) => g.ustozId === a.userId).map((g) => ({ id: g.id, nom: g.nom, soni: g._count.azolar })),
      }));
    res.json({ list });
  })
);

/**
 * Topilgan ustoz guruhiga qo'shilish. Premium shart (402 — ilova Premium taklifini ko'rsatadi). Ustozning guruhi
 * bitta bo'lsa — o'sha, bir nechta bo'lsa — o'quvchi tanlaydi (guruhId), hali guruh ochmagan bo'lsa — "<Ism> guruhi"
 * avtomatik ochiladi (ustoz keyin nomini o'zgartiradi).
 */
avtomaktabRouter.post(
  '/ustozlar/:id/qoshil',
  requireUser,
  ah(async (req, res) => {
    const men = uid(req);
    const ustozId = Number(req.params.id);
    if (!Number.isInteger(ustozId) || ustozId <= 0) return res.status(400).json({ error: 'Ustoz topilmadi' });
    if (ustozId === men) return res.status(400).json({ error: 'Bu o‘zingiz — o‘quvchilaringiz sizni topib qo‘shiladi' });
    const ariza = await prisma.ustozAriza.findUnique({ where: { userId: ustozId }, select: { holat: true, ism: true } });
    if (!ariza || ariza.holat !== 'tasdiqlandi' || !(await ustozmi(ustozId))) return res.status(404).json({ error: 'Ustoz topilmadi' });
    if (!(await premiumTalab(men, res))) return;
    const guruhlar = await prisma.guruh.findMany({
      where: { ustozId }, orderBy: { createdAt: 'asc' },
      select: { id: true, nom: true, ustozId: true, _count: { select: { azolar: true } } },
    });
    const guruhId = Number(req.body?.guruhId) || 0;
    let guruh: { id: number; nom: string; ustozId: number } | undefined =
      guruhId ? guruhlar.find((g) => g.id === guruhId) : guruhlar.length === 1 ? guruhlar[0] : undefined;
    if (guruhId && !guruh) return res.status(404).json({ error: 'Guruh topilmadi' });
    // Qidiruvdan keyin ustoz yana guruh ochgan bo'lsa — ilova ro'yxatni yangilab, tanlatadi
    if (!guruh && guruhlar.length > 1) {
      return res.status(400).json({ error: 'Guruhni tanlang', guruhlar: guruhlar.map((g) => ({ id: g.id, nom: g.nom, soni: g._count.azolar })) });
    }
    if (!guruh) {
      for (let i = 0; i < 5 && !guruh; i++) {
        try {
          guruh = await prisma.guruh.create({
            data: { ustozId, nom: `${ariza.ism} guruhi`.slice(0, 60), kod: yangiKod() },
            select: { id: true, nom: true, ustozId: true },
          });
        } catch (e: any) {
          if (e?.code !== 'P2002') throw e; // kod band — boshqasi
        }
      }
      if (!guruh) return res.status(500).json({ error: 'Qayta urinib ko‘ring' });
    }
    await azoQil(res, men, guruh, req.body?.almashtir === true);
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
        // ERP'dagi ism-sharifi — "Autostart o'quvchisi" belgisi bilan (2026-12-10, @Hisobchi)
        autostart: { ism: erp.oquvchi.ism },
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

/**
 * Taklif kodi bilan qo'shilish. Boshqa guruhda bo'lsa — 409, ilova so'raydi va almashtir: true bilan qayta yuboradi.
 * 2026-12-10 dan ustozni qidirib qo'shilish bilan bir xil: Premium shart (402).
 */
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
    const joriy = await prisma.guruhAzo.findUnique({ where: { userId: men }, select: { guruhId: true } });
    // Allaqachon shu guruhda bo'lsa — Premium so'ralmaydi
    if (joriy?.guruhId !== guruh.id && !(await premiumTalab(men, res))) return;
    await azoQil(res, men, guruh, req.body?.almashtir === true);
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
  res.status(403).json({ error: 'Bu bo‘lim faqat ustozlar uchun. Profil → Avtomaktab → "Ustozlar sahifasi"' });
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
    const men = uid(req);
    const [guruhlar, profil, hisob] = await Promise.all([
      prisma.guruh.findMany({
        where: { ustozId: men },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true, nom: true, kod: true, imtihon: true,
          azolar: { select: { userId: true, user: { select: { firstName: true, avatarUrl: true } } } },
        },
      }),
      // Ustoz profili (o'quvchilar qidiradigan raqam) — sahifa tepasida
      prisma.ustozAriza.findUnique({ where: { userId: men }, select: { ism: true, maktab: true, telefon: true, holat: true } }),
      // Profil formasi bo'sh bo'lsa — hisobdagi ism va raqam bilan to'ldiriladi
      prisma.user.findUnique({ where: { id: men }, select: { firstName: true, phone: true } }),
    ]);
    const idlar = guruhlar.flatMap((g) => g.azolar.map((a) => a.userId));
    const [{ jami }, h, hafta] = await Promise.all([bankOlchami(), holatlar(idlar), haftalik(idlar)]);
    // Oxirgi 3 kunda faol o'quvchilar — barcha guruhlardan, eng yaqinda ishlagani yuqorida (ko'pi bilan 25)
    const faollar = guruhlar
      .flatMap((g) => g.azolar.map((a) => {
        const x = h.get(a.userId) || BOSH_HOLAT;
        return {
          id: a.userId, ism: a.user.firstName, av: a.user.avatarUrl, guruhId: g.id, guruh: g.nom,
          tayyorlik: tayyorlikFoiz(x, jami), oxirgi: x.oxirgi, hafta: hafta.get(a.userId) || 0,
        };
      }))
      .filter((o) => faolmi(o.oxirgi))
      .sort((a, b) => new Date(b.oxirgi!).getTime() - new Date(a.oxirgi!).getTime());
    res.json({
      list: guruhlar.map((g) => {
        const foizlar = g.azolar.map((a) => tayyorlikFoiz(h.get(a.userId) || BOSH_HOLAT, jami));
        return {
          id: g.id, nom: g.nom, kod: g.kod, imtihon: g.imtihon, soni: g.azolar.length,
          ortacha: foizlar.length ? Math.round(foizlar.reduce((s, x) => s + x, 0) / foizlar.length) : 0,
          faol: g.azolar.filter((a) => faolmi(h.get(a.userId)?.oxirgi)).length,
        };
      }),
      jami: idlar.length,
      faolSoni: faollar.length,
      faollar: faollar.slice(0, FAOLLAR_CHEGARA),
      profil: profil && profil.holat !== 'rad' ? { ism: profil.ism, maktab: profil.maktab, telefon: profil.telefon } : null,
      hisob: { ism: hisob?.firstName || '', telefon: hisob?.phone || null },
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
    const reyting = await guruhReytingi(g.id);
    const idlar = reyting.map((x) => x.id);
    const [hafta, qiyin] = await Promise.all([haftalik(idlar), guruhQiyinMavzular(g.id, idlar)]);
    // Tartib — tayyorlik bo'yicha (o'rin); ilova "Faollik bo'yicha" ni o'zi saralaydi (oxirgi, hafta)
    const oquvchilar = reyting.map((x) => ({ ...x, hafta: hafta.get(x.id) || 0 }));
    const n = oquvchilar.length;
    res.json({
      id: g.id, nom: g.nom, kod: g.kod, imtihon: g.imtihon,
      ortacha: n ? Math.round(oquvchilar.reduce((s, x) => s + x.tayyorlik, 0) / n) : 0,
      tayyor: oquvchilar.filter((x) => x.tayyorlik >= TAYYOR_FOIZ).length,
      yaqin: oquvchilar.filter((x) => x.tayyorlik >= YAQIN_FOIZ && x.tayyorlik < TAYYOR_FOIZ).length,
      faol: oquvchilar.filter((x) => faolmi(x.oxirgi)).length,
      oquvchilar,
      qiyinMavzular: qiyin,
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
    const [reyting, batafsil, tahlil] = await Promise.all([guruhReytingi(g.id), oquvchiBatafsil(oid), oquvchiTahlil(oid)]);
    if (!batafsil) return res.status(404).json({ error: 'O‘quvchi topilmadi' });
    res.json({
      guruh: { id: g.id, nom: g.nom, soni: reyting.length },
      qoshilgan: azo.createdAt,
      orin: reyting.findIndex((x) => x.id === oid) + 1,
      oquvchi: batafsil,
      // Qaysi mavzu va testlarda qiynalayotgani (2026-12-10)
      tahlil,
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
