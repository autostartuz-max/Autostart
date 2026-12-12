import crypto from 'crypto';
import { Prisma, type Tolov, type TolovTranzaksiya } from '@prisma/client';
import { prisma } from './prisma';
import { JWT_SECRET } from './env';
import { telegramgaYubor } from './notify';
import { pushSozlangan, pushYubor } from './push';
import { tarifTop, sorovTahlil, variantNomi, tarifniYoq } from './tarif';

/**
 * Onlayn to'lov — Payme va Click (2026-12-11, egasi: "Payme va click orqali to'lov qabul qilishni qo'shish kerak").
 *
 * Oqim: foydalanuvchi tarifni tanlab "Payme/Click orqali to'lash"ni bosadi → buyurtma (Tolov) yaratiladi, summa
 * qotiriladi → to'lov sahifasiga o'tadi → to'lov tizimi serverimizni chaqiradi (routes/tolov.ts: Payme Merchant API,
 * Click SHOP API) → pul yechilgach tarif shu yerda avtomatik yoqiladi (admin "Yoqish" bilan bir xil, do'stlar ham)
 * → foydalanuvchi /tolov/<kod> sahifasiga qaytib natijani ko'radi.
 *
 * Sozlash — serverning apps/api/.env faylida. Kalit bo'lmasa o'sha tizim o'chiq: tugmasi chiqmaydi, chaqiruvlar rad etiladi.
 *   PAYME_MERCHANT_ID   — kassa ID (Payme Business → G'aznalar → menyu → "IDdan nusxa ko'chirish")
 *   PAYME_KEY           — kassa kaliti; PAYME_TEST_KEY — песочница kaliti; PAYME_TEST=1 — sinov rejimi (test.paycom.uz)
 *   PAYME_HISOB         — kassa sozlamasidagi account maydoni nomi (standart: order_id)
 *   CLICK_SERVICE_ID, CLICK_MERCHANT_ID, CLICK_SECRET_KEY — Click kabineti; CLICK_MERCHANT_USER_ID — fiskal chek (OFD) uchun;
 *     CLICK_TEST=1 — Click sinov bosqichida (xizmat hali yoqilmagan)
 *   Sinov rejimidagi tizim (PAYME_TEST=1 / CLICK_TEST=1) tugmasi FAQAT owner/admin'ga ko'rinadi — oddiy foydalanuvchi
 *   sinov sahifasiga tushib qolmasin (foydalanuvchiTizimlari).
 *   TOLOV_MXIK, TOLOV_QADOQ — xizmatning MXIK (IKPU, 17 raqam) va qadoq kodi (tasnif.soliq.uz); TOLOV_QQS — QQS foizi
 *     (standart 0); TOLOV_STIR — tashkilot STIR. MXIK yoki qadoq kodi bo'lmasa fiskal chek ma'lumoti yuborilmaydi.
 *   SAYT_URL            — qaytish manzili uchun (standart: https://autostart.uz)
 * Kabinetlarga yoziladigan manzillar: Payme — <sayt>/api/tolov/payme; Click — Prepare <sayt>/api/tolov/click/prepare,
 * Complete <sayt>/api/tolov/click/complete (admin panel → Tariflar → "Onlayn to'lovlar"da ko'rinadi).
 */

export type Tizim = 'payme' | 'click';
export const TIZIM_NOMI: Record<string, string> = { payme: 'Payme', click: 'Click' };

/** Buyurtma 24 soat amal qiladi: narx o'zgarsa eski summa bilan to'lanib qolmasin */
export const BUYURTMA_MUDDATI = 24 * 3600_000;
/** Payme: yaratilgan, lekin o'tkazilmagan tranzaksiya 12 soatdan keyin bekor (sabab 4) */
export const PAYME_TIMEOUT = 43_200_000;

/** Sozlamalar har chaqiruvda process.env dan o'qiladi (.env o'zgartirilgach — pm2 restart) */
export function tolovSozlama() {
  const e = process.env;
  const paymeTest = e.PAYME_TEST === '1';
  return {
    sayt: (e.SAYT_URL || 'https://autostart.uz').trim().replace(/\/+$/, ''),
    payme: {
      merchantId: (e.PAYME_MERCHANT_ID || '').trim(),
      kalit: ((paymeTest ? e.PAYME_TEST_KEY : e.PAYME_KEY) || '').trim(),
      test: paymeTest,
      hisob: (e.PAYME_HISOB || 'order_id').trim(),
    },
    click: {
      serviceId: (e.CLICK_SERVICE_ID || '').trim(),
      merchantId: (e.CLICK_MERCHANT_ID || '').trim(),
      kalit: (e.CLICK_SECRET_KEY || '').trim(),
      merchantUserId: (e.CLICK_MERCHANT_USER_ID || '').trim(),
      test: e.CLICK_TEST === '1',
    },
    fiskal: {
      mxik: (e.TOLOV_MXIK || '').replace(/\D/g, ''),
      qadoq: (e.TOLOV_QADOQ || '').trim(),
      qqs: Math.max(0, Math.min(100, Math.trunc(Number(e.TOLOV_QQS) || 0))),
      stir: (e.TOLOV_STIR || '311193593').replace(/\D/g, ''),
    },
  };
}
export const paymeYoqilgan = () => { const s = tolovSozlama().payme; return !!(s.merchantId && s.kalit); };
export const clickYoqilgan = () => { const s = tolovSozlama().click; return !!(s.serviceId && s.merchantId && s.kalit); };
export const yoqilganTizimlar = (): Tizim[] => [
  ...(paymeYoqilgan() ? (['payme'] as const) : []),
  ...(clickYoqilgan() ? (['click'] as const) : []),
];
/** Tizim sinov bosqichidami (Payme sandbox kaliti yoki Click xizmati hali yoqilmagan) */
export const sinovdami = (t: Tizim) => tolovSozlama()[t].test;
/**
 * Shu foydalanuvchiga ko'rsatiladigan to'lov usullari: sinovdagi tizim faqat owner/admin'ga (u bilan sinov o'tkaziladi),
 * qolganlarga — faqat jangovar rejimdagilar. Sinov yo'q bo'lsa bazaga murojaat qilinmaydi.
 */
export async function foydalanuvchiTizimlari(userId: number): Promise<Tizim[]> {
  const hammasi = yoqilganTizimlar();
  if (!hammasi.some(sinovdami)) return hammasi;
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  const admin = !!u && (u.role === 'owner' || u.role === 'admin');
  return hammasi.filter((t) => admin || !sinovdami(t));
}
/** Fiskal chek ma'lumoti (Payme detail, Click OFD) — MXIK 17 raqam va qadoq kodi berilgan bo'lsa */
export const fiskalYoqilgan = () => { const f = tolovSozlama().fiskal; return f.mxik.length === 17 && !!f.qadoq; };

/** Kalit/imzoni vaqt bo'yicha teng solishtirish (uzunligi farq qilsa ham) */
export function tengmi(a: string, b: string) {
  const h = (s: string) => crypto.createHash('sha256').update(s).digest();
  return crypto.timingSafeEqual(h(a), h(b));
}

/* ── Qaytish sahifasi kodi "<id>.<imzo>": kirmasdan ham (ilovadan to'lab, brauzerda qaytganda) holatni ko'rish uchun;
   imzo raqamni taxmin qilib boshqalarning buyurtmasini ko'rishga yo'l qo'ymaydi ── */
const imzo = (id: number) => crypto.createHmac('sha256', JWT_SECRET).update('tolov:' + id).digest('base64url').slice(0, 16);
export const tolovKodi = (id: number) => `${id}.${imzo(id)}`;
export function koddanId(kod: unknown): number | null {
  const m = /^(\d{1,10})\.([\w-]{16})$/.exec(String(kod ?? ''));
  if (!m) return null;
  const id = Number(m[1]);
  return tengmi(m[2], imzo(id)) ? id : null;
}

/**
 * To'lov sahifasi manzili: Payme — chek GET usulida (base64), Click — my.click.uz. Qaytish — /tolov/<kod>.
 *
 * Click (docs.click.uz/additional/mobile): telefonda Click ilovasi bor bo'lsa, shu havolani o'zi ushlab, to'lov
 * ekranini summa va buyurtma raqami bilan ochadi; bo'lmasa — brauzerda Click sahifasi. "pay" dan keyingi "/" SHART:
 * iPhone'da Click faqat /services/pay/* havolalarini ushlaydi (brauzerga farqi yo'q).
 * Hamkor nomi va logotip havolada berilmaydi — ularni Click xizmat sozlamasidan oladi.
 */
export function tolovUrl(t: Pick<Tolov, 'id' | 'tizim' | 'summa' | 'manba'>) {
  const s = tolovSozlama();
  const qaytish = `${s.sayt}/tolov/${tolovKodi(t.id)}`;
  if (t.tizim === 'payme') {
    // Qaytish manzilida ";" va "=" yo'q — chek parametrlari ular bilan ajratiladi
    const p = `m=${s.payme.merchantId};ac.${s.payme.hisob}=${t.id};a=${t.summa * 100};l=uz;c=${qaytish};ct=5000`;
    return `${s.payme.test ? 'https://test.paycom.uz' : 'https://checkout.paycom.uz'}/${Buffer.from(p).toString('base64')}`;
  }
  const q = new URLSearchParams({
    service_id: s.click.serviceId, merchant_id: s.click.merchantId, amount: String(t.summa),
    transaction_param: String(t.id),
  });
  // Ilovadan to'lashda qaytish manzili berilmaydi: Click to'lovdan keyin yopiladi va Autostart ilovasi ochilib qoladi
  // (natijani TolovKuzatuvchi ko'rsatadi). Manzil berilsa, Click uni brauzerda ochib, odamni ilovadan chiqarib qo'yardi
  if (t.manba !== 'ilova') q.set('return_url', qaytish);
  return `https://my.click.uz/services/pay/?${q.toString()}`;
}

/** Buyurtma mijozga (foydalanuvchi ma'lumotisiz): variant nomi, summa, holat */
export function tolovJson(t: Tolov) {
  const v = sorovTahlil(t.tarif);
  const tr = tarifTop(v.kod);
  return {
    id: t.id, tizim: t.tizim, holat: t.holat, summa: t.summa, tarif: v.kod, oy: v.oy, dostlar: v.dostlar,
    nom: tr ? variantNomi(tr, v.oy, v.dostlar) : v.kod, manba: t.manba, tolandi: t.tolandi, createdAt: t.createdAt,
  };
}

/** Fiskal chekdagi xizmat nomi (Click cheklovi — 63 belgi) */
function chekNomi(t: Pick<Tolov, 'tarif'>) {
  const v = sorovTahlil(t.tarif);
  return (`Autostart: ${tarifTop(v.kod)?.nom || v.kod} tarifi, ${v.oy || 1} oy` + (v.dostlar ? " (Do'stlar)" : '')).slice(0, 63);
}

/** Payme CheckPerformTransaction javobidagi fiskal ma'lumot (detail) — sozlangan bo'lsa */
export function paymeDetail(t: Pick<Tolov, 'tarif' | 'summa'>) {
  if (!fiskalYoqilgan()) return undefined;
  const f = tolovSozlama().fiskal;
  return {
    receipt_type: 0,
    items: [{ title: chekNomi(t), price: t.summa * 100, count: 1, code: f.mxik, package_code: f.qadoq, vat_percent: f.qqs }],
  };
}

type Tx = Prisma.TransactionClient;
const TX_SOZLAMA = { timeout: 20_000, maxWait: 10_000 };

/** Buyurtma qatorini qulflash: shu buyurtma bo'yicha bir vaqtda kelgan so'rovlar navbat bilan bajariladi */
export const buyurtmaniQulfla = (tx: Tx, id: number) => tx.$queryRaw`SELECT id FROM "Tolov" WHERE id = ${id} FOR UPDATE`;

/** To'lov tasdiqlandi — tarifni yoqish (tranzaksiya ichida): to'lovchi va Do'stlar tarifida do'stlar */
async function tarifniFaollashtir(tx: Tx, t: Tolov) {
  const v = sorovTahlil(t.tarif);
  const tarif = tarifTop(v.kod);
  if (!tarif || !t.userId) throw new Error(`Buyurtma #${t.id}: tarif yoki foydalanuvchi topilmadi`);
  const dostlar = v.dostlar && !!tarif.dostlar;
  let dostIdlar: number[] = [];
  let kutadigan: string[] = [];
  if (dostlar && t.dostTelefonlar.length) {
    // Raqam to'lov paytida kimniki bo'lsa o'shanga; ro'yxatdan o'tmagani — shu raqam bilan kirganda yoqiladi
    const egalar = await tx.user.findMany({ where: { phone: { in: t.dostTelefonlar } }, select: { id: true, phone: true } });
    const max = tarif.dostlar!.odam - 1;
    dostIdlar = [...new Set(egalar.map((u) => u.id))].filter((id) => id !== t.userId).slice(0, max);
    kutadigan = t.dostTelefonlar.filter((p) => !egalar.some((u) => u.phone === p)).slice(0, Math.max(0, max - dostIdlar.length));
  }
  const r = await tarifniYoq(tx, {
    userId: t.userId, t: tarif, oy: v.oy || 1, dostlar, narx: t.summa, dostIdlar, kutadigan,
    izoh: `${TIZIM_NOMI[t.tizim] || t.tizim} orqali to‘lov №${t.id}`,
  });
  // Shu tarifga call-markaz orqali qoldirilgan so'rov bo'lsa — bajarildi
  await tx.tarifSorov.updateMany({ where: { userId: t.userId, tarif: { startsWith: tarif.kod }, holat: 'yangi' }, data: { holat: 'bajarildi' } });
  return r;
}

export type OtkazishNatija =
  | { holat: 'otkazildi' | 'allaqachon' | 'bekor' | 'buyurtma'; tr: TolovTranzaksiya; tolov: Tolov }
  | { holat: 'yoq' };

/**
 * Tranzaksiyani o'tkazish (pul yechildi) va tarifni yoqish — bitta DB tranzaksiyada, buyurtma qulfi ostida.
 * Takroriy/parallel chaqiruvga chidamli: tarif faqat bir marta yoqiladi. Natija:
 *   otkazildi — hozir o'tkazildi; allaqachon — avval o'tkazilgan; bekor — tranzaksiya bekor qilingan;
 *   buyurtma — buyurtma endi kutilmayapti (boshqa tranzaksiya bilan to'langan yoki bekor); yoq — tranzaksiya yo'q.
 */
export async function tranzaksiyaniOtkaz(trId: number): Promise<OtkazishNatija> {
  const r = await prisma.$transaction(async (tx): Promise<OtkazishNatija & { tugaydi?: Date }> => {
    const bosh = await tx.tolovTranzaksiya.findUnique({ where: { id: trId }, select: { tolovId: true } });
    if (!bosh) return { holat: 'yoq' };
    await buyurtmaniQulfla(tx, bosh.tolovId);
    const tr = (await tx.tolovTranzaksiya.findUnique({ where: { id: trId } }))!;
    const tolov = (await tx.tolov.findUnique({ where: { id: tr.tolovId } }))!;
    if (tr.holat === 2) return { holat: 'allaqachon', tr, tolov };
    if (tr.holat !== 1) return { holat: 'bekor', tr, tolov };
    // Buyurtma boshqa tranzaksiya bilan to'langan/bekor, yoki to'lovchi shu orada hisobini o'chirgan
    if (tolov.holat !== 'kutilmoqda' || !tolov.userId) return { holat: 'buyurtma', tr, tolov };
    const yoqildi = await tarifniFaollashtir(tx, tolov);
    const hozir = new Date();
    const tr2 = await tx.tolovTranzaksiya.update({ where: { id: trId }, data: { holat: 2, otkazildi: hozir } });
    const tolov2 = await tx.tolov.update({
      where: { id: tolov.id },
      data: { holat: 'tolandi', tolandi: hozir, obunalar: yoqildi.obunalar, kutilayotgan: yoqildi.kutilayotgan },
    });
    return { holat: 'otkazildi', tr: tr2, tolov: tolov2, tugaydi: yoqildi.asosiy.tugaydi };
  }, TX_SOZLAMA);
  if (r.holat === 'otkazildi') void tolandiXabari(r.tolov, (r as { tugaydi?: Date }).tugaydi);
  return r;
}

/**
 * Tranzaksiyani bekor qilish.
 *   holat 1 → -1: to'lov o'tmadi (karta rad etdi, muddat tugadi…). Buyurtma ochiq qoladi — qayta to'lash mumkin.
 *   holat 2 → -2: pul qaytarildi (Payme kabinetidan) — shu to'lov yoqqan obunalar to'xtatiladi, kutilayotgan do'st
 *                 obunalari o'chiriladi, buyurtma "qaytarildi".
 * Avval bekor qilingani o'zgarmaydi (takroriy chaqiruv bir xil javob oladi).
 */
export async function tranzaksiyaniBekorQil(trId: number, sabab: number | null) {
  const r = await prisma.$transaction(async (tx) => {
    const bosh = await tx.tolovTranzaksiya.findUnique({ where: { id: trId }, select: { tolovId: true } });
    if (!bosh) return null;
    await buyurtmaniQulfla(tx, bosh.tolovId);
    const tr = (await tx.tolovTranzaksiya.findUnique({ where: { id: trId } }))!;
    const tolov = (await tx.tolov.findUnique({ where: { id: tr.tolovId } }))!;
    const hozir = new Date();
    if (tr.holat === 1) {
      const tr2 = await tx.tolovTranzaksiya.update({ where: { id: trId }, data: { holat: -1, bekorVaqti: hozir, sabab } });
      return { tr: tr2, tolov, qaytarildi: false };
    }
    if (tr.holat === 2) {
      const ids = [...tolov.obunalar];
      const kut = tolov.kutilayotgan.length
        ? await tx.kutilayotganObuna.deleteMany({ where: { id: { in: tolov.kutilayotgan } } })
        : { count: 0 };
      if (kut.count < tolov.kutilayotgan.length && tolov.dostTelefonlar.length) {
        // Kutayotgan do'st shu orada ro'yxatdan o'tib, obunasi yoqilgan (kutilayotganObunalarniYoq) — uni izohidan topamiz:
        // izoh "… <Tizim> orqali to'lov №<id>" bilan tugaydi
        const dostlar = await tx.user.findMany({ where: { phone: { in: tolov.dostTelefonlar } }, select: { id: true } });
        const keyin = await tx.obuna.findMany({
          where: { userId: { in: dostlar.map((d) => d.id) }, izoh: { endsWith: `orqali to‘lov №${tolov.id}` } },
          select: { id: true },
        });
        ids.push(...keyin.map((o) => o.id).filter((id) => !ids.includes(id)));
      }
      // Boshlanmagan (navbatdagi) obuna nol muddatli bo'ladi, boshlangani — hozir tugaydi
      const obunalar = ids.length ? await tx.obuna.findMany({ where: { id: { in: ids } } }) : [];
      for (const o of obunalar) {
        if (o.tugaydi <= hozir) continue;
        await tx.obuna.update({
          where: { id: o.id },
          data: { tugaydi: o.boshlandi > hozir ? o.boshlandi : hozir, izoh: `${o.izoh} · Pul qaytarildi`.slice(0, 300) },
        });
      }
      const tr2 = await tx.tolovTranzaksiya.update({ where: { id: trId }, data: { holat: -2, bekorVaqti: hozir, sabab } });
      const tolov2 = await tx.tolov.update({ where: { id: tolov.id }, data: { holat: 'qaytarildi' } });
      return { tr: tr2, tolov: tolov2, qaytarildi: true };
    }
    return { tr, tolov, qaytarildi: false };
  }, TX_SOZLAMA);
  if (r?.qaytarildi) void qaytarishXabari(r.tolov);
  return r;
}

/* ── Xabarnomalar: adminga Telegram, to'lovchiga push (sozlangan bo'lsa). Xato bo'lsa to'lov baribir o'tgan ── */
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
const narxMatn = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' so‘m';
const sana = (d: Date) => d.toLocaleDateString('ru-RU', { timeZone: 'Asia/Tashkent' });

async function foydalanuvchiQatori(userId: number | null) {
  const u = userId ? await prisma.user.findUnique({ where: { id: userId }, select: { firstName: true, phone: true } }) : null;
  return `\u{1F464} ${esc(u?.firstName || 'Nomsiz')} (ID ${userId ?? '—'})\n` + (u?.phone ? `\u{1F4DE} ${esc(u.phone)}\n` : '');
}

async function tolandiXabari(t: Tolov, tugaydi?: Date) {
  const j = tolovJson(t);
  try {
    await telegramgaYubor(
      `✅ <b>Onlayn to‘lov: ${esc(j.nom)}</b> — ${narxMatn(t.summa)} (${TIZIM_NOMI[t.tizim] || t.tizim})\n\n` +
        (await foydalanuvchiQatori(t.userId)) +
        (t.dostTelefonlar.length ? `\u{1F465} Do‘stlar: ${t.dostTelefonlar.map(esc).join(', ')}\n` : '') +
        `\nTarif avtomatik yoqildi${tugaydi ? ` (${sana(tugaydi)} gacha)` : ''}. Buyurtma №${t.id}`,
    );
  } catch { /* xabarnoma muhim emas */ }
  if (t.userId && pushSozlangan()) {
    pushYubor(
      { sarlavha: 'To‘lov qabul qilindi', matn: `${j.nom} — tarifingiz yoqildi${tugaydi ? ` (${sana(tugaydi)} gacha)` : ''}.`, link: '/tariflar' },
      [t.userId],
    ).catch(() => { /* push muhim emas */ });
  }
}

async function qaytarishXabari(t: Tolov) {
  const j = tolovJson(t);
  try {
    await telegramgaYubor(
      `↩️ <b>To‘lov qaytarildi: ${esc(j.nom)}</b> — ${narxMatn(t.summa)} (${TIZIM_NOMI[t.tizim] || t.tizim})\n\n` +
        (await foydalanuvchiQatori(t.userId)) +
        `\nShu to‘lov bilan yoqilgan obunalar (do‘stlarniki ham) to‘xtatildi. Buyurtma №${t.id}`,
    );
  } catch { /* xabarnoma muhim emas */ }
}

/**
 * Click: fiskal chek ma'lumotini OFD ga yuborish (to'lovdan keyin, fonda). Sozlanmagan bo'lsa — hech narsa qilmaydi.
 * Natija tranzaksiyaning qoshimcha.fiskal maydonida; xato bo'lsa pm2 logida "[click-fiskal]".
 */
export async function clickFiskalYubor(trId: number) {
  const s = tolovSozlama();
  if (!fiskalYoqilgan() || !s.click.merchantUserId) return;
  const tr = await prisma.tolovTranzaksiya.findUnique({ where: { id: trId }, include: { tolov: true } });
  const q = ((tr?.qoshimcha as Record<string, unknown> | null) || {}) as Record<string, unknown>;
  const paydoc = Number(q.click_paydoc_id);
  if (!tr || tr.holat !== 2 || !Number.isSafeInteger(paydoc) || paydoc <= 0) return;
  const narx = tr.tolov.summa * 100;
  const f = s.fiskal;
  const qqs = Math.round((narx * f.qqs) / (100 + f.qqs)); // QQS narx ichida
  const vaqt = Math.floor(Date.now() / 1000);
  const digest = crypto.createHash('sha1').update(vaqt + s.click.kalit).digest('hex');
  let natija: Record<string, unknown>;
  try {
    const r = await fetch('https://api.click.uz/v2/merchant/payment/ofd_data/submit_items', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', Auth: `${s.click.merchantUserId}:${digest}:${vaqt}` },
      body: JSON.stringify({
        service_id: Number(s.click.serviceId),
        payment_id: paydoc,
        items: [{
          Name: chekNomi(tr.tolov), SPIC: f.mxik, PackageCode: f.qadoq, GoodPrice: narx, Price: narx, Amount: 1,
          VAT: qqs, VATPercent: f.qqs, CommissionInfo: { TIN: f.stir },
        }],
        received_ecash: narx, received_cash: 0, received_card: 0,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    natija = { status: r.status, javob: await r.json().catch(() => null) };
  } catch (e) {
    natija = { xato: String((e as Error)?.message || e).slice(0, 200) };
  }
  await prisma.tolovTranzaksiya
    .update({ where: { id: trId }, data: { qoshimcha: { ...q, fiskal: { vaqt: new Date().toISOString(), ...natija } } as Prisma.InputJsonValue } })
    .catch(() => { /* yozib bo'lmadi */ });
  const javob = natija.javob as { error_code?: number } | null | undefined;
  if (natija.status !== 200 || javob?.error_code !== 0) console.error('[click-fiskal]', trId, JSON.stringify(natija).slice(0, 300));
}
