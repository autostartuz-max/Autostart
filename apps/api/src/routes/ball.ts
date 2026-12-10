import { Router, Request, Response, NextFunction } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { requireUser } from '../auth';
import { BALL, CHET_EL, KUNLIK_IMTIHON, ballQosh, bugungiSoni, daraja, kun, promoKodi, sharhKorildi, streak, togriYechilgan, DARAJALAR } from '../ball';
import { nashrSavollari } from './user';
import { IMKONIYAT_DARAJA, tarifDarajasi, telefonNorm } from '../tarif';
import { keshla } from '../kesh';

/** Daraja tizimi: ball, daraja, promokod (/api/ball) */
export const ballRouter = Router();

/**
 * Reyting doiralari (2026-12-01, @Hisobchi: "Reytinglarni Duolingo'dagidek — Dunyo, Uzb, viloyatim, tumanim").
 * Hudud tanlashda "Chet el" bor (viloyat = CHET_EL, tuman = davlat): Dunyo — hamma, O'zbekiston — chet eldagilarsiz
 * (hudud tanlamaganlar O'zbekistonda hisoblanadi), Viloyatim/Tumanim — o'z hududi.
 */
type Doira = 'dunyo' | 'uzb' | 'viloyat' | 'tuman';
type Hudud = { viloyat: string | null; tuman: string | null };
/** Doira filtri; hudud tanlanmagan (yoki chet eldagi uchun O'zbekiston) — null */
function doiraFiltri(doira: Doira, h: Hudud): Prisma.UserWhereInput | null {
  if (doira === 'dunyo') return {};
  // NULL viloyat ham O'zbekiston: `viloyat <> 'Chet el'` SQL'da NULL'larni tashlab yuboradi — shuning uchun OR
  if (doira === 'uzb') return h.viloyat === CHET_EL ? null : { OR: [{ viloyat: null }, { viloyat: { not: CHET_EL } }] };
  if (!h.viloyat) return null;
  if (doira === 'viloyat') return { viloyat: h.viloyat };
  return h.tuman ? { viloyat: h.viloyat, tuman: h.tuman } : null;
}
/** Mendan ko'p coin yig'ganlar soni + 1 (teng coinda bir xil o'rin); coin yo'q yoki doirada emas — null */
async function orinim(doira: Doira, h: Hudud, ball: number) {
  const f = doiraFiltri(doira, h);
  if (!f || ball <= 0) return null;
  return (await prisma.user.count({ where: { ...f, ball: { gt: ball } } })) + 1;
}

const ah =
  (fn: (req: Request, res: Response) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);

ballRouter.use(requireUser);

/** "Darajam" sahifasi: ball, daraja, streak, oxirgi 7 kun, o'rin, promokod, tarix */
ballRouter.get(
  '/men',
  ah(async (req, res) => {
    const men = (req as any).userId as number;
    const u = await prisma.user.findUnique({ where: { id: men }, select: { id: true, firstName: true, ball: true, createdAt: true, viloyat: true, tuman: true } });
    if (!u) return res.status(404).json({ error: 'Foydalanuvchi topilmadi' });

    const haftaOldin = new Date(Date.now() - 7 * 86400_000);
    const ikkiHafta = new Date(Date.now() - 14 * 86400_000);
    // Hudud bo'yicha o'rin (2026-11-30, @Hisobchi: "foydalanuvchi O'zbekiston bo'yicha va viloyat, tumanidagi
    // o'rinlarini aks ettiradigan bo'lishi kerak"; 2026-12-01 — Dunyo ham) — doirada bo'lmasa null
    const h = { viloyat: u.viloyat, tuman: u.tuman };
    const [dunyo, uzb, vil, tum] = await Promise.all(
      (['dunyo', 'uzb', 'viloyat', 'tuman'] as const).map((d) => orinim(d, h, u.ball))
    );
    const [yetti, promoKod, jami, tasdiqlangan, soNggi, kunlar] = await Promise.all([
      prisma.ballTarix.aggregate({ where: { userId: men, vaqt: { gte: haftaOldin } }, _sum: { miqdor: true } }),
      promoKodi(men),
      prisma.promoTaklif.count({ where: { egasiId: men } }),
      prisma.promoTaklif.count({ where: { egasiId: men, holat: 'tasdiqlangan' } }),
      prisma.ballTarix.findMany({
        where: { userId: men, vaqt: { gte: ikkiHafta } },
        orderBy: { vaqt: 'desc' },
        select: { sabab: true, miqdor: true, vaqt: true },
      }),
      streak(men),
    ]);

    // Tarix kun va sabab bo'yicha jamlanadi: har savol uchun alohida "+1" qatori ko'rinmasin
    const guruh = new Map<string, { kun: string; sabab: string; miqdor: number; soni: number }>();
    for (const r of soNggi) {
      const k = kun(r.vaqt) + '|' + r.sabab;
      const g = guruh.get(k) || { kun: kun(r.vaqt), sabab: r.sabab, miqdor: 0, soni: 0 };
      g.miqdor += r.miqdor;
      g.soni++;
      guruh.set(k, g);
    }

    // Pilot sharti (2000 coin + barcha savolga to'g'ri javob) — faqat 2000 dan oshganda hisoblanadi
    let pilot: { togri: number; jami: number } | null = null;
    if (u.ball >= DARAJALAR[DARAJALAR.length - 1].dan) {
      const idlar = (await nashrSavollari()).map((q) => q.id);
      pilot = { togri: await togriYechilgan(men, idlar), jami: idlar.length };
    }
    res.json({
      id: u.id,
      ism: u.firstName,
      qoshilgan: u.createdAt,
      ball: u.ball,
      daraja: daraja(u.ball, !pilot || pilot.togri >= pilot.jami),
      pilot,
      streak: kunlar,
      oxirgi7: yetti._sum.miqdor ?? 0,
      // orin — dunyo bo'yicha (eski ilovalar shuni ko'rsatadi)
      orin: dunyo,
      orinlar: { dunyo, uzb, viloyat: vil, tuman: tum },
      hudud: { viloyat: u.viloyat, tuman: u.tuman },
      promoKod,
      taklif: { jami, tasdiqlangan },
      qiymatlar: BALL,
      tarix: [...guruh.values()].slice(0, 30),
    });
  })
);

/**
 * Real imtihondan o'tdi: { savollar: [id...] } — imtihondagi savollar.
 * Server o'zi tekshiradi: hammasiga oxirgi 3 soatda javob berilgan va xato 3 tadan kam.
 * Kuniga ko'pi bilan KUNLIK_IMTIHON marta.
 */
ballRouter.post(
  '/imtihon',
  ah(async (req, res) => {
    const men = (req as any).userId as number;
    // 2026-11: haqiqiy imtihonda coin berilmaydi (o'quvchini chalg'itmaslik uchun) — eski ilovalar uchun endpoint qoladi
    if (!req.body?.majburiy) return res.json({ ok: false, sabab: 'Imtihonda coin berilmaydi', ball: 0 });
    const idlar = [...new Set((Array.isArray(req.body?.savollar) ? req.body.savollar : []).map(Number).filter((x: number) => x > 0))] as number[];
    if (idlar.length < 20) return res.json({ ok: false });
    const javoblar = await prisma.userAnswer.findMany({
      where: { userId: men, questionId: { in: idlar }, answeredAt: { gte: new Date(Date.now() - 3 * 3600_000) } },
      orderBy: { answeredAt: 'desc' },
      select: { questionId: true, isCorrect: true },
    });
    const oxirgi = new Map<number, boolean>();
    for (const a of javoblar) if (!oxirgi.has(a.questionId)) oxirgi.set(a.questionId, a.isCorrect);
    const xato = [...oxirgi.values()].filter((x) => !x).length;
    if (oxirgi.size < idlar.length || xato >= 3) return res.json({ ok: false });
    const n = await bugungiSoni(men, 'imtihon');
    if (n >= KUNLIK_IMTIHON) return res.json({ ok: false, sabab: 'kunlik chegara' });
    const ok = await ballQosh(men, 'imtihon', BALL.imtihon, `imtihon:${kun()}:${n + 1}`);
    res.json({ ok, ball: ok ? BALL.imtihon : 0 });
  })
);

/** Savolning video sharhi oxirigacha ko'rildi: { questionId } — shablon to'liq ko'rilsa +20 */
ballRouter.post(
  '/sharh',
  ah(async (req, res) => {
    const men = (req as any).userId as number;
    const id = Number(req.body?.questionId);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Savol noto‘g‘ri' });
    // 2026-12-01: Silver tarifi yo'qlar video sharhning 20 soniyalik namunasini ko'radi — u "ko'rildi" hisoblanmaydi
    // (1-bilet videolari hammaga to'liq ochiq — ular hisoblanadi)
    const q = await prisma.question.findUnique({ where: { id }, select: { shablon: true } });
    if (q && q.shablon !== 1 && (await tarifDarajasi(men)).daraja < IMKONIYAT_DARAJA.video) {
      return res.json({ ok: false, sabab: 'namuna' });
    }
    res.json(await sharhKorildi(men, id));
  })
);

/** Guvohnomasini "Autostart ilovasidan foydalanib oldim" deb belgilaganlar soni — reyting tepasida hamma uchun */
const guvohnomaSoni = keshla(60_000, () => prisma.user.count({ where: { autostartBilan: { not: null } } }));

/**
 * Coin reytingi doira bo'yicha: ?doira=dunyo | uzb | viloyat | tuman. Sahifalab: ?dan=0&soni=50 (2026-12-01,
 * @Hisobchi: "200 kishidan ko'pi ko'rinmayapti" — endi hamma ko'rinadi, "Yana ko'rsatish" bilan).
 * O'rin — "mendan ko'p coin yig'ganlar soni + 1" (teng coinda bir xil o'rin), Profildagi "Reyting o'rni" bilan bir xil.
 * r — avatar rangi (0–7), foydalanuvchi id'si ochilmaydi.
 */
ballRouter.get(
  '/reyting',
  ah(async (req, res) => {
    const men = (req as any).userId as number;
    const u = await prisma.user.findUnique({ where: { id: men }, select: { ball: true, viloyat: true, tuman: true } });
    if (!u) return res.status(404).json({ error: 'Foydalanuvchi topilmadi' });
    const q = String(req.query.doira || '');
    // Eski ilova doira yubormasa (yoki 'uzb') — O'zbekiston
    const doira: Doira = q === 'dunyo' || q === 'viloyat' || q === 'tuman' ? q : 'uzb';
    const hudud = { viloyat: u.viloyat, tuman: u.tuman };
    const dan = Math.max(0, Math.min(100_000, Math.floor(Number(req.query.dan) || 0)));
    const soni = Math.max(10, Math.min(100, Math.floor(Number(req.query.soni) || 50)));
    const filtr = doiraFiltri(doira, hudud);
    if (!filtr) {
      // Hudud tanlanmagan (viloyat/tuman) yoki chet eldagi foydalanuvchi O'zbekiston reytingida
      const chetda = doira === 'uzb' && u.viloyat === CHET_EL;
      return res.json({ doira, hudud, hududYoq: !chetda, chetda, top: [], men: { orin: null, ball: u.ball }, jami: 0, keyingi: false });
    }
    const [top, orin, jami] = await Promise.all([
      prisma.user.findMany({
        where: { ball: { gt: 0 }, ...filtr },
        orderBy: [{ ball: 'desc' }, { id: 'asc' }],
        skip: dan,
        take: soni,
        select: { id: true, firstName: true, ball: true, avatarUrl: true, autostartBilan: true },
      }),
      orinim(doira, hudud, u.ball),
      prisma.user.count({ where: { ball: { gt: 0 }, ...filtr } }),
    ]);
    const gvJami = await guvohnomaSoni().catch(() => 0);
    // Sahifaning birinchisi oldingi sahifadagilar bilan teng coinli bo'lishi mumkin — uning o'rni sanab topiladi
    let joriy = top.length ? (await prisma.user.count({ where: { ...filtr, ball: { gt: top[0].ball } } })) + 1 : 0;
    res.json({
      doira,
      hudud,
      jami,
      dan,
      gvJami,
      keyingi: dan + top.length < jami,
      men: { orin, ball: u.ball },
      top: top.map((x, i) => {
        if (i > 0 && x.ball !== top[i - 1].ball) joriy = dan + i + 1; // teng coinda — bir xil o'rin
        // gv — haydovchilik guvohnomasini Autostart ilovasidan foydalanib olgan (2026-12-10, @Hisobchi #50)
        return { orin: joriy, ism: x.firstName, ball: x.ball, men: x.id === men, r: x.id % 8, av: x.avatarUrl || null, gv: !!x.autostartBilan };
      }),
    });
  })
);

/* ── Do'stni telefon raqami bilan taklif qilish (2026-11-30): shu raqam bilan ro'yxatdan o'tilsa — +coin ── */
const TAKLIF_RAQAM_MAX = 20;

ballRouter.get(
  '/taklif-raqamlar',
  ah(async (req, res) => {
    const men = (req as any).userId as number;
    const royxat = await prisma.taklifRaqam.findMany({ where: { egasiId: men }, orderBy: { createdAt: 'desc' } });
    const users = royxat.length
      ? await prisma.user.findMany({ where: { phone: { in: royxat.map((x) => x.phone) } }, select: { phone: true, taklifQiluvchiId: true } })
      : [];
    const egasi = new Map(users.map((x) => [x.phone!, x]));
    res.json({
      max: TAKLIF_RAQAM_MAX,
      raqamlar: royxat.map((x) => {
        const u = egasi.get(x.phone);
        // otdi — men taklif qilganim bilan ro'yxatdan o'tdi; boshqa — o'zi yoki boshqa birov orqali; kutilmoqda
        return { id: x.id, phone: x.phone, holat: !u ? 'kutilmoqda' : u.taklifQiluvchiId === men ? 'otdi' : 'boshqa' };
      }),
    });
  })
);

ballRouter.post(
  '/taklif-raqam',
  ah(async (req, res) => {
    const men = (req as any).userId as number;
    const phone = telefonNorm(req.body?.phone);
    if (!phone) return res.status(400).json({ error: 'Telefon raqami noto‘g‘ri. Namuna: +998 90 123 45 67' });
    const [meniki, royxatda, soni] = await Promise.all([
      prisma.user.findUnique({ where: { id: men }, select: { phone: true } }),
      prisma.user.findUnique({ where: { phone }, select: { id: true } }),
      prisma.taklifRaqam.count({ where: { egasiId: men } }),
    ]);
    if (meniki?.phone === phone) return res.status(400).json({ error: 'Bu sizning raqamingiz' });
    if (royxatda) return res.status(409).json({ error: 'Bu raqam allaqachon ro‘yxatdan o‘tgan' });
    if (soni >= TAKLIF_RAQAM_MAX) return res.status(400).json({ error: `Ko‘pi bilan ${TAKLIF_RAQAM_MAX} ta raqam` });
    const r = await prisma.taklifRaqam.upsert({
      where: { egasiId_phone: { egasiId: men, phone } },
      update: {},
      create: { egasiId: men, phone },
    });
    res.json({ id: r.id, phone: r.phone, holat: 'kutilmoqda' });
  })
);

ballRouter.delete(
  '/taklif-raqam/:id',
  ah(async (req, res) => {
    const men = (req as any).userId as number;
    const r = await prisma.taklifRaqam.deleteMany({ where: { id: Number(req.params.id), egasiId: men } });
    res.json({ ok: r.count > 0 });
  })
);

/** Amaliy mashg'ulot videosi oxirigacha ko'rildi: { lessonId } — har dars uchun bir marta */
ballRouter.post(
  '/video',
  ah(async (req, res) => {
    const men = (req as any).userId as number;
    const id = Number(req.body?.lessonId);
    const dars = Number.isInteger(id) ? await prisma.lesson.findUnique({ where: { id }, select: { id: true } }) : null;
    if (!dars) return res.status(404).json({ error: 'Dars topilmadi' });
    // 2026-11-30: Premium bo'lmaganlar qisqa namunani (20 s) ko'radi — uni oxirigacha ko'rish coin bermaydi
    if ((await tarifDarajasi(men)).daraja < IMKONIYAT_DARAJA.avtodrom) return res.json({ ok: false, sabab: 'namuna', ball: 0 });
    const ok = await ballQosh(men, 'video', BALL.video, `video:${id}`);
    res.json({ ok, ball: ok ? BALL.video : 0 });
  })
);
