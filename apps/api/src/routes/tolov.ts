import crypto from 'crypto';
import express, { Router, Request, Response } from 'express';
import { Prisma, type TolovTranzaksiya } from '@prisma/client';
import { prisma } from '../prisma';
import {
  tolovSozlama, paymeYoqilgan, clickYoqilgan, yoqilganTizimlar, tengmi, koddanId, tolovJson, tolovUrl, paymeDetail,
  buyurtmaniQulfla, tranzaksiyaniOtkaz, tranzaksiyaniBekorQil, clickFiskalYubor, BUYURTMA_MUDDATI, PAYME_TIMEOUT, type Tizim,
} from '../tolov';

/**
 * To'lov tizimlari serverimizni chaqiradigan manzillar (2026-12-11) — index.ts da umumiy JSON o'quvchi va so'rov
 * chegarasidan OLDIN ulanadi: Payme so'rovi "text/json", Click so'rovi form (urlencoded) bo'lib keladi, va to'lov
 * tasdig'i hech qachon 429 bilan qaytmasligi kerak.
 *   POST /api/tolov/payme            — Payme Merchant API (JSON-RPC)
 *   POST /api/tolov/click/prepare    — Click SHOP API, Prepare (action=0)
 *   POST /api/tolov/click/complete   — Click SHOP API, Complete (action=1)
 * Mantiq (tarifni yoqish, bekor qilish, pulni qaytarish) — ../tolov.ts.
 */
export const tolovTizimRouter = Router();
/** Qaytish sahifasi uchun ochiq holat (kirmasdan) — index.ts da so'rov chegarasidan KEYIN */
export const tolovOchiqRouter = Router();

const muddatiOtganmi = (t: { createdAt: Date }) => Date.now() - t.createdAt.getTime() > BUYURTMA_MUDDATI;

/* ═════════════ Payme Merchant API ═════════════
 * Hujjat: developer.help.paycom.uz. Javob har doim HTTP 200 (boshqa status Payme uchun -32400).
 * Tranzaksiya holati: 1 yaratildi, 2 o'tkazildi, -1 o'tkazilmasdan bekor, -2 o'tkazilgandan keyin bekor (pul qaytarildi).
 */
type Matn = { uz: string; ru: string; en: string };
class PaymeXato extends Error {
  constructor(public code: number, public matn: Matn, public data: unknown = null) { super(matn.uz); }
}
const px = (code: number, uz: string, ru: string, en: string) => (data: unknown = null) => new PaymeXato(code, { uz, ru, en }, data);
const PX = {
  post: px(-32300, 'So‘rov usuli POST emas', 'Метод запроса не POST', 'Request method must be POST'),
  json: px(-32700, 'JSON o‘qib bo‘lmadi', 'Ошибка парсинга JSON', 'JSON parse error'),
  rpc: px(-32600, 'So‘rov tuzilishi noto‘g‘ri', 'Неверный RPC-запрос', 'Invalid RPC request'),
  usul: px(-32601, 'Usul topilmadi', 'Метод не найден', 'Method not found'),
  ruxsat: px(-32504, 'Ruxsat yo‘q', 'Недостаточно привилегий для выполнения метода', 'Insufficient privileges'),
  tizim: px(-32400, 'Tizim xatosi', 'Системная ошибка', 'System error'),
  summa: px(-31001, 'Summa noto‘g‘ri', 'Неверная сумма', 'Incorrect amount'),
  trYoq: px(-31003, 'Tranzaksiya topilmadi', 'Транзакция не найдена', 'Transaction not found'),
  bajarilmaydi: px(-31008, 'Amalni bajarib bo‘lmaydi', 'Невозможно выполнить операцию', 'Unable to perform operation'),
  // -31050…-31099: account xatolari (data — account maydoni nomi)
  topilmadi: px(-31050, 'Buyurtma topilmadi', 'Заказ не найден', 'Order not found'),
  tolangan: px(-31051, 'Buyurtma allaqachon to‘langan', 'Заказ уже оплачен', 'Order is already paid'),
  bekor: px(-31052, 'Buyurtma bekor qilingan', 'Заказ отменён', 'Order is cancelled'),
  muddat: px(-31053, 'Buyurtma muddati o‘tgan — saytda qaytadan to‘lang', 'Срок действия заказа истёк', 'Order has expired'),
  band: px(-31054, 'Buyurtma to‘lanmoqda, biroz kuting', 'Заказ уже оплачивается', 'Order is already being paid'),
  chek: px(-32001, 'Chek topilmadi', 'Чек с таким id не найден', 'Receipt not found'),
};

/** Authorization: Basic base64("Paycom:<kalit>") — kalit qismi tekshiriladi */
function paymeKalitTogri(req: Request) {
  const m = /^Basic\s+([A-Za-z0-9+/=]+)\s*$/i.exec(String(req.headers.authorization || ''));
  if (!m) return false;
  const s = Buffer.from(m[1], 'base64').toString('utf8');
  const i = s.indexOf(':');
  const kalit = tolovSozlama().payme.kalit;
  return i >= 0 && !!kalit && tengmi(s.slice(i + 1), kalit);
}

/* Parametrlarni tekshirish (noto'g'ri tur — -32600) */
type P = Record<string, unknown>;
function trIdOl(p: P) {
  if (typeof p.id !== 'string' || !p.id || p.id.length > 64) throw PX.rpc('id');
  return p.id;
}
function summaOl(p: P) {
  if (typeof p.amount !== 'number' || !Number.isFinite(p.amount)) throw PX.rpc('amount');
  return p.amount;
}
function vaqtOl(p: P, k = 'time') {
  const v = p[k];
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw PX.rpc(k);
  return v;
}

/** Payme tranzaksiyasi 12 soatdan keyin o'tkazilmaydi (vaqt — Payme yaratgan vaqt, bo'lmasa bizniki) */
const eskirganmi = (tr: TolovTranzaksiya) =>
  tr.holat === 1 && Date.now() - (tr.tizimVaqti ?? tr.yaratildi).getTime() > PAYME_TIMEOUT;

/** account.<PAYME_HISOB> → buyurtma (faqat Payme orqali to'lanadigani) */
async function paymeBuyurtma(p: P) {
  const hisob = tolovSozlama().payme.hisob;
  const acc = p.account;
  if (!acc || typeof acc !== 'object' || Array.isArray(acc)) throw PX.rpc('account');
  const raw = String((acc as P)[hisob] ?? '').trim();
  const id = /^\d{1,9}$/.test(raw) ? Number(raw) : 0;
  const t = id ? await prisma.tolov.findUnique({ where: { id } }) : null;
  if (!t || t.tizim !== 'payme' || !t.userId) throw PX.topilmadi(hisob);
  return t;
}

/** Buyurtmani to'lash mumkinmi: summa, holat, muddat (tiyinda) */
function buyurtmaTolanadimi(t: { summa: number; holat: string; createdAt: Date }, amount: number) {
  const hisob = tolovSozlama().payme.hisob;
  if (amount !== t.summa * 100) throw PX.summa();
  if (t.holat === 'tolandi') throw PX.tolangan(hisob);
  if (t.holat !== 'kutilmoqda') throw PX.bekor(hisob);
  if (muddatiOtganmi(t)) throw PX.muddat(hisob);
}

async function paymeTr(p: P) {
  const tr = await prisma.tolovTranzaksiya.findUnique({ where: { tizim_tashqiId: { tizim: 'payme', tashqiId: trIdOl(p) } } });
  if (!tr) throw PX.trYoq();
  return tr;
}

const yaratishJavobi = (tr: TolovTranzaksiya) => ({ create_time: tr.yaratildi.getTime(), transaction: String(tr.id), state: tr.holat });
const vaqtMs = (d: Date | null) => (d ? d.getTime() : 0);

/** Avval yaratilgan tranzaksiya (takroriy CreateTransaction): faqat 1-holatda va muddati o'tmagan bo'lsa davom etadi */
async function mavjudTranzaksiya(tr: TolovTranzaksiya) {
  if (tr.holat !== 1) throw PX.bajarilmaydi();
  if (eskirganmi(tr)) {
    await tranzaksiyaniBekorQil(tr.id, 4);
    throw PX.bajarilmaydi();
  }
  return yaratishJavobi(tr);
}

const PAYME: Record<string, (p: P) => Promise<unknown>> = {
  async CheckPerformTransaction(p) {
    const amount = summaOl(p);
    const t = await paymeBuyurtma(p);
    buyurtmaTolanadimi(t, amount);
    // Shu buyurtmada boshqa ochiq tranzaksiya bor — u tugaguncha yangisi yo'q (12 soatdan eskisi bekor qilinadi)
    const faol = await prisma.tolovTranzaksiya.findFirst({ where: { tolovId: t.id, holat: 1 } });
    if (faol) {
      if (!eskirganmi(faol)) throw PX.band(tolovSozlama().payme.hisob);
      await tranzaksiyaniBekorQil(faol.id, 4);
    }
    const detail = paymeDetail(t);
    return detail ? { allow: true, detail } : { allow: true };
  },

  async CreateTransaction(p) {
    const pid = trIdOl(p);
    const amount = summaOl(p);
    const time = vaqtOl(p);
    const bor = await prisma.tolovTranzaksiya.findUnique({ where: { tizim_tashqiId: { tizim: 'payme', tashqiId: pid } } });
    if (bor) return mavjudTranzaksiya(bor);
    const t = await paymeBuyurtma(p);
    buyurtmaTolanadimi(t, amount);
    let tr: TolovTranzaksiya;
    try {
      tr = await prisma.$transaction(async (tx) => {
        // Bir vaqtda kelgan so'rovlar navbat bilan: buyurtma qulfi ostida hammasi qayta tekshiriladi
        await buyurtmaniQulfla(tx, t.id);
        const bor2 = await tx.tolovTranzaksiya.findUnique({ where: { tizim_tashqiId: { tizim: 'payme', tashqiId: pid } } });
        if (bor2) return bor2;
        buyurtmaTolanadimi((await tx.tolov.findUnique({ where: { id: t.id } }))!, amount);
        const faol = await tx.tolovTranzaksiya.findFirst({ where: { tolovId: t.id, holat: 1 } });
        if (faol) {
          // Buyurtmada boshqa ochiq tranzaksiya bor — Payme qoidasi: -31008
          if (!eskirganmi(faol)) throw PX.bajarilmaydi();
          await tx.tolovTranzaksiya.update({ where: { id: faol.id }, data: { holat: -1, bekorVaqti: new Date(), sabab: 4 } });
        }
        return tx.tolovTranzaksiya.create({
          data: {
            tolovId: t.id, tizim: 'payme', tashqiId: pid, holat: 1, summa: amount, tizimVaqti: new Date(time),
            qoshimcha: { account: p.account } as Prisma.InputJsonValue,
          },
        });
      }, { timeout: 15_000, maxWait: 10_000 });
    } catch (e) {
      // Shu id bilan parallel so'rov oldinroq yozib ulgurdi
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return mavjudTranzaksiya(await paymeTr(p));
      throw e;
    }
    // Yangi yozilgan yoki parallel so'rov yozib ulgurgan tranzaksiya — bir xil tekshiruv (takroriy javob bir xil bo'ladi)
    return mavjudTranzaksiya(tr);
  },

  async PerformTransaction(p) {
    const tr = await paymeTr(p);
    if (tr.holat === 2) return { transaction: String(tr.id), perform_time: vaqtMs(tr.otkazildi), state: 2 };
    if (tr.holat !== 1) throw PX.bajarilmaydi();
    if (eskirganmi(tr)) {
      await tranzaksiyaniBekorQil(tr.id, 4);
      throw PX.bajarilmaydi();
    }
    const r = await tranzaksiyaniOtkaz(tr.id);
    if (r.holat === 'otkazildi' || r.holat === 'allaqachon') return { transaction: String(r.tr.id), perform_time: vaqtMs(r.tr.otkazildi), state: 2 };
    // Bekor qilingan, yoki buyurtma boshqa to'lov bilan yopilgan — Payme bu tranzaksiyani bekor qiladi
    throw PX.bajarilmaydi();
  },

  async CancelTransaction(p) {
    let tr = await paymeTr(p);
    const sabab = typeof p.reason === 'number' && Number.isInteger(p.reason) ? p.reason : null;
    // O'tkazilmagani — shunchaki bekor (buyurtma ochiq qoladi, qayta to'lash mumkin);
    // o'tkazilgani — pul qaytariladi: shu to'lov yoqqan obunalar to'xtatiladi (Payme kabinetidan qaytarish)
    if (tr.holat === 1 || tr.holat === 2) tr = (await tranzaksiyaniBekorQil(tr.id, sabab))?.tr ?? tr;
    return { transaction: String(tr.id), cancel_time: vaqtMs(tr.bekorVaqti), state: tr.holat };
  },

  async CheckTransaction(p) {
    const tr = await paymeTr(p);
    return {
      create_time: tr.yaratildi.getTime(), perform_time: vaqtMs(tr.otkazildi), cancel_time: vaqtMs(tr.bekorVaqti),
      transaction: String(tr.id), state: tr.holat, reason: tr.sabab ?? null,
    };
  },

  async GetStatement(p) {
    const from = vaqtOl(p, 'from');
    const to = vaqtOl(p, 'to');
    const hisob = tolovSozlama().payme.hisob;
    const trlar = await prisma.tolovTranzaksiya.findMany({
      where: { tizim: 'payme', tizimVaqti: { gte: new Date(from), lte: new Date(to) } },
      orderBy: { tizimVaqti: 'asc' },
      take: 10_000,
    });
    return {
      transactions: trlar.map((tr) => ({
        id: tr.tashqiId,
        time: vaqtMs(tr.tizimVaqti),
        amount: tr.summa,
        account: ((tr.qoshimcha as P | null)?.account as P | undefined) ?? { [hisob]: String(tr.tolovId) },
        create_time: tr.yaratildi.getTime(),
        perform_time: vaqtMs(tr.otkazildi),
        cancel_time: vaqtMs(tr.bekorVaqti),
        transaction: String(tr.id),
        state: tr.holat,
        reason: tr.sabab ?? null,
      })),
    };
  },

  /** Payme fiskal chekni ro'yxatdan o'tkazgach ma'lumotini yuboradi — tranzaksiyaga yoziladi */
  async SetFiscalData(p) {
    const tur = p.type === 'PERFORM' || p.type === 'CANCEL' ? p.type : null;
    if (!tur || !p.fiscal_data || typeof p.fiscal_data !== 'object') throw PX.rpc('fiscal_data');
    const tr = typeof p.id === 'string' && p.id
      ? await prisma.tolovTranzaksiya.findUnique({ where: { tizim_tashqiId: { tizim: 'payme', tashqiId: p.id } } })
      : null;
    if (!tr) throw PX.chek();
    const q = ((tr.qoshimcha as P | null) || {}) as P;
    await prisma.tolovTranzaksiya.update({
      where: { id: tr.id },
      data: { qoshimcha: { ...q, fiskal: { ...((q.fiskal as P) || {}), [tur.toLowerCase()]: p.fiscal_data } } as Prisma.InputJsonValue },
    });
    return { success: true };
  },
};

tolovTizimRouter.all('/payme', express.text({ type: () => true, limit: '64kb' }), async (req: Request, res: Response) => {
  let id: unknown = null;
  const javob = (b: object) => res.status(200).json({ ...b, id });
  try {
    const matn = typeof req.body === 'string' ? req.body : '';
    let so: unknown;
    try { so = JSON.parse(matn); } catch { so = undefined; }
    const obyekt = so && typeof so === 'object' && !Array.isArray(so) ? (so as P) : null;
    if (obyekt && 'id' in obyekt) id = obyekt.id;
    if (req.method !== 'POST') throw PX.post();
    if (!paymeYoqilgan() || !paymeKalitTogri(req)) throw PX.ruxsat();
    if (so === undefined) throw PX.json();
    if (!obyekt || typeof obyekt.method !== 'string' || !obyekt.params || typeof obyekt.params !== 'object' || Array.isArray(obyekt.params)) throw PX.rpc();
    const usul = Object.prototype.hasOwnProperty.call(PAYME, obyekt.method) ? PAYME[obyekt.method] : null;
    if (!usul) throw PX.usul(obyekt.method);
    javob({ result: await usul(obyekt.params as P) });
  } catch (e) {
    if (e instanceof PaymeXato) return javob({ error: { code: e.code, message: e.matn, data: e.data } });
    console.error('[payme]', (e as Error)?.message || e);
    javob({ error: { code: -32400, message: PX.tizim().matn, data: null } });
  }
});

/* ═════════════ Click SHOP API ═════════════
 * Hujjat: docs.click.uz → SHOP API. Ikki bosqich: Prepare (action=0 — buyurtmani tekshirib, tranzaksiya ochamiz)
 * va Complete (action=1 — pul yechildi: tarif yoqiladi). Imzo: md5(click_trans_id + service_id + SECRET_KEY +
 * merchant_trans_id [+ merchant_prepare_id] + amount + action + sign_time). merchant_trans_id — buyurtma raqami.
 */
const CLICK_XATO: Record<number, string> = {
  0: 'Success', [-1]: 'SIGN CHECK FAILED!', [-2]: 'Incorrect parameter amount', [-3]: 'Action not found',
  [-4]: 'Already paid', [-5]: 'User does not exist', [-6]: 'Transaction does not exist', [-7]: 'Failed to update user',
  [-8]: 'Error in request from click', [-9]: 'Transaction cancelled',
};

async function clickJavob(b: P) {
  const s = tolovSozlama().click;
  // Qiymatlar o'zgartirilmaydi (trim ham yo'q): imzo aynan kelgan matndan hisoblanadi
  const ol = (k: string) => (typeof b[k] === 'string' || typeof b[k] === 'number' ? String(b[k]) : '');
  const clickTrId = ol('click_trans_id');
  const serviceId = ol('service_id');
  const buyurtma = ol('merchant_trans_id');
  const amount = ol('amount');
  const action = ol('action');
  const signTime = ol('sign_time');
  const prepareId = ol('merchant_prepare_id');
  const paydoc = ol('click_paydoc_id');
  const xatoKodi = Number(ol('error') || 0);
  const trRaqam = /^\d{1,18}$/.test(clickTrId) && Number.isSafeInteger(Number(clickTrId)) ? Number(clickTrId) : clickTrId;
  const asos = { click_trans_id: trRaqam, merchant_trans_id: buyurtma };
  const xato = (k: number) => ({ ...asos, error: k, error_note: CLICK_XATO[k] });

  if (!clickYoqilgan()) return xato(-8);
  if (!clickTrId || !serviceId || !buyurtma || !amount || !action || !signTime || !ol('sign_string')) return xato(-8);
  if (action !== '0' && action !== '1') return xato(-3);
  if (action === '1' && !prepareId) return xato(-8);
  const kutilgan = crypto.createHash('md5')
    .update(clickTrId + serviceId + s.kalit + buyurtma + (action === '1' ? prepareId : '') + amount + action + signTime)
    .digest('hex');
  if (!tengmi(kutilgan, ol('sign_string').toLowerCase())) return xato(-1);
  if (serviceId !== s.serviceId) return xato(-8);
  const summa = Number(amount);

  /* ── Prepare ── */
  if (action === '0') {
    const tolovId = /^\d{1,9}$/.test(buyurtma) ? Number(buyurtma) : 0;
    const t = tolovId ? await prisma.tolov.findUnique({ where: { id: tolovId } }) : null;
    if (!t || t.tizim !== 'click' || !t.userId) return xato(-5);
    if (!Number.isFinite(summa) || Math.abs(summa - t.summa) > 0.009) return xato(-2);
    const tayyor = (tr: TolovTranzaksiya) =>
      tr.tolovId !== t.id ? xato(-8) : tr.holat === 2 ? xato(-4) : tr.holat < 0 ? xato(-9)
        : { ...asos, merchant_prepare_id: tr.id, error: 0, error_note: CLICK_XATO[0] };
    // Takroriy Prepare — avvalgi javob
    const bor = await prisma.tolovTranzaksiya.findUnique({ where: { tizim_tashqiId: { tizim: 'click', tashqiId: clickTrId } } });
    if (bor) return tayyor(bor);
    if (t.holat === 'tolandi') return xato(-4);
    if (t.holat !== 'kutilmoqda' || muddatiOtganmi(t) || xatoKodi < 0) return xato(-9);
    try {
      const tr = await prisma.tolovTranzaksiya.create({
        data: {
          tolovId: t.id, tizim: 'click', tashqiId: clickTrId, holat: 1, summa: t.summa * 100,
          qoshimcha: { click_paydoc_id: paydoc, sign_time: signTime } as Prisma.InputJsonValue,
        },
      });
      return tayyor(tr);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const tr = await prisma.tolovTranzaksiya.findUnique({ where: { tizim_tashqiId: { tizim: 'click', tashqiId: clickTrId } } });
        if (tr) return tayyor(tr);
      }
      throw e;
    }
  }

  /* ── Complete ── Prepare muvaffaqiyatli bo'lib pul yechilgan bo'lsa, javob faqat 0, -4 (avval tasdiqlangan) yoki
     -9 (bekor qilingan — Click pulni qaytaradi) bo'lishi mumkin */
  const tr = /^\d{1,9}$/.test(prepareId)
    ? await prisma.tolovTranzaksiya.findUnique({ where: { id: Number(prepareId) }, include: { tolov: true } })
    : null;
  if (!tr || tr.tizim !== 'click' || tr.tashqiId !== clickTrId || String(tr.tolovId) !== buyurtma) return xato(-6);
  if (!Number.isFinite(summa) || Math.abs(summa - tr.tolov.summa) > 0.009) return xato(-2);
  if (tr.holat === 2) return xato(-4);
  if (tr.holat < 0) return xato(-9);
  if (xatoKodi < 0) {
    // Click to'lovni o'tkaza olmadi (masalan, kartada mablag' yetmadi) — tranzaksiya bekor, buyurtma ochiq qoladi
    await tranzaksiyaniBekorQil(tr.id, xatoKodi);
    return xato(-9);
  }
  if (paydoc && (tr.qoshimcha as P | null)?.click_paydoc_id !== paydoc) {
    await prisma.tolovTranzaksiya.update({
      where: { id: tr.id }, data: { qoshimcha: { ...((tr.qoshimcha as P | null) || {}), click_paydoc_id: paydoc } as Prisma.InputJsonValue },
    });
  }
  const r = await tranzaksiyaniOtkaz(tr.id);
  if (r.holat === 'otkazildi') {
    void clickFiskalYubor(tr.id).catch((e) => console.error('[click-fiskal]', tr.id, (e as Error)?.message || e));
    return { ...asos, merchant_confirm_id: tr.id, error: 0, error_note: CLICK_XATO[0] };
  }
  if (r.holat === 'allaqachon') return xato(-4);
  if (r.holat === 'buyurtma') {
    // Buyurtma boshqa to'lov bilan yopilgan (ikki marta to'lanib qolmasin) — bu tranzaksiya bekor, Click pulni qaytaradi
    await tranzaksiyaniBekorQil(tr.id, null);
    return xato(-9);
  }
  return r.holat === 'bekor' ? xato(-9) : xato(-6);
}

tolovTizimRouter.post(
  ['/click', '/click/prepare', '/click/complete'],
  express.urlencoded({ extended: false, limit: '16kb' }),
  express.json({ limit: '16kb' }),
  async (req: Request, res: Response) => {
    try {
      res.json(await clickJavob((req.body && typeof req.body === 'object' ? req.body : {}) as P));
    } catch (e) {
      console.error('[click]', (e as Error)?.message || e);
      const b = (req.body || {}) as P;
      res.json({ click_trans_id: b.click_trans_id ?? null, merchant_trans_id: b.merchant_trans_id ?? null, error: -7, error_note: CLICK_XATO[-7] });
    }
  },
);

/* ═════════════ Qaytish sahifasi: /tolov/<kod> ═════════════
 * To'lovdan keyin Payme/Click foydalanuvchini saytdagi /tolov/<kod> ga qaytaradi. Ilovadan to'langanda u tizim
 * brauzerida ochiladi (u yerda kirilmagan) — shuning uchun holat imzolangan kod bilan, kirmasdan beriladi.
 */
tolovOchiqRouter.get('/holat/:kod', async (req: Request, res: Response, next) => {
  try {
    const id = koddanId(req.params.kod);
    const t = id ? await prisma.tolov.findUnique({ where: { id } }) : null;
    if (!t) return res.status(404).json({ error: 'To‘lov topilmadi' });
    const ochiq = t.holat === 'kutilmoqda' && !muddatiOtganmi(t) && yoqilganTizimlar().includes(t.tizim as Tizim);
    const oxirgi = await prisma.tolovTranzaksiya.findFirst({ where: { tolovId: t.id }, orderBy: { id: 'desc' }, select: { holat: true } });
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ...tolovJson(t),
      muddatiOtgan: t.holat === 'kutilmoqda' && muddatiOtganmi(t),
      // Oxirgi urinish bekor bo'lgan (karta rad etdi va h.k.) — sahifa "qayta urinib ko'ring" deydi
      oxirgiUrinish: oxirgi ? (oxirgi.holat === 1 ? 'jarayonda' : oxirgi.holat < 0 ? 'bekor' : 'tolandi') : null,
      url: ochiq ? tolovUrl(t) : null,
    });
  } catch (e) {
    next(e);
  }
});
