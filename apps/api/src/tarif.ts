import crypto from 'crypto';
import { prisma } from './prisma';
import { JWT_SECRET } from './env';
import { keshla } from './kesh';

/**
 * Tariflar (2026-11 hujjat bo'yicha). To'lov hozircha qo'lda: foydalanuvchi so'rov qoldiradi,
 * admin to'lovni qabul qilib tarifni yoqadi. Daraja: 0 — tarifsiz, 1 — Standart, 2 — Silver, 3 — Premium.
 */
export type TarifKod = 'standart' | 'silver' | 'premium';
export type Imkoniyat = 'audio' | 'belgilar' | 'video' | 'mavzu' | 'avtodrom';

/**
 * Narxlar (2026-11-24, foydalanuvchi): foydalanish muddati 1 oy — oylik narx; pastda 3 oylik to'lov (chegirmali);
 * 6 oylik tarif olib tashlandi. Premiumda "Do'stlar tarifi": 3 kishigacha, oyiga 299 000, 3 oyga 549 000.
 *   narx  — 1 oylik narx (so'm), narx3 — 3 oylik to'lov (so'm).
 *   oy    — ESKI ilovalar uchun (ular narx × oy ni ko'rsatadi): endi 1 — oylik narx chiqadi.
 */
export interface TarifVariant { narx: number; narx3: number }
export interface Tarif extends TarifVariant {
  kod: TarifKod; nom: string; oy: number; daraja: number; imkoniyatlar: string[];
  /** Do'stlar tarifi — bitta to'lov bilan bir necha kishi foydalanadi (faqat Premium) */
  dostlar?: TarifVariant & { odam: number };
}
export const TARIFLAR: Tarif[] = [
  {
    kod: 'standart', nom: 'Standart', narx: 59000, narx3: 112000, oy: 1, daraja: 1,
    imkoniyatlar: [
      'Har bir testga Autostart mutaxassislari tayyorlagan audio sharh',
      'Yo‘l belgilari va ularni qulay qidiruv orqali ma’lumotlardan, sharhlardan foydalanish',
    ],
  },
  {
    kod: 'silver', nom: 'Silver', narx: 99000, narx3: 155000, oy: 1, daraja: 2,
    imkoniyatlar: [
      'Har bir testga Autostart mutaxassislari tayyorlagan audio sharh',
      'Yo‘l belgilari va ularni qulay qidiruv orqali ma’lumotlardan, sharhlardan foydalanish',
      'Autostart tajribali ustozlari tomonidan har bir testga yozilgan video darslar',
    ],
  },
  {
    kod: 'premium', nom: 'Premium', narx: 119000, narx3: 199000, oy: 1, daraja: 3,
    dostlar: { odam: 3, narx: 299000, narx3: 549000 },
    imkoniyatlar: [
      'Har bir testga Autostart mutaxassislari tayyorlagan audio sharh',
      'Yo‘l belgilari va ularni qulay qidiruv orqali ma’lumotlardan, sharhlardan foydalanish',
      'Autostart tajribali ustozlari tomonidan har bir testga yozilgan video darslar',
      'Smart darslar: muhim mavzular bo‘yicha video darslar va testlar',
      'Autostart avtodromida mutaxassislar tomonidan tayyorlangan A, B, BC, D, CE toifalar uchun imtihon amaliy mashg‘ulotlari',
      '“Do‘stlar tarifi” — 3 kishigacha birga foydalanish',
    ],
  },
];

/** Tanlangan variant narxi: 1 oy — narx, 3 oy — narx3 (chegirmali), boshqa muddat — oylik × oy */
export function variantNarx(t: Tarif, oy: number, dostlar = false): number {
  const v: TarifVariant = dostlar && t.dostlar ? t.dostlar : t;
  return oy === 3 ? v.narx3 : oy === 1 ? v.narx : v.narx * oy;
}

/** So'rovda variant `tarif` maydoniga yoziladi: "premium:3:dostlar", "standart:1" (eski yozuvlar — "standart") */
export const sorovKodi = (kod: TarifKod, oy: number, dostlar: boolean) => `${kod}:${oy}${dostlar ? ':dostlar' : ''}`;
export function sorovTahlil(s: string): { kod: string; oy: number | null; dostlar: boolean } {
  const [kod, oy, d] = String(s || '').split(':');
  return { kod, oy: Number(oy) || null, dostlar: d === 'dostlar' };
}

/** "Premium — Do'stlar tarifi (3 kishigacha), 3 oy" */
export function variantNomi(t: Tarif, oy: number | null, dostlar: boolean): string {
  return t.nom + (dostlar && t.dostlar ? ` — Do‘stlar tarifi (${t.dostlar.odam} kishigacha)` : '') + (oy ? `, ${oy} oy` : '');
}

/** Har bir imkoniyat qaysi tarif darajasidan ochiladi */
export const IMKONIYAT_DARAJA: Record<Imkoniyat, number> = { audio: 1, belgilar: 1, video: 2, mavzu: 3, avtodrom: 3 };

export const tarifTop = (kod: string) => TARIFLAR.find((t) => t.kod === kod) || null;


/** To'lov uchun aloqa (Aloqa sahifasidagi call-markaz) */
export const TOLOV_KONTAKT = { telefon: '78 555 07 17', tel: '+998785550717' };

export interface JoriyTarif {
  kod: TarifKod; nom: string; daraja: number; tugaydi: Date;
  /** Muddatsiz (ustozlarga bepul Premium) — tugaydi shartli sana */
  doimiy?: boolean;
}

/** Foydalanuvchining hozirgi faol tarifi (eng yuqori daraja) */
export async function joriyTarif(userId: number) {
  const r = await prisma.obuna.findMany({ where: { userId, tugaydi: { gt: new Date() } }, select: { tarif: true, tugaydi: true } });
  let eng: JoriyTarif | null = null;
  for (const o of r) {
    const t = tarifTop(o.tarif);
    if (!t) continue;
    if (!eng || t.daraja > eng.daraja || (t.daraja === eng.daraja && o.tugaydi > eng.tugaydi)) eng = { kod: t.kod, nom: t.nom, daraja: t.daraja, tugaydi: o.tugaydi };
  }
  return eng;
}

/** Telefon raqami → +998XXXXXXXXX (routes/user.ts dagi normPhone bilan bir xil qoida); noto'g'ri — null */
export function telefonNorm(raw: unknown): string | null {
  let d = String(raw ?? '').replace(/\D/g, '');
  if (d.length === 9) d = '998' + d;
  return d.startsWith('998') && d.length === 12 ? '+' + d : null;
}

/** Ustozlar — bepul doimiy Premium raqamlari (BepulPremium). Admin o'zgartirsa: bepulPremiumRaqamlar.tozala() */
export const bepulPremiumRaqamlar = keshla(60_000, async () =>
  new Set((await prisma.bepulPremium.findMany({ select: { phone: true } })).map((x) => x.phone)));

/** Muddatsiz tarif uchun shartli tugash sanasi (eski ilovalar "… gacha" deb ko'rsatadi) */
const DOIMIY_SANA = new Date('2099-12-31T00:00:00Z');

/** Xodimlar (owner/admin) hammasini ko'radi; ustozlar (BepulPremium raqami) — Premium, muddatsiz */
export async function tarifDarajasi(userId: number): Promise<{ daraja: number; joriy: JoriyTarif | null; ustoz: boolean }> {
  const [u, joriy, bepul] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { role: true, phone: true } }),
    joriyTarif(userId),
    bepulPremiumRaqamlar(),
  ]);
  const xodim = u?.role === 'owner' || u?.role === 'admin';
  const ustoz = !!u?.phone && bepul.has(u.phone);
  if (ustoz && (!joriy || joriy.daraja < 3)) {
    return { daraja: 3, joriy: { kod: 'premium', nom: 'Premium', daraja: 3, tugaydi: DOIMIY_SANA, doimiy: true }, ustoz };
  }
  return { daraja: xodim ? 3 : joriy?.daraja ?? 0, joriy, ustoz };
}

/** Obuna yaratish: shu tarif hali faol bo'lsa — muddat uning oxiridan uzayadi (tx — tranzaksiya yoki prisma) */
export async function obunaQosh(
  tx: Pick<typeof prisma, 'obuna'>, userId: number, tarif: TarifKod, oy: number, narx: number, izoh: string,
) {
  const oxirgi = await tx.obuna.findFirst({ where: { userId, tarif, tugaydi: { gt: new Date() } }, orderBy: { tugaydi: 'desc' } });
  const boshlandi = oxirgi ? oxirgi.tugaydi : new Date();
  const tugaydi = new Date(boshlandi);
  tugaydi.setMonth(tugaydi.getMonth() + oy);
  return tx.obuna.create({ data: { userId, tarif, boshlandi, tugaydi, narx, izoh: izoh.slice(0, 300) } });
}

/**
 * Tarifni yoqish — admin "Yoqish" va onlayn to'lov (Payme/Click, 2026-12-11) uchun umumiy (tx — tranzaksiya ichida).
 * To'lovchiga obuna (summa shunda); Do'stlar tarifida ro'yxatdan o'tgan do'stlarga ham obuna (summa 0, izohda to'lovchi),
 * o'tmaganlariga — KutilayotganObuna (shu raqam bilan ro'yxatdan o'tganda yoqiladi). Izoh matnlari "To'lovlarim"da
 * tahlil qilinadi ("Do‘stlar tarifi …", "to‘lovchi ID N") — o'zgartirilmasin.
 */
export async function tarifniYoq(
  tx: Pick<typeof prisma, 'obuna' | 'kutilayotganObuna'>,
  p: { userId: number; t: Tarif; oy: number; dostlar: boolean; narx: number; dostIdlar: number[]; kutadigan: string[]; izoh: string },
) {
  const dostlar = p.dostlar && !!p.t.dostlar;
  const guruh = dostlar ? `Do‘stlar tarifi (${1 + p.dostIdlar.length + p.kutadigan.length}/${p.t.dostlar!.odam})` : '';
  const dostIzoh = [`${guruh} — to‘lovchi ID ${p.userId}`, p.izoh].filter(Boolean).join('. ');
  const asosiy = await obunaQosh(tx, p.userId, p.t.kod, p.oy, p.narx, [guruh && guruh + ' — to‘lovchi', p.izoh].filter(Boolean).join('. '));
  const obunalar = [asosiy.id];
  const kutilayotgan: number[] = [];
  if (dostlar) {
    for (const d of p.dostIdlar) obunalar.push((await obunaQosh(tx, d, p.t.kod, p.oy, 0, dostIzoh)).id);
    for (const phone of p.kutadigan) {
      const k = await tx.kutilayotganObuna.create({ data: { phone, tarif: p.t.kod, oy: p.oy, izoh: dostIzoh.slice(0, 300), tolovchiId: p.userId } });
      kutilayotgan.push(k.id);
    }
  }
  return { asosiy, obunalar, kutilayotgan };
}

/**
 * Do'stlar tarifi: to'lovchi yozgan, lekin to'lov paytida hali ro'yxatdan o'tmagan do'st shu raqam bilan
 * ro'yxatdan o'tdi — kutayotgan obunalari yoqiladi (muddat hozirdan). Ro'yxatdan o'tishda chaqiriladi.
 */
export async function kutilayotganObunalarniYoq(userId: number, phone: string | null) {
  if (!phone) return 0;
  const kut = await prisma.kutilayotganObuna.findMany({ where: { phone }, orderBy: { id: 'asc' } });
  for (const k of kut) {
    const t = tarifTop(k.tarif);
    await prisma.$transaction(async (tx) => {
      if (t) await obunaQosh(tx, userId, t.kod, k.oy, 0, k.izoh);
      await tx.kutilayotganObuna.delete({ where: { id: k.id } });
    });
  }
  return kut.length;
}

/* ── Media kaliti: <audio>/<video> sarlavha yubora olmaydi, shuning uchun manzilga ?k= qo'shiladi.
   Kalitda foydalanuvchi va tarif darajasi imzolangan, 24 soat amal qiladi. */
const imzo = (s: string) => crypto.createHmac('sha256', JWT_SECRET).update('media:' + s).digest('base64url').slice(0, 22);

export function mediaKalit(userId: number, daraja: number) {
  const tugash = Math.floor(Date.now() / 1000) + 24 * 3600;
  const asos = `${userId}.${daraja}.${tugash}`;
  return `${asos}.${imzo(asos)}`;
}

/** Kalitdan ruxsat darajasi (yaroqsiz yoki muddati o'tgan — 0) */
export function kalitDarajasi(k: unknown): number {
  if (typeof k !== 'string') return 0;
  const q = k.split('.');
  if (q.length !== 4) return 0;
  const asos = q.slice(0, 3).join('.');
  const kut = imzo(asos);
  if (q[3].length !== kut.length || !crypto.timingSafeEqual(Buffer.from(q[3]), Buffer.from(kut))) return 0;
  if (Number(q[2]) * 1000 < Date.now()) return 0;
  return Math.max(0, Math.min(3, Number(q[1]) || 0));
}

/* ── Ilova matnlari (admin tahrirlaydi) ── */
export interface Bayram { sana: string; nom: string; matn: string }
export interface IlovaMatnlar {
  bayramlar: Bayram[];
  eslatmalar: { matn: string; taqiq?: boolean }[];
  reklama: string;
  otkazish: string;
}

export const STANDART_MATNLAR: IlovaMatnlar = {
  // sana: "MM-DD" (har yili) yoki "YYYY-MM-DD" (hayitlar — sanasi har yili o'zgaradi, admin kiritadi)
  bayramlar: [
    { sana: '01-01', nom: 'Yangi yil', matn: 'Autostart jamoasi sizni Yangi yil bilan chin qalbdan tabriklaydi! Yangi yilda guvohnomangizni qo‘lga kiritishingizni tilaymiz.' },
    { sana: '01-14', nom: 'Vatan himoyachilari kuni', matn: 'Vatan himoyachilari kuni muborak! Autostart jamoasi sizga tinchlik, sog‘lik va yo‘llarda omad tilaydi.' },
    { sana: '03-08', nom: 'Xalqaro xotin-qizlar kuni', matn: 'Aziz opa-singillar, 8-mart bayramingiz muborak! Autostart jamoasi sizga baxt, sog‘lik va xavfsiz yo‘llar tilaydi.' },
    { sana: '03-21', nom: 'Navro‘z bayrami', matn: 'Navro‘z bayrami muborak! Bahor kabi yangilanish, maqsadlaringizga erishishingizni tilaymiz. Autostart jamoasi.' },
    { sana: '05-09', nom: 'Xotira va qadrlash kuni', matn: 'Xotira va qadrlash kuni. Ota-bobolarimiz xotirasi oldida bosh egamiz. Autostart jamoasi.' },
    { sana: '09-01', nom: 'Mustaqillik kuni', matn: 'Mustaqillik bayramingiz muborak! Autostart jamoasi sizga yorug‘ kelajak va omad tilaydi.' },
    { sana: '10-01', nom: 'O‘qituvchi va murabbiylar kuni', matn: 'Ustozlar bayrami muborak! Barcha ustozlarimizga, jumladan Autostart ustozlariga minnatdorchilik bildiramiz.' },
    { sana: '12-08', nom: 'Konstitutsiya kuni', matn: 'Konstitutsiya kuni muborak! Qonunlarga, jumladan yo‘l harakati qoidalariga amal qilaylik. Autostart jamoasi.' },
  ],
  eslatmalar: [
    { matn: 'Hurmatli foydalanuvchi! Yo‘l harakati qoidalarini o‘rganmasdan va haydovchilik guvohnomasiga ega bo‘lmasdan rulga aslo o‘tirmang!', taqiq: true },
    { matn: 'Piyoda yurganda yo‘lning belgilangan qismidan (piyodalar yo‘lakchasidan) o‘ting.' },
    { matn: 'Avtomashinadan chiqindi uloqtirmang! Bu eng madaniyatsizlik belgisi. Chiqindilarni mashinada yig‘ib, belgilangan joyga tashlang.' },
    { matn: 'Jamoat transportida o‘zingizdan kattalar va ayollarga joy bering.' },
    { matn: 'Farzandingiz yoki 14 yoshgacha ukangizni avtomobilning old o‘rindig‘iga o‘tkazmang.' },
    { matn: 'Agar haydovchi bo‘lsangiz, yo‘llarda belgilangan tezlikka amal qiling.' },
  ],
  // {tarif} — har kuni almashadi (Standart, Silver, Premium)
  reklama: 'Hurmatli obunachi! Bizda 1000 ga yaqin foydalanuvchilar {tarif} tarifini sotib olib, natijalarga tez erishib haydovchi bo‘lishdi.',
  // {kun} — "bir", "ikki" ... "o‘n" (10 dan ko'p bo'lsa — raqam)
  otkazish: 'Siz {kun} kun o‘tkazib yubordingiz. Eslab qoling: natijaga erishish uchun har kunlik bardavomlik zarur.',
};

/** Admin sozlamasini standart bilan birlashtirish */
export function matnlarBirlashtir(s: any): IlovaMatnlar {
  const st = STANDART_MATNLAR;
  if (!s || typeof s !== 'object') return st;
  const matn = (x: any, d: string) => (typeof x === 'string' && x.trim() ? x.slice(0, 600) : d);
  return {
    bayramlar: Array.isArray(s.bayramlar)
      ? s.bayramlar.filter((b: any) => typeof b?.sana === 'string' && /^(\d{4}-)?\d{2}-\d{2}$/.test(b.sana) && typeof b?.matn === 'string' && b.matn.trim())
        .slice(0, 40).map((b: any) => ({ sana: b.sana, nom: String(b.nom || '').slice(0, 80), matn: b.matn.slice(0, 600) }))
      : st.bayramlar,
    eslatmalar: Array.isArray(s.eslatmalar)
      ? s.eslatmalar.filter((e: any) => typeof e?.matn === 'string' && e.matn.trim()).slice(0, 40).map((e: any) => ({ matn: e.matn.slice(0, 400), taqiq: !!e.taqiq }))
      : st.eslatmalar,
    reklama: matn(s.reklama, st.reklama),
    otkazish: matn(s.otkazish, st.otkazish),
  };
}

export const ilovaMatnlari = keshla(60_000, async () => {
  const r = await prisma.ilovaSozlama.findUnique({ where: { id: 1 } });
  return matnlarBirlashtir(r?.data);
});
