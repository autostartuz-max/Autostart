import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../prisma';
import { requireUser } from '../auth';
import { telegramgaYubor } from '../notify';
import { pushSozlangan, pushYubor } from '../push';
import {
  TARIFLAR, IMKONIYAT_DARAJA, TOLOV_KONTAKT, tarifTop, tarifDarajasi, mediaKalit, ilovaMatnlari, matnlarBirlashtir, STANDART_MATNLAR,
  variantNarx, variantNomi, sorovKodi, sorovTahlil, telefonNorm, bepulPremiumRaqamlar, tarifniYoq,
} from '../tarif';
import {
  foydalanuvchiTizimlari, tolovKodi, tolovUrl, tolovJson, tolovSozlama, fiskalYoqilgan, paymeYoqilgan, clickYoqilgan, type Tizim,
} from '../tolov';

/** Kelgan raqamlar ro'yxati → normallashgan, takrorsiz, o'zinikisiz (ko'pi bilan `max` ta) */
function telefonlar(raw: unknown, ozi: string | null, max: number): string[] {
  const r = (Array.isArray(raw) ? raw : []).map(telefonNorm).filter((x): x is string => !!x && x !== ozi);
  return [...new Set(r)].slice(0, max);
}

/** So'rov yozuvi mijozga: `tarif` — sof kod (eski ilovalar shuni kutadi), muddat va do'stlar alohida */
const sorovJson = <T extends { tarif: string }>(s: T) => {
  const v = sorovTahlil(s.tarif);
  return { ...s, tarif: v.kod, oy: v.oy, dostlar: v.dostlar };
};

/** Tariflar: /api/tarif (foydalanuvchi), /api/admin/tarif (admin — index.ts da requireAdmin) */
export const tarifRouter = Router();
export const tarifAdminRouter = Router();

const ah =
  (fn: (req: Request, res: Response) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
const narxMatn = (n: number) => n.toLocaleString('ru-RU').replace(/ /g, ' ') + ' so‘m';

tarifRouter.use(requireUser);

/** Tariflar ro'yxati, joriy tarif, media kaliti va kutilayotgan so'rov */
tarifRouter.get(
  '/',
  ah(async (req, res) => {
    const userId = (req as any).userId as number;
    const [{ daraja, joriy }, sorov, tolovTizimlari] = await Promise.all([
      tarifDarajasi(userId),
      prisma.tarifSorov.findFirst({ where: { userId, holat: 'yangi' }, orderBy: { createdAt: 'desc' }, select: { tarif: true, createdAt: true } }),
      foydalanuvchiTizimlari(userId),
    ]);
    res.json({
      tariflar: TARIFLAR,
      imkoniyatDaraja: IMKONIYAT_DARAJA,
      joriy: joriy ? { kod: joriy.kod, nom: joriy.nom, tugaydi: joriy.tugaydi, doimiy: !!joriy.doimiy } : null,
      daraja,
      kalit: mediaKalit(userId, daraja),
      sorov: sorov ? sorovJson(sorov) : null,
      kontakt: TOLOV_KONTAKT,
      // Onlayn to'lov usullari (sozlanganlari; sinovdagisi faqat adminga) — bo'sh bo'lsa faqat call-markaz orqali
      tolovTizimlari,
    });
  })
);

/**
 * Onlayn to'lov (Payme / Click, 2026-12-11): buyurtma yaratib, to'lov sahifasi manzilini beradi.
 * { tarif, oy?: 1 | 3, dostlar?, dostTelefonlar?, tizim: 'payme' | 'click', ilova?: boolean }.
 * Summa shu yerda qotiriladi; to'lov tasdiqlangach tarif avtomatik yoqiladi (../tolov.ts).
 */
tarifRouter.post(
  '/tolov',
  ah(async (req, res) => {
    const userId = (req as any).userId as number;
    const tizim = String(req.body?.tizim || '') as Tizim;
    if (!(await foydalanuvchiTizimlari(userId)).includes(tizim)) return res.status(400).json({ error: 'Bu to‘lov usuli hozircha ishlamaydi' });
    const t = tarifTop(String(req.body?.tarif || ''));
    if (!t) return res.status(400).json({ error: 'Tarif topilmadi' });
    const oy = Number(req.body?.oy) === 3 ? 3 : 1;
    const dostlar = !!req.body?.dostlar && !!t.dostlar;
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { phone: true } });
    if (!u) return res.status(401).json({ error: 'Qayta kiring' });
    const dostTelefonlar = dostlar ? telefonlar(req.body?.dostTelefonlar, u.phone ?? null, t.dostlar!.odam - 1) : [];
    const tarif = sorovKodi(t.kod, oy, dostlar);
    const summa = variantNarx(t, oy, dostlar);
    const manba = req.body?.ilova ? 'ilova' : 'sayt';
    const soatOldin = new Date(Date.now() - 3600_000);
    // Bir xil va hali to'lov boshlanmagan buyurtma (1 soat ichida) qayta ishlatiladi — tugmani qayta bosish yangisini ochmaydi
    const bor = await prisma.tolov.findFirst({
      where: { userId, tizim, tarif, summa, manba, holat: 'kutilmoqda', createdAt: { gt: soatOldin }, tranzaksiyalar: { none: {} } },
      orderBy: { id: 'desc' },
    });
    let tolov = bor && bor.dostTelefonlar.join() === dostTelefonlar.join() ? bor : null;
    if (!tolov) {
      if ((await prisma.tolov.count({ where: { userId, createdAt: { gt: soatOldin } } })) >= 15) {
        return res.status(429).json({ error: 'Juda ko‘p urinish. Birozdan keyin qayta urinib ko‘ring.' });
      }
      tolov = await prisma.tolov.create({ data: { userId, tizim, tarif, summa, dostTelefonlar, manba } });
    }
    res.json({ ...tolovJson(tolov), kod: tolovKodi(tolov.id), url: tolovUrl(tolov) });
  })
);

/** O'z buyurtmasi holati (ilova to'lovdan qaytganda tekshiradi) */
tarifRouter.get(
  '/tolov/:id',
  ah(async (req, res) => {
    const userId = (req as any).userId as number;
    const id = Number(req.params.id);
    const t = Number.isSafeInteger(id) && id > 0 ? await prisma.tolov.findFirst({ where: { id, userId } }) : null;
    if (!t) return res.status(404).json({ error: 'To‘lov topilmadi' });
    res.json({ ...tolovJson(t), kod: tolovKodi(t.id) });
  })
);

/** "Sotib olish": so'rov qoldiriladi, admin to'lovni qabul qilib tarifni yoqadi.
 *  { tarif, oy?: 1 | 3, dostlar?: boolean, dostTelefonlar?: string[] } — eski ilovalar faqat { tarif } yuboradi.
 *  2026-11-30 (@Hisobchi: "operatorga bog'lanish mushkul"): Do'stlar tarifida do'stlar raqamlari ilovada yoziladi. */
tarifRouter.post(
  '/sorov',
  ah(async (req, res) => {
    const userId = (req as any).userId as number;
    const t = tarifTop(String(req.body?.tarif || ''));
    if (!t) return res.status(400).json({ error: 'Tarif topilmadi' });
    const oy = Number(req.body?.oy) === 3 ? 3 : 1;
    const dostlar = !!req.body?.dostlar && !!t.dostlar;
    const kodi = sorovKodi(t.kod, oy, dostlar);
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { firstName: true, phone: true, email: true } });
    const dostTelefonlar = dostlar ? telefonlar(req.body?.dostTelefonlar, u?.phone ?? null, t.dostlar!.odam - 1) : [];
    // Bir kunda bir xil variantga takroriy so'rov yozilmaydi — raqamlar o'zgargan bo'lsa yangilanadi
    const bor = await prisma.tarifSorov.findFirst({ where: { userId, tarif: kodi, holat: 'yangi', createdAt: { gt: new Date(Date.now() - 86400_000) } } });
    if (bor) {
      if (dostTelefonlar.length) await prisma.tarifSorov.update({ where: { id: bor.id }, data: { dostTelefonlar } });
    } else {
      await prisma.tarifSorov.create({ data: { userId, tarif: kodi, dostTelefonlar } });
      telegramgaYubor(
        `\u{1F4B3} <b>Tarif so'rovi: ${esc(variantNomi(t, oy, dostlar))}</b> — ${narxMatn(variantNarx(t, oy, dostlar))}\n\n` +
          `\u{1F464} ${esc(u?.firstName || '')} (ID ${userId})\n` +
          (u?.phone ? `\u{1F4DE} ${esc(u.phone)}\n` : '') + (u?.email ? `✉️ ${esc(u.email)}\n` : '') +
          (dostlar
            ? dostTelefonlar.length
              ? `\n\u{1F465} Do‘stlar: ${dostTelefonlar.map(esc).join(', ')} — admin panelda birga yoqiladi.\n`
              : `\n\u{1F465} Do‘stlar tarifi: raqamlar yozilmagan — so‘rang, admin panelda birga yoqiladi.\n`
            : '') +
          '\nTo‘lovdan keyin: <a href="https://autostart.uz/tariflar/boshqaruv">admin panelda yoqing</a>'
      ).catch(() => { /* xabarnoma muhim emas */ });
    }
    res.json({ ok: true, kontakt: TOLOV_KONTAKT, dostTelefonlar });
  })
);

/**
 * To'lovlarim (2026-11-30, @Hisobchi: "To'lovlarim deb bo'lim ochib, amalga oshirilgan to'lovlarni ko'rish"):
 * foydalanuvchining obunalari (to'langan summa, muddat) va hali qabul qilinmagan so'rovlari.
 */
tarifRouter.get(
  '/tolovlar',
  ah(async (req, res) => {
    const userId = (req as any).userId as number;
    const [obunalar, sorovlar, h] = await Promise.all([
      prisma.obuna.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 60 }),
      prisma.tarifSorov.findMany({ where: { userId, holat: 'yangi' }, orderBy: { createdAt: 'desc' }, take: 10 }),
      tarifDarajasi(userId),
    ]);
    const hozir = new Date();
    res.json({
      tolovlar: obunalar.map((o) => ({
        id: o.id,
        tarif: o.tarif,
        nom: tarifTop(o.tarif)?.nom || o.tarif,
        boshlandi: o.boshlandi,
        tugaydi: o.tugaydi,
        narx: o.narx,
        faol: o.tugaydi > hozir && o.boshlandi <= hozir,
        // Do'stlar tarifida do'stga yoqilgan obuna — to'lovni boshqa odam qilgan
        dostHisobidan: o.narx === 0 && /to‘lovchi ID \d+/.test(o.izoh),
        dostlar: /^Do‘stlar tarifi/.test(o.izoh),
      })),
      kutilmoqda: sorovlar.map((s) => {
        const v = sorovTahlil(s.tarif);
        const t = tarifTop(v.kod);
        return {
          id: s.id,
          nom: t ? variantNomi(t, v.oy, v.dostlar) : v.kod,
          narx: t ? variantNarx(t, v.oy || 1, v.dostlar) : 0,
          sana: s.createdAt,
          dostTelefonlar: s.dostTelefonlar,
        };
      }),
      ustoz: h.ustoz,
    });
  })
);

/** Ilova matnlari: bayram tabriklari, eslatmalar, reklama (har kim o'qiydi) */
tarifRouter.get('/matnlar', ah(async (_req, res) => res.json(await ilovaMatnlari())));

/* ───────────── Admin ───────────── */

tarifAdminRouter.get(
  '/',
  ah(async (_req, res) => {
    const userSel = { select: { id: true, firstName: true, phone: true, email: true } };
    const [sorovlar, obunalar, faolSoni, kutilayotgan, tolovlar] = await Promise.all([
      prisma.tarifSorov.findMany({ orderBy: { createdAt: 'desc' }, take: 200, include: { user: userSel } }),
      prisma.obuna.findMany({ orderBy: { createdAt: 'desc' }, take: 300, include: { user: userSel } }),
      prisma.obuna.groupBy({ by: ['tarif'], where: { tugaydi: { gt: new Date() } }, _count: { _all: true } }),
      prisma.kutilayotganObuna.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
      // Onlayn to'lovlar (Payme / Click): faqat to'lov boshlangan yoki yakunlanganlari — tugmani bosib qaytganlar emas
      prisma.tolov.findMany({
        where: { OR: [{ holat: { not: 'kutilmoqda' } }, { tranzaksiyalar: { some: {} } }] },
        orderBy: { createdAt: 'desc' },
        take: 200,
        include: {
          user: userSel,
          tranzaksiyalar: { orderBy: { id: 'asc' }, select: { id: true, tashqiId: true, holat: true, yaratildi: true, otkazildi: true, bekorVaqti: true, sabab: true } },
        },
      }),
    ]);
    const s = tolovSozlama();
    // So'rovdagi do'stlar raqamlari: qaysi biri ro'yxatdan o'tgan (admin formasi o'zi tanlaydi)
    const raqamlar = [...new Set(sorovlar.flatMap((s) => s.dostTelefonlar))];
    const egalar = raqamlar.length
      ? await prisma.user.findMany({ where: { phone: { in: raqamlar } }, select: { id: true, firstName: true, phone: true } })
      : [];
    const egasi = new Map(egalar.map((u) => [u.phone!, u]));
    res.json({
      tariflar: TARIFLAR,
      sorovlar: sorovlar.map((s) => ({
        ...sorovJson(s),
        dostlar2: s.dostTelefonlar.map((phone) => ({ phone, user: egasi.get(phone) ?? null })),
      })),
      obunalar,
      faol: Object.fromEntries(faolSoni.map((f) => [f.tarif, f._count._all])),
      kutilayotgan,
      tolovlar: tolovlar.map((t) => ({ ...tolovJson(t), user: t.user, dostTelefonlar: t.dostTelefonlar, tranzaksiyalar: t.tranzaksiyalar })),
      // Sozlama holati (kalitlarning o'zi berilmaydi) va kabinetlarga yoziladigan manzillar
      tolovSozlama: {
        payme: { yoqilgan: paymeYoqilgan(), test: s.payme.test, hisob: s.payme.hisob, manzil: `${s.sayt}/api/tolov/payme` },
        click: {
          yoqilgan: clickYoqilgan(), test: s.click.test, fiskal: !!s.click.merchantUserId,
          prepare: `${s.sayt}/api/tolov/click/prepare`, complete: `${s.sayt}/api/tolov/click/complete`,
        },
        fiskal: fiskalYoqilgan(), mxik: s.fiskal.mxik, qadoq: s.fiskal.qadoq, qqs: s.fiskal.qqs,
      },
    });
  })
);

/**
 * Foydalanuvchi qidiruvi — tarif yoqish va Do'stlar tarifi uchun (ism, telefon, pochta yoki ID).
 * /api/admin/users faqat Owner'ga ochiq — Admin ham tarif yoqa olishi uchun shu yerda alohida, kam maydon bilan.
 */
tarifAdminRouter.get(
  '/foydalanuvchilar',
  ah(async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 100);
    if (q.length < 2) return res.json({ users: [] });
    const variantlar = /['ʻʼ’‘`]/.test(q) ? ["'", 'ʻ', 'ʼ', '’', '‘', '`'].map((t) => q.replace(/['ʻʼ’‘`]/g, t)) : [q];
    const OR: any[] = variantlar.flatMap((v) => [
      { firstName: { contains: v, mode: 'insensitive' as const } },
      { email: { contains: v, mode: 'insensitive' as const } },
    ]);
    const raqam = q.replace(/\D/g, '');
    if (raqam.length >= 2) OR.push({ phone: { contains: raqam } });
    if (/^\d{1,9}$/.test(q)) OR.push({ id: Number(q) });
    const users = await prisma.user.findMany({
      where: { OR }, select: { id: true, firstName: true, phone: true, email: true }, orderBy: { id: 'desc' }, take: 12,
    });
    res.json({ users });
  })
);

/**
 * Tarifni yoqish: { userId, tarif, oy?, narx?, izoh?, sorovId?, dostlar?, dostlarId?: number[], dostTelefonlar?: string[] }.
 * Faol tarif bo'lsa — uning oxiridan davom etadi. Do'stlar tarifi (Premium): to'lovchi + 2 tagacha do'st,
 * hammasiga bir xil muddat; summa to'lovchining obunasiga yoziladi, do'stlarniki 0 (izohda to'lovchi).
 * Do'stlar ID bilan (admin qidirib tanlagan) yoki telefon bilan (to'lovchi ilovada yozgan — so'rovdan) keladi:
 * ro'yxatdan o'tgan raqamga darhol, o'tmaganiga — KutilayotganObuna (shu raqam bilan ro'yxatdan o'tganda yoqiladi).
 */
tarifAdminRouter.post(
  '/yoq',
  ah(async (req, res) => {
    const b = req.body || {};
    const userId = Number(b.userId);
    const t = tarifTop(String(b.tarif || ''));
    if (!userId || !t) return res.status(400).json({ error: 'Foydalanuvchi yoki tarif noto‘g‘ri' });
    const oy = Math.min(24, Math.max(1, Math.trunc(Number(b.oy) || 1)));
    const dostlar = !!b.dostlar && !!t.dostlar;
    const tolovchi = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, phone: true } });
    if (!tolovchi) return res.status(404).json({ error: 'Foydalanuvchi topilmadi' });
    const kelgan: number[] = (Array.isArray(b.dostlarId) ? (b.dostlarId as unknown[]) : []).map((x) => Number(x));
    let dostIdlar: number[] = dostlar
      ? [...new Set(kelgan)].filter((x) => Number.isInteger(x) && x > 0 && x !== userId)
      : [];
    // Telefon raqamlari: admin yozgani, bo'lmasa so'rovdagi (to'lovchi ilovada yozgan)
    let raqamlar: string[] = [];
    if (dostlar) {
      const sorov = b.sorovId ? await prisma.tarifSorov.findUnique({ where: { id: Number(b.sorovId) }, select: { dostTelefonlar: true } }) : null;
      raqamlar = telefonlar(Array.isArray(b.dostTelefonlar) ? b.dostTelefonlar : sorov?.dostTelefonlar, tolovchi.phone, 10);
    }
    const raqamEgalari = raqamlar.length
      ? await prisma.user.findMany({ where: { phone: { in: raqamlar } }, select: { id: true, phone: true } })
      : [];
    for (const u of raqamEgalari) if (u.id !== userId && !dostIdlar.includes(u.id)) dostIdlar.push(u.id);
    dostIdlar = dostIdlar.filter((x) => x !== userId);
    const kutadigan = raqamlar.filter((r) => !raqamEgalari.some((u) => u.phone === r));
    if (dostlar && dostIdlar.length + kutadigan.length > t.dostlar!.odam - 1) {
      return res.status(400).json({ error: `Do‘stlar tarifi ${t.dostlar!.odam} kishigacha (to‘lovchi + ${t.dostlar!.odam - 1})` });
    }
    const bor = await prisma.user.findMany({ where: { id: { in: dostIdlar } }, select: { id: true } });
    if (bor.length !== dostIdlar.length) return res.status(404).json({ error: 'Do‘stlardan biri topilmadi' });
    // To'langan summa: admin kiritgani, bo'lmasa variant narxi (1 oy, 3 oy chegirmali, do'stlar)
    const narx = b.narx != null && Number.isFinite(Number(b.narx)) ? Math.max(0, Math.trunc(Number(b.narx))) : variantNarx(t, oy, dostlar);
    const adminIzoh = String(b.izoh || '').trim().slice(0, 200);

    const ob = await prisma.$transaction(async (tx) => {
      const { asosiy } = await tarifniYoq(tx, { userId, t, oy, dostlar, narx, dostIdlar, kutadigan, izoh: adminIzoh });
      if (b.sorovId) await tx.tarifSorov.updateMany({ where: { id: Number(b.sorovId) }, data: { holat: 'bajarildi' } });
      else await tx.tarifSorov.updateMany({ where: { userId, tarif: { startsWith: t.kod }, holat: 'yangi' }, data: { holat: 'bajarildi' } });
      return asosiy;
    });
    res.json({ ...ob, dostlarSoni: dostIdlar.length, kutilmoqda: kutadigan });
  })
);

/** Kutilayotgan do'st obunasini bekor qilish (noto'g'ri raqam yozilgan bo'lsa) */
tarifAdminRouter.delete(
  '/kutilayotgan/:id',
  ah(async (req, res) => {
    const r = await prisma.kutilayotganObuna.deleteMany({ where: { id: Number(req.params.id) } });
    res.json({ ok: r.count > 0 });
  })
);

/* ── Push-xabarnoma (2026-11-30, @Hisobchi: chegirmalar va yangi testlar haqida) ── */
tarifAdminRouter.get(
  '/xabarnoma',
  ah(async (_req, res) => {
    const [qurilmalar, odamlar] = await Promise.all([
      prisma.pushToken.count(),
      prisma.pushToken.groupBy({ by: ['userId'], _count: { _all: true } }).then((r) => r.length),
    ]);
    res.json({ sozlangan: pushSozlangan(), qurilmalar, odamlar });
  })
);

/** { sarlavha, matn, link?, kimga: 'hamma' | 'tarifsiz' | 'tarifli' } */
tarifAdminRouter.post(
  '/xabarnoma',
  ah(async (req, res) => {
    const sarlavha = String(req.body?.sarlavha || '').trim().slice(0, 80);
    const matn = String(req.body?.matn || '').trim().slice(0, 300);
    const link = typeof req.body?.link === 'string' && /^\/[a-z0-9/_?=&-]*$/i.test(req.body.link) ? req.body.link : undefined;
    const kimga = ['tarifsiz', 'tarifli'].includes(req.body?.kimga) ? req.body.kimga : 'hamma';
    if (!sarlavha || !matn) return res.status(400).json({ error: 'Sarlavha va matnni yozing' });
    if (!pushSozlangan()) return res.status(400).json({ error: 'Push sozlanmagan: serverga Firebase service account kaliti qo‘yilmagan' });
    let userIdlar: number[] | null = null;
    if (kimga !== 'hamma') {
      const [faol, ustozlar, tokenEgalari] = await Promise.all([
        prisma.obuna.findMany({ where: { tugaydi: { gt: new Date() } }, select: { userId: true }, distinct: ['userId'] }),
        bepulPremiumRaqamlar().then((s) => (s.size ? prisma.user.findMany({ where: { phone: { in: [...s] } }, select: { id: true } }) : [])),
        prisma.pushToken.findMany({ select: { userId: true }, distinct: ['userId'] }),
      ]);
      const tarifli = new Set([...faol.map((x) => x.userId), ...ustozlar.map((x) => x.id)]);
      userIdlar = tokenEgalari.map((x) => x.userId).filter((id) => (kimga === 'tarifli' ? tarifli.has(id) : !tarifli.has(id)));
    }
    res.json(await pushYubor({ sarlavha, matn, link }, userIdlar));
  })
);

/* ── Ustozlar: bepul doimiy Premium (2026-11-30, @Hisobchi) ── */
tarifAdminRouter.get(
  '/ustozlar',
  ah(async (_req, res) => {
    const royxat = await prisma.bepulPremium.findMany({ orderBy: { createdAt: 'desc' } });
    const users = royxat.length
      ? await prisma.user.findMany({ where: { phone: { in: royxat.map((x) => x.phone) } }, select: { id: true, firstName: true, phone: true } })
      : [];
    const egasi = new Map(users.map((u) => [u.phone!, u]));
    res.json({ ustozlar: royxat.map((x) => ({ ...x, user: egasi.get(x.phone) ?? null })) });
  })
);

tarifAdminRouter.post(
  '/ustozlar',
  ah(async (req, res) => {
    const phone = telefonNorm(req.body?.phone);
    if (!phone) return res.status(400).json({ error: 'Telefon raqami noto‘g‘ri. Namuna: +998901234567' });
    const ism = String(req.body?.ism || '').trim().slice(0, 80);
    const r = await prisma.bepulPremium.upsert({ where: { phone }, update: { ism }, create: { phone, ism } });
    bepulPremiumRaqamlar.tozala();
    res.json(r);
  })
);

tarifAdminRouter.delete(
  '/ustozlar/:id',
  ah(async (req, res) => {
    const r = await prisma.bepulPremium.deleteMany({ where: { id: Number(req.params.id) } });
    bepulPremiumRaqamlar.tozala();
    res.json({ ok: r.count > 0 });
  })
);

/** Obunani bekor qilish (darhol tugatish) */
tarifAdminRouter.post(
  '/obuna/:id/bekor',
  ah(async (req, res) => {
    const r = await prisma.obuna.updateMany({ where: { id: Number(req.params.id) }, data: { tugaydi: new Date() } });
    res.json({ ok: r.count > 0 });
  })
);

/** So'rov holati: yangi | bajarildi | bekor */
tarifAdminRouter.post(
  '/sorov/:id',
  ah(async (req, res) => {
    const holat = String(req.body?.holat || '');
    if (!['yangi', 'bajarildi', 'bekor'].includes(holat)) return res.status(400).json({ error: 'Holat noto‘g‘ri' });
    await prisma.tarifSorov.updateMany({ where: { id: Number(req.params.id) }, data: { holat } });
    res.json({ ok: true });
  })
);

/** Ilova matnlari (bayramlar, eslatmalar, reklama) */
tarifAdminRouter.get(
  '/matnlar',
  ah(async (_req, res) => {
    const r = await prisma.ilovaSozlama.findUnique({ where: { id: 1 } });
    res.json({ matnlar: matnlarBirlashtir(r?.data), standart: STANDART_MATNLAR, yangilangan: r?.updatedAt ?? null });
  })
);

tarifAdminRouter.put(
  '/matnlar',
  ah(async (req, res) => {
    const data = matnlarBirlashtir(req.body?.matnlar);
    const r = await prisma.ilovaSozlama.upsert({ where: { id: 1 }, create: { id: 1, data: data as any }, update: { data: data as any } });
    ilovaMatnlari.tozala();
    res.json({ matnlar: matnlarBirlashtir(r.data), yangilangan: r.updatedAt });
  })
);
