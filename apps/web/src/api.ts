import { Capacitor } from '@capacitor/core';
import { DARAJA_OSHDI, darajaIndeksi } from './ilova/darajalar';
import { tarifniYoz, tarifniTozala, kalitli, kalitEskirdimi, type Tarif, type TarifKod, type TarifHolat } from './tarif/holat';

const API = (import.meta as any).env?.VITE_API || '/api';

let token = localStorage.getItem('yhq_token') || '';

export function setToken(t: string) {
  token = t;
  localStorage.setItem('yhq_token', t);
  tokenniZaxirala(t);
}

/*
 * Mobil ilovada token qo'shimcha ravishda Capacitor Preferences'da (Android
 * SharedPreferences) saqlanadi: WebView xotirasi tozalansa ham ilova login
 * so'ramaydi. Saytda bu funksiyalar hech narsa qilmaydi.
 */
function tokenniZaxirala(t: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return Promise.resolve();
  return import('@capacitor/preferences')
    .then(({ Preferences }) => (t ? Preferences.set({ key: 'yhq_token', value: t }) : Preferences.remove({ key: 'yhq_token' })))
    .then(() => {})
    .catch(() => {});
}
/** Ilova ochilganda: localStorage'da token bo'lmasa zaxiradan tiklaydi */
export async function tokenniTikla() {
  if (!Capacitor.isNativePlatform() || token) return;
  try {
    const { Preferences } = await import('@capacitor/preferences');
    const { value } = await Preferences.get({ key: 'yhq_token' });
    if (value) {
      token = value;
      localStorage.setItem('yhq_token', value);
    }
  } catch { /* zaxira yo'q */ }
}
export function hasToken() {
  return !!token;
}
export function authToken() {
  return token;
}
export function clearToken() {
  token = '';
  localStorage.removeItem('yhq_token');
  tokenniZaxirala('');
  localStorage.removeItem(ROLE_KEY);
  oxirginiTozala(); // boshqa foydalanuvchi kirsa, avvalgisining raqamlari ko'rinmasin
  tarifniTozala(); // ... va tarifi ham
  try { localStorage.removeItem('yhq_daraja'); } catch { /* ignore */ }
  notifyAdminChanged();
}

/**
 * Hisobdan chiqish (ilova "Chiqish" tugmasi): token, rol, admin tokeni tozalanadi. Ilovada token
 * zaxirasi (Preferences) o'chishi KUTILADI — aks holda ilova qayta ochilganda eski token
 * zaxiradan tiklanib (tokenniTikla), foydalanuvchi yana kirib qolardi.
 */
export async function hisobdanChiqish() {
  clearToken();
  forgetAdmin();
  try { localStorage.removeItem('yhq_entered'); } catch { /* ignore */ }
  // Guvohnomaning faqat telefonda turadigan qismi (JShShIR, raqam — ilova/guvohnoma) — shaxsga doir, qolmasin
  try {
    Object.keys(localStorage).filter((k) => k.startsWith('yhq_guvohnoma_')).forEach((k) => localStorage.removeItem(k));
  } catch { /* ignore */ }
  await tokenniZaxirala('');
}

/**
 * Foydalanuvchi roli — /me javobidan olinadi va menyuni ko'rsatish uchun
 * keshlanadi. Bu FAQAT UI keshi: huquq bermaydi, API har so'rovda role'ni
 * bazadan tekshiradi (auth.ts -> checkRole).
 *
 *   owner — to'liq huquq: savollar + rollarni tayinlash
 *   admin — faqat savollarni ko'rish/qo'shish/tahrirlash
 *   user  — oddiy talaba
 */
export type Role = 'owner' | 'admin' | 'user';
export const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', admin: 'Admin', user: 'Talaba' };

const ROLE_KEY = 'yhq_role';
export function userRole(): Role {
  const r = localStorage.getItem(ROLE_KEY);
  return r === 'owner' || r === 'admin' ? r : 'user';
}
/** Rollarni tayinlay oladimi — faqat owner */
export function isOwner() {
  return userRole() === 'owner';
}
/** Savollar bo'limiga kira oladimi — owner yoki admin */
export function canManageQuestions() {
  const r = userRole();
  return r === 'owner' || r === 'admin';
}
function rememberRole(role: unknown) {
  const r: Role = role === 'owner' || role === 'admin' ? role : 'user';
  if (localStorage.getItem(ROLE_KEY) === r) return;
  try { localStorage.setItem(ROLE_KEY, r); } catch { /* ignore */ }
  notifyAdminChanged(); // menyu darhol yangilansin
}

/* ==================== OFFLINE ====================
 * Mobil ilovada internet doim ham bo'lmaydi (metro, qishloq, trafik tugagan).
 * Shuning uchun:
 *   1) muvaffaqiyatli GET javoblari qurilmada saqlanadi va tarmoq ishlamaganda
 *      o'shandan beriladi — test yechish davom etaveradi;
 *   2) yuborilmagan javoblar navbatga tushadi va tarmoq tiklanganda jo'natiladi.
 * Server javob bergan xatolar (401, 404...) bunga kirmaydi — ular oddiy xato.
 */
const KESH = 'yhq_kesh_';
const NAVBAT = 'yhq_navbat';

/**
 * Offline faqat MOBIL ILOVADA ishlaydi. Saytda hech narsa o'zgarmasin:
 * brauzerda kesh ham, navbat ham yo'q — avvalgidek to'g'ridan-to'g'ri server.
 */
const ilovaIchida = Capacitor.isNativePlatform();
/** Javob ilovadan berilyaptimi (dev'da brauzerdagi ilova ko'rinishi ham) — server "ilova" deb belgilaydi */
const ilovaManbasi = () => {
  if (ilovaIchida) return true;
  try {
    return !!(import.meta as any).env?.DEV && localStorage.getItem('yhq_ilova_preview') === '1';
  } catch {
    return false;
  }
};

/**
 * Daraja kuzatuvi (faqat ilovada): oxirgi ko'rilgan daraja eslab qolinadi. Yangi daraja oldingisidan
 * yuqori bo'lsa — tabrik hodisasi (ilova/DarajaTabrik.tsx). Birinchi marta (yoki eski daraja nomlari)
 * faqat eslab qolinadi — hamma birdaniga tabrik ko'rmasin.
 */
const DARAJA_KALIT = 'yhq_daraja';
export function darajaniKuzat(nom?: string) {
  if (!nom || !ilovaManbasi()) return;
  const yangi = darajaIndeksi(nom);
  if (yangi < 0) return;
  let oldin: string | null = null;
  try {
    oldin = localStorage.getItem(DARAJA_KALIT);
    localStorage.setItem(DARAJA_KALIT, nom);
  } catch { return; }
  const eski = darajaIndeksi(oldin);
  if (oldin && eski >= 0 && yangi > eski) window.dispatchEvent(new CustomEvent(DARAJA_OSHDI, { detail: { nom } }));
}

/** Server javob bergan xatomi (true) yoki internet yo'qmi (false) */
const serverXatosi = (e: any) => !!e?.serverdan;

function keshYoz(path: string, data: any) {
  if (!ilovaIchida) return;
  let matn = '';
  try { matn = JSON.stringify(data); } catch { return; }
  // Juda katta javob (masalan "barcha savollar") xotirani to'ldirib, token va
  // sozlamalarni yozishga joy qoldirmasligi mumkin — uni keshlamaymiz.
  if (matn.length > 2_000_000) return;
  try {
    localStorage.setItem(KESH + path, matn);
  } catch {
    // Joy tugadi — eski keshni tozalab bir marta qayta urinamiz
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith(KESH)) localStorage.removeItem(k);
      localStorage.setItem(KESH + path, matn);
    } catch { /* baribir sig'madi — keshsiz ishlayveramiz */ }
  }
}
function keshOqi(path: string): any | null {
  if (!ilovaIchida) return null;
  try {
    const r = localStorage.getItem(KESH + path);
    return r ? JSON.parse(r) : null;
  } catch { return null; }
}

/*
 * Oxirgi javob (Bosh sahifa, Testlar, Profil): ekran ochilishi bilan oxirgi ma'lum raqamlar
 * darhol chiziladi, yangisi serverdan orqada keladi va almashtiradi — har safar "0" ko'rinib,
 * 1-2 soniyadan keyin to'lmaydi. Xotirada (Map) va ilovada localStorage'da (ilova qayta
 * ochilganda ham). Chiqishda (clearToken) tozalanadi.
 */
const OXIRGI = 'yhq_oxirgi_';
const oxirgi = new Map<string, any>();
function oxirgiYoz(nom: string, data: any) {
  oxirgi.set(nom, data);
  if (!ilovaIchida) return;
  try { localStorage.setItem(OXIRGI + nom, JSON.stringify(data)); } catch { /* joy yo'q — faqat xotirada */ }
}
export function oxirgiJavob<T = any>(nom: 'me' | 'ballMen'): T | null {
  if (oxirgi.has(nom)) return oxirgi.get(nom);
  if (!ilovaIchida) return null;
  try {
    const r = localStorage.getItem(OXIRGI + nom);
    return r ? JSON.parse(r) : null;
  } catch { return null; }
}
function oxirginiTozala() {
  oxirgi.clear();
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(OXIRGI)) localStorage.removeItem(k);
  } catch { /* ignore */ }
}

/** Keshlangan savollar orasidan bittasini topish — offline baholash uchun */
function keshdanSavol(id: number): any | null {
  for (const k of Object.keys(localStorage)) {
    if (!k.startsWith(KESH + '/questions')) continue;
    try {
      const arr = JSON.parse(localStorage.getItem(k) || 'null');
      const q = Array.isArray(arr) ? arr.find((x: any) => x?.id === id) : null;
      if (q) return q;
    } catch { /* buzilgan yozuv */ }
  }
  return null;
}

function navbatniOqi(): any[] {
  try { return JSON.parse(localStorage.getItem(NAVBAT) || '[]'); } catch { return []; }
}
function navbatgaQosh(body: any) {
  const n = navbatniOqi();
  n.push(body);
  try { localStorage.setItem(NAVBAT, JSON.stringify(n.slice(-500))); } catch { /* ignore */ }
}

let yuborilyapti = false;
/** Navbatda turgan javoblarni serverga jo'natish (tarmoq tiklanganda) */
export async function navbatniYubor() {
  if (!ilovaIchida || yuborilyapti || !token) return;
  const n = navbatniOqi();
  if (!n.length) return;
  yuborilyapti = true;
  try {
    const qolgan: any[] = [];
    for (const body of n) {
      try {
        await req('/answers', { method: 'POST', body: JSON.stringify(body) });
      } catch (e) {
        // Internet yana uzilsa — qolganini keyingi safar yuboramiz
        if (!serverXatosi(e)) { qolgan.push(body); break; }
        // Server rad etgan javob (savol o'chirilgan bo'lsa) — tashlab ketamiz
      }
    }
    localStorage.setItem(NAVBAT, JSON.stringify(qolgan));
  } finally {
    yuborilyapti = false;
  }
}

// kesh=false — jonli holat (Oktagon jangi): eski nusxa qaytarilmaydi va har
// soniyalik so'rov keshga yozilmaydi
async function req(path: string, opts: RequestInit = {}, kesh = true) {
  const metod = String(opts.method || 'GET').toUpperCase();
  try {
    const res = await fetch(API + path, {
      ...opts,
      headers: {
        // FormData (rasm yuklash) — Content-Type'ni brauzer o'zi qo'yadi (boundary bilan)
        ...(opts.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers || {}),
      },
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const err: any = new Error(body.error || res.statusText);
      err.serverdan = true; // server javob berdi — keshga tushmaymiz
      err.status = res.status; // 401/403 — token yaroqsiz; boshqasi — vaqtinchalik xato
      err.body = body; // qo'shimcha maydonlar (masalan, ustoz guruhlari ro'yxati)
      throw err;
    }
    const data = await res.json();
    if (metod === 'GET' && kesh) keshYoz(path, data);
    return data;
  } catch (e) {
    if (metod === 'GET' && kesh && !serverXatosi(e)) {
      const k = keshOqi(path);
      if (k !== null) return k; // internet yo'q — oxirgi nusxadan beramiz
    }
    throw e;
  }
}

/* ---------- Daraja tizimi ---------- */
export interface BallMen {
  id: number;
  ism: string;
  qoshilgan: string;
  ball: number;
  daraja: { nom: string; dan: number; keyingi: { nom: string; dan: number } | null; pilotShart?: boolean };
  /** 2000 coindan keyin: Pilot uchun nechta savolga to'g'ri javob berilgan (jami — nashr qilingan savollar) */
  pilot?: { togri: number; jami: number } | null;
  streak: number;
  oxirgi7: number;
  /** Dunyo bo'yicha o'rin (coin yo'q bo'lsa null) */
  orin: number | null;
  /** Coin reytingidagi o'rin: Dunyo, O'zbekiston, viloyat, tuman (doirada bo'lmasa — null; eski server — dunyo yo'q) */
  orinlar?: { dunyo?: number | null; uzb: number | null; viloyat: number | null; tuman: number | null };
  hudud?: { viloyat: string | null; tuman: string | null };
  promoKod: string | null;
  taklif: { jami: number; tasdiqlangan: number };
  /** maktab — taklif qilingan do'st maktabga yozilganda (2026-12-01; eski serverda yo'q) */
  qiymatlar: Record<'javob' | 'faollik' | 'seriya' | 'shablon' | 'imtihon' | 'sharh' | 'nazariy' | 'video' | 'oktagonJang' | 'oktagonGalaba' | 'taklif', number> & { maktab?: number };
  tarix: { kun: string; sabab: string; miqdor: number; soni: number }[];
}

/* ---------- Reyting (coin) doira bo'yicha, taklif raqamlari, to'lovlarim (2026-11-30) ---------- */
export type ReytingDoira = 'dunyo' | 'uzb' | 'viloyat' | 'tuman';
export interface ReytingJavob {
  doira: ReytingDoira;
  hudud: { viloyat: string | null; tuman: string | null };
  /** Hudud tanlanmagan — viloyat/tuman reytingi yo'q */
  hududYoq?: boolean;
  /** Chet eldagi foydalanuvchi O'zbekiston reytingida emas */
  chetda?: boolean;
  jami: number;
  /** Sahifa boshi va yana borligi (2026-12-01) */
  dan?: number;
  keyingi?: boolean;
  men: { orin: number | null; ball: number };
  /** Guvohnomasini "Autostart ilovasidan foydalanib oldim" deb belgilaganlar soni (2026-12-10; eski serverda yo'q) */
  gvJami?: number;
  /** r — avatar rangi (0–7); gv — guvohnomani Autostart bilan olgan (✓) */
  top: { orin: number; ism: string; ball: number; men: boolean; r?: number; av?: string | null; gv?: boolean }[];
}
/** Haydovchilik guvohnomasi — serverdagi qismi (JShShIR va raqam faqat telefonda, ilova/guvohnoma) */
export interface GuvohnomaServer { berilgan: string; toifalar: string[] }
export interface TaklifRaqam { id: number; phone: string; holat: 'kutilmoqda' | 'otdi' | 'boshqa' }
export interface TolovlarJavob {
  tolovlar: { id: number; tarif: string; nom: string; boshlandi: string; tugaydi: string; narx: number; faol: boolean; dostHisobidan: boolean; dostlar: boolean }[];
  kutilmoqda: { id: number; nom: string; narx: number; sana: string; dostTelefonlar: string[] }[];
  /** Ustoz — bepul doimiy Premium */
  ustoz: boolean;
}
export interface UstozQator {
  id: number; phone: string; ism: string; createdAt: string;
  user: { id: number; firstName: string; phone: string | null } | null;
}

/* ---------- Oktagon (jang rejimi, faqat ilovada) ---------- */
export type OktagonDaraja = 'Bronza' | 'Kumush' | 'Oltin' | 'Brilliant';
export type OktagonNatija = 'galaba' | 'durang' | 'maglubiyat' | 'chiqdi';
export interface OktagonSavol {
  id: number;
  textLat: string;
  textCyr: string;
  textRus: string;
  imageUrl: string | null;
  options: { id: number; textLat: string; textCyr: string; textRus: string; isCorrect?: boolean }[];
}
export interface OktagonJang {
  id: number;
  holat: 'jang' | 'tugadi';
  savolSoni: number;
  qolganMs: number;
  men: { ism: string; ball: number; daraja: OktagonDaraja; javoblar: { i: number; togri: boolean; v?: number }[]; togri: number };
  raqib: { ism: string; bot: boolean; daraja: OktagonDaraja; javobSoni: number; javoblar?: { i: number; togri: boolean }[]; togri?: number };
  natija: { ozgarish: number; holat: OktagonNatija } | null;
  /** Oxirgi soniyalardagi emojilar; n — takrorlanmas raqam */
  emoji?: { n: number; men: boolean; e: string }[];
  savollar?: OktagonSavol[];
}
export const OKTAGON_EMOJILAR = ['👍', '😂', '😮', '😡', '🔥', '👏', '😎', '🤔'];
type Qidiruv = { holat: 'yoq' } | { holat: 'kutmoqda'; soniya: number } | { holat: 'topildi'; jangId: number };

export const oktagon = {
  men: (): Promise<{ ball: number; daraja: OktagonDaraja; janglar: number; onlayn: number }> => req('/oktagon/men', {}, false),
  qidir: (): Promise<Qidiruv> => req('/oktagon/qidir', { method: 'POST' }),
  qidiruv: (): Promise<Qidiruv> => req('/oktagon/qidir', {}, false),
  bekor: (): Promise<{ ok: boolean; jangId: number | null }> => req('/oktagon/qidir', { method: 'DELETE' }),
  jang: (id: number, savol = false): Promise<OktagonJang> =>
    req(`/oktagon/jang/${id}` + (savol ? '?savol=1' : ''), {}, false),
  javob: (id: number, i: number, variantId: number): Promise<{ togri?: boolean; togriVariant?: number | null; tugadi?: boolean }> =>
    req(`/oktagon/jang/${id}/javob`, { method: 'POST', body: JSON.stringify({ i, variantId }) }),
  chiqish: (id: number) => req(`/oktagon/jang/${id}/chiqish`, { method: 'POST' }),
  emoji: (id: number, e: string) => req(`/oktagon/jang/${id}/emoji`, { method: 'POST', body: JSON.stringify({ e }) }),
  /** Bot bilan — darhol yangi jang; odam bilan — raqib rozi bo'lguncha { kutmoqda } */
  qasos: (id: number): Promise<{ jangId?: number; kutmoqda?: boolean }> => req(`/oktagon/jang/${id}/qasos`, { method: 'POST' }),
  qasosHolat: (id: number): Promise<{ holat: 'yoq' | 'men' | 'raqib' | 'tayyor'; jangId?: number }> =>
    req(`/oktagon/jang/${id}/qasos`, {}, false),
  qasosBekor: (id: number) => req(`/oktagon/jang/${id}/qasos`, { method: 'DELETE' }),
  /** Do'stni chaqirish: 6 xonali kod */
  taklif: (): Promise<{ kod: string; qolganMs: number }> => req('/oktagon/taklif', { method: 'POST' }),
  taklifHolat: (): Promise<{ holat: 'yoq' } | { holat: 'kutmoqda'; kod: string; qolganMs: number } | { holat: 'topildi'; jangId: number }> =>
    req('/oktagon/taklif', {}, false),
  taklifBekor: (): Promise<{ ok: boolean; jangId: number | null }> => req('/oktagon/taklif', { method: 'DELETE' }),
  qoshil: (kod: string): Promise<{ jangId: number }> =>
    req('/oktagon/taklif/qoshil', { method: 'POST', body: JSON.stringify({ kod }) }),
  reyting: (): Promise<{ list: { orin: number; ism: string; ball: number; daraja: OktagonDaraja; janglar: number; men: boolean }[]; orin: number | null }> =>
    req('/oktagon/reyting', {}, false),
  janglarim: (): Promise<{ list: { id: number; sana: string; raqib: string; bot: boolean; menT: number; raqibT: number; ozgarish: number; natija: OktagonNatija }[] }> =>
    req('/oktagon/janglarim', {}, false),
};

export const api = {
  /** 3D simulyator: admin belgilagan sozlamalar (jarimalar, vaqt, mashqlar) */
  simSozlama: () => req('/sim/sozlama'),
  /** 3D simulyator: imtihon/mashq natijasini saqlash */
  simNatija: (n: any) => req('/sim/natija', { method: 'POST', body: JSON.stringify(n) }, false),
  simNatijalarim: () => req('/sim/natijalarim', {}, false),
  authTelegram: (initData: string) =>
    req('/auth/telegram', { method: 'POST', body: JSON.stringify({ initData }) }),
  // promo — do'stining promokodi (ilova); bo'sh bo'lsa yuborilmaydi
  register: (name: string, phone: string, password: string, email = '', promo = '') =>
    req('/auth/register', { method: 'POST', body: JSON.stringify({ name, phone, email, password, ...(promo ? { promo } : {}) }) }),
  /** Daraja tizimi: ball, daraja, streak, promokod, tarix */
  ballMen: async (): Promise<BallMen> => {
    const r = await req('/ball/men', {}, false);
    oxirgiYoz('ballMen', r);
    darajaniKuzat(r?.daraja?.nom); // yangi darajaga chiqqan bo'lsa — ilova tabrik ko'rsatadi
    return r;
  },
  /** Coin reytingi doira bo'yicha, sahifa-sahifa (dan — nechanchidan, 50 tadan) va mening o'rnim */
  ballReyting: (doira: ReytingDoira, dan = 0): Promise<ReytingJavob> => req(`/ball/reyting?doira=${doira}&dan=${dan}`, {}, false),
  /** Do'stni telefon raqami bilan taklif qilish */
  taklifRaqamlar: (): Promise<{ max: number; raqamlar: TaklifRaqam[] }> => req('/ball/taklif-raqamlar', {}, false),
  taklifRaqamQosh: (phone: string): Promise<TaklifRaqam> =>
    req('/ball/taklif-raqam', { method: 'POST', body: JSON.stringify({ phone }) }),
  taklifRaqamOchir: (id: number) => req('/ball/taklif-raqam/' + id, { method: 'DELETE' }),
  /** To'lovlarim: obunalar va kutilayotgan so'rovlar */
  tolovlar: (): Promise<TolovlarJavob> => req('/tarif/tolovlar', {}, false),
  /** Push-xabarnoma: qurilma tokeni (FCM) */
  pushToken: (token: string, platform: 'android' | 'ios') =>
    req('/me/push-token', { method: 'POST', body: JSON.stringify({ token, platform }) }, false),
  ballImtihon: (savollar: number[]) => req('/ball/imtihon', { method: 'POST', body: JSON.stringify({ savollar }) }),
  ballVideo: (lessonId: number) => req('/ball/video', { method: 'POST', body: JSON.stringify({ lessonId }) }),
  /** Savolning video sharhi oxirigacha ko'rildi — shablondagi hammasi ko'rilsa +20 coin */
  ballSharh: (questionId: number) => req('/ball/sharh', { method: 'POST', body: JSON.stringify({ questionId }) }, false),
  /** login — telefon yoki pochta */
  login: (login: string, password: string) =>
    req('/auth/login', { method: 'POST', body: JSON.stringify({ login, password }) }),
  me: async () => {
    // Statistika sayt va ilovada bir xil — barcha javoblar
    const r = await req('/me');
    rememberRole(r?.user?.role);
    oxirgiYoz('me', r);
    tarifniYoz(r?.tarif); // joriy tarif va media kaliti (audio/video uchun)
    return r;
  },
  /** Tariflar: ro'yxat, joriy tarif, media kaliti, kutilayotgan so'rov va to'lov uchun telefon */
  tarif: async (): Promise<TarifJavob> => {
    const r = await req('/tarif', {}, false);
    tarifniYoz(r);
    return r;
  },
  /** "Sotib olish": so'rov qoldiriladi — call-markaz bog'lanadi, to'lovdan keyin admin yoqadi.
   *  dostTelefonlar — Do'stlar tarifida do'stlar raqamlari (2 tagacha, 2026-11-30) */
  tarifSorov: (tarif: TarifKod, oy: 1 | 3 = 1, dostlar = false, dostTelefonlar: string[] = []): Promise<{ ok: boolean; kontakt: { telefon: string; tel: string }; dostTelefonlar?: string[] }> =>
    req('/tarif/sorov', { method: 'POST', body: JSON.stringify({ tarif, oy, dostlar, ...(dostlar ? { dostTelefonlar } : {}) }) }),
  /** Onlayn to'lov (Payme / Click, 2026-12-11): buyurtma yaratiladi, javobda to'lov sahifasi manzili (url) */
  tolovYarat: (d: { tarif: TarifKod; oy: 1 | 3; dostlar: boolean; dostTelefonlar: string[]; tizim: TolovTizim; ilova: boolean }): Promise<TolovBuyurtma & { kod: string; url: string }> =>
    req('/tarif/tolov', { method: 'POST', body: JSON.stringify(d) }),
  /** O'z buyurtmasi holati (ilova to'lovdan qaytganda) */
  tolovMeniki: (id: number): Promise<TolovBuyurtma & { kod: string }> => req('/tarif/tolov/' + id, {}, false),
  /** Qaytish sahifasi (/tolov/:kod) — kirmasdan ham ishlaydi */
  tolovHolat: (kod: string): Promise<TolovHolat> => req('/tolov/holat/' + encodeURIComponent(kod), {}, false),
  /** Bayram tabriklari, xavfsizlik eslatmalari, reklama va "o'tkazib yubordingiz" matni (admin tahrirlaydi) */
  matnlar: (): Promise<IlovaMatnlar> => req('/tarif/matnlar'),
  updateMe: (data: any) => req('/me', { method: 'PATCH', body: JSON.stringify(data) }),
  /** Haydovchilik guvohnomasi (2026-12-10): berilgan sana, toifalar, "Autostart ilovasidan foydalanib oldim";
   *  { guvohnoma: null } — o'chirish */
  guvohnomaSaqla: (d: (GuvohnomaServer & { autostart?: boolean }) | { guvohnoma: null }): Promise<{ user: any }> =>
    req('/me/guvohnoma', { method: 'PUT', body: JSON.stringify(d) }),
  /** Sessiyani uzaytirish — yangi token (ilova har ochilganda) */
  refresh: (): Promise<{ token: string }> => req('/auth/refresh', { method: 'POST' }),
  /** Akkauntni butunlay o'chirish (do'konlar talabi). Parol bo'lsa — tasdiq uchun. */
  deleteMe: (password = '') => req('/me', { method: 'DELETE', body: JSON.stringify({ password }) }),
  /** Savol muhokamasi (ilova) */
  comments: (questionId: number): Promise<CommentRow[]> => req(`/questions/${questionId}/comments`),
  addComment: (questionId: number, text: string): Promise<CommentRow> =>
    req(`/questions/${questionId}/comments`, { method: 'POST', body: JSON.stringify({ text }) }),
  deleteComment: (id: number) => req(`/comments/${id}`, { method: 'DELETE' }),
  reportComment: (id: number) => req(`/comments/${id}/report`, { method: 'POST' }),
  categories: () => req('/categories'),
  topics: () => req('/topics'),
  tickets: () => req('/tickets'),
  questions: (params: Record<string, string>) =>
    req('/questions?' + new URLSearchParams(params).toString()),
  /** Videosi bor shablonlar (test oynasidagi "Video" — savolning o'z videosi bo'lmasa shablon videosi) */
  shablonVideolar: (): Promise<{ list: { shablon: number; v: number }[] }> => req('/shablon-video', {}, false),
  /** Shablon videosi oxirigacha ko'rildi — shablon sharhi coini */
  shablonVideoKorildi: (n: number): Promise<{ ok: boolean; ball: number }> => req(`/shablon-video/${n}/korildi`, { method: 'POST' }, false),
  /** Smart darslar ro'yxati va bitta dars (testlar faqat Premium'da) */
  smartRoyxat: (): Promise<{ list: SmartDarsQisqa[] }> => req('/smart', {}, false),
  smartDars: (id: number): Promise<SmartDarsToliq> => req('/smart/' + id, {}, false),
  smartKorildi: (id: number): Promise<{ ok: boolean; ball: number }> => req(`/smart/${id}/korildi`, { method: 'POST' }, false),
  /** Darslik (nazariy darslar): boblar va e'lon qilingan darslar; qulf — tarif yetmaydi. Internet yo'qda oxirgi nusxa */
  darslik: (): Promise<{ boblar: DarslikBobQisqa[] }> => req('/darslik'),
  darslikDars: (id: number): Promise<DarslikDars> => req('/darslik/' + id),
  /** Darslik ichidan atama/so'z bo'yicha qidiruv (2026-12-10): jumlalar; sozlar — serverdagi lotincha ko'rinishi (belgilash uchun) */
  darslikQidir: (q: string): Promise<DarslikQidiruv> => req('/darslik/qidir?q=' + encodeURIComponent(q), {}, false),
  /** Avatar: o'z rasmi (FormData 'rasm') yoki tayyor avatar kaliti (null — olib tashlash) */
  avatarYukla: (file: File): Promise<{ avatarUrl: string }> => {
    const fd = new FormData();
    fd.append('rasm', file);
    return req('/me/avatar', { method: 'POST', body: fd });
  },
  avatarTanla: (kalit: string | null): Promise<{ avatarUrl: string | null }> =>
    req('/me/avatar', { method: 'PUT', body: JSON.stringify({ kalit }) }),
  /** Dars jadvali (nazariy/amaliy kunlari va soati) — push-eslatma uchun */
  darsJadvali: (): Promise<{ jadval: DarsJadvali | null }> => req('/me/dars-jadvali', {}, false),
  darsJadvaliSaqla: (jadval: DarsJadvali | null): Promise<{ jadval: DarsJadvali | null }> =>
    req('/me/dars-jadvali', { method: 'PUT', body: JSON.stringify({ jadval }) }),
  /** Savollar ichidan qidiruv (matn va variantlar bo'yicha, 2026-12-03) */
  qidiruv: (q: string): Promise<{ list: QidiruvNatija[] }> => req('/qidiruv?q=' + encodeURIComponent(q), {}, false),
  /* Avtomaktab (2026-12-04): ustoz arizasi, guruhlar, o'quvchi sahifasi */
  avtomaktab: (): Promise<AvtomaktabHolat> => req('/avtomaktab'),
  /** Ustoz arizasi yoki (ustoz bo'lsa) profilini yangilash; telefon — o'quvchilar ustozni shu raqam bo'yicha topadi */
  ustozAriza: (ism: string, maktab: string, telefon: string): Promise<{ ariza: AvtomaktabHolat['ariza']; ustoz?: boolean }> =>
    req('/avtomaktab/ariza', { method: 'POST', body: JSON.stringify({ ism, maktab, telefon }) }),
  /** Ustozni raqami (kamida 4 raqam) yoki ismi bo'yicha qidirish (2026-12-10) */
  ustozQidir: (q: string): Promise<{ list: UstozTopilgan[] }> => req('/ustozlar/qidir?q=' + encodeURIComponent(q), {}, false),
  /** Topilgan ustoz guruhiga qo'shilish: 402 — Premium kerak; 409 — boshqa guruhda; 400 + guruhlar — guruhni tanlash */
  ustozgaQoshil: (id: number, guruhId?: number, almashtir = false): Promise<{ guruh: { id: number; nom: string } }> =>
    req(`/ustozlar/${id}/qoshil`, { method: 'POST', body: JSON.stringify({ guruhId, almashtir }) }),
  guruhim: (): Promise<Guruhim> => req('/guruhim'),
  /** Avtomaktab (ERP) guruhi sahifasi — guruhdoshlar reytingi */
  guruhimGuruh: (): Promise<ErpGuruhSahifa> => req('/guruhim/guruh'),
  /** Boshqa guruhda bo'lsa — 409 (xato matnida joriy guruh nomi), almashtir: true bilan qayta yuboriladi */
  guruhgaQoshil: (kod: string, almashtir = false): Promise<{ guruh: { id: number; nom: string } }> =>
    req('/guruhim/qoshil', { method: 'POST', body: JSON.stringify({ kod, almashtir }) }),
  guruhdanChiq: () => req('/guruhim/chiq', { method: 'POST' }),
  guruhlar: (): Promise<GuruhlarJavob> => req('/guruhlar'),
  guruhOch: (nom: string, imtihon: string | null): Promise<GuruhQisqa> =>
    req('/guruhlar', { method: 'POST', body: JSON.stringify({ nom, imtihon }) }),
  guruh: (id: number): Promise<GuruhBatafsil> => req('/guruhlar/' + id),
  guruhTahrir: (id: number, data: { nom?: string; imtihon?: string | null; yangiKod?: boolean }): Promise<{ id: number; nom: string; kod: string; imtihon: string | null }> =>
    req('/guruhlar/' + id, { method: 'PATCH', body: JSON.stringify(data) }),
  guruhOchir: (id: number) => req('/guruhlar/' + id, { method: 'DELETE' }),
  guruhOquvchi: (id: number, oid: number): Promise<{
    guruh: { id: number; nom: string; soni: number }; qoshilgan: string; orin: number; oquvchi: OquvchiBatafsil;
    /** Eski serverda yo'q */
    tahlil?: OquvchiTahlil;
  }> => req(`/guruhlar/${id}/oquvchi/${oid}`),
  guruhdanOchir: (id: number, oid: number) => req(`/guruhlar/${id}/oquvchi/${oid}`, { method: 'DELETE' }),
  /** Haqiqiy imtihon tugadi — natija (o'tdi/o'tmadi) server tomonidan javoblardan hisoblanadi */
  imtihonNatija: (savollar: number[], boshlandi: number, kalit: string) =>
    req('/imtihon/natija', { method: 'POST', body: JSON.stringify({ savollar, boshlandi, kalit }) }),
  /** imtihon: true — haqiqiy imtihon rejimi (coin berilmaydi). Javobda coin — shu javob uchun berilgan coin */
  answer: async (asl: { questionId: number; chosen: number[]; timeMs: number; imtihon?: boolean }): Promise<{
    isCorrect: boolean; correctOptionIds: number[]; coin?: number; offline?: boolean;
  }> => {
    // Ilovadan kelgan javob belgilanadi; saytda so'rov avvalgidek
    const body = ilovaManbasi() ? { ...asl, manba: 'ilova' } : asl;
    try {
      const r = await req('/answers', { method: 'POST', body: JSON.stringify(body) });
      navbatniYubor(); // aloqa bor ekan, kutib turganlarini ham jo'natamiz
      return r;
    } catch (e) {
      if (serverXatosi(e) || !ilovaIchida) throw e;
      // Internet yo'q: savol keshda bo'lsa o'zimiz baholaymiz, javob navbatga tushadi.
      const q = keshdanSavol(body.questionId);
      if (!q?.options) throw e;
      const togri: number[] = q.options.filter((o: any) => o.isCorrect).map((o: any) => o.id);
      const tanlangan = [...body.chosen].sort();
      const isCorrect =
        togri.length === tanlangan.length && [...togri].sort().every((id, i) => id === tanlangan[i]);
      navbatgaQosh(body);
      return { isCorrect, correctOptionIds: togri, offline: true };
    }
  },
  mistakes: () => req('/mistakes'),
  rating: (limit = 100): Promise<{ list: RatingRow[]; meId: number }> =>
    req('/rating?limit=' + limit),
  /** To'liq reyting sahifasi: doira bo'yicha, sahifa-sahifa (2026-12-01 — avval faqat 200 ta) */
  ratingSahifa: (doira: ReytingDoira, dan = 0): Promise<RatingSahifa> =>
    req(`/rating?doira=${doira}&dan=${dan}&soni=50`),
  solved: () => req('/solved'),
  /**
   * Har savol bo'yicha OXIRGI javobim — yengil ro'yxat (savolning o'zisiz).
   * Test oynasi shu bilan yechilgan savollarni tiklaydi.
   */
  myAnswers: (): Promise<{
    list: Array<{ questionId: number; chosen: number[]; isCorrect: boolean }>;
  }> => req('/progress/answers'),
  /** Har shablon bo'yicha progress (yechilgan va to'g'ri javoblar) */
  // Sayt va ilovada bir xil — barcha javoblar
  shablonProgress: (): Promise<{ list: ShablonProgress[] }> =>
    req('/progress/shablon'),
  /** Hozir nechta foydalanuvchi ishlayapti (oxirgi 5 daqiqada faol) */
  online: (): Promise<{ count: number; minutes: number; list?: OnlineRow[] }> => req('/online'),
  /** Aloqa formasi — kirmagan mehmon ham yubora oladi */
  contact: (b: { name: string; phone: string; subject: string; text: string }) =>
    req('/contact', { method: 'POST', body: JSON.stringify(b) }),
  dailyStats: (days = 7): Promise<{ list: DailyStat[]; best: number | null; worst: number | null }> =>
    req('/stats/daily?days=' + days),
  bookmarks: (): Promise<number[]> => req('/bookmarks'),
  toggleBookmark: (id: number) => req('/bookmarks/' + id, { method: 'POST' }),
  signs: () => req('/signs'),
  /** Aloqa sahifasidagi aksiyalar (faqat faollari) */
  aksiyalar: (): Promise<Aksiya[]> => req('/aksiyalar'),
  complaint: (questionId: number, reason: string) =>
    req('/complaints', { method: 'POST', body: JSON.stringify({ questionId, reason }) }),
  /** Amaliy mashg'ulotlar — faqat e'lon qilinganlari */
  lessons: (category = ''): Promise<{ list: Lesson[]; counts: Record<string, number> }> =>
    req('/lessons' + (category ? '?category=' + encodeURIComponent(category) : '')),
};

/** Video manzili — <video src> uchun. Token talab qilmaydi (savol rasmi kabi). */
/**
 * Dars videosi. Mobil ilovada `?mobil=1` qo'shiladi — server siqilgan nusxani
 * beradi (tayyor bo'lmasa aslini). Saytda manzil avvalgidek qoladi.
 */
/**
 * Serverdan kelgan nisbiy manzilni (masalan `/api/questions/5/image`) ilovada
 * to'liq manzilga aylantiradi.
 *
 * Ilovada sahifa `https://localhost` dan ochiladi — nisbiy manzil serverga emas,
 * ilovaning ichiga qarab ketadi va rasm/ovoz topilmaydi. Saytda esa manzil
 * o'zgarishsiz qoladi.
 */
export function mediaUrl(u?: string | null): string | undefined {
  if (!u) return undefined;
  if (/^[a-z][a-z0-9+.-]*:/i.test(u) || u.startsWith('//')) return u; // http(s):, data:, blob:
  if (!ilovaIchida) return u;
  return API.replace(/\/api\/?$/, '') + (u.startsWith('/') ? u : '/' + u);
}

/**
 * Savol rasmi manzili (2026-11-28): server ekranga moslangan nusxani beradi (standart 1280 px, WebP).
 * w — ro'yxatdagi kichik rasm (480) yoki to'liq ekran (1920); asl — asl fayl (admin tahriri);
 * r — "Qayta urinish" raqami (yuklanmay qolgan rasmni brauzer qaytadan so'rasin).
 */
export function savolRasmUrl(u: string | null | undefined, o: { w?: number; asl?: boolean; r?: number } = {}): string | undefined {
  const m = mediaUrl(u);
  if (!m || !/\/questions\/\d+\/image/.test(m)) return m;
  const q = [o.asl ? 'asl=1' : o.w ? 'w=' + o.w : '', o.r ? 'r=' + o.r : ''].filter(Boolean).join('&');
  return q ? m + (m.includes('?') ? '&' : '?') + q : m;
}

// Amaliy mashg'ulot videosi Premium tarifda — kalit bilan; Premium'siz server 30 soniyalik namunani beradi (2026-11-30)
export const lessonVideoUrl = (id: number) =>
  kalitli(`${API}/lessons/${id}/video` + (ilovaIchida ? '?mobil=1' : ''));
/** Savolning audio sharhi (Standart tarifdan; 1-bilet namuna) — kalit bilan */
export const savolAudioUrl = (id: number) => mediaUrl(kalitli(`/api/questions/${id}/audio`))!;
/** Savolning video darsi (Silver tarifdan; 1-bilet namuna) — kalit bilan */
export const savolVideoUrl = (u: string) => mediaUrl(kalitli(u))!;

/** Media kaliti eskirgan bo'lsa (6 soatdan oshgan) — fonda yangilanadi (u 24 soat amal qiladi) */
export function tarifniYangila() {
  if (!token || !kalitEskirdimi()) return;
  api.tarif().catch(() => { /* keyingi safar */ });
}

/* ---------- Tariflar ---------- */
export interface TarifJavob extends TarifHolat {
  tariflar: Tarif[];
  imkoniyatDaraja: Record<string, number>;
  /** Kutilayotgan so'rov: tarif — kod, oy/dostlar — tanlangan variant (eski so'rovlarda oy = null) */
  sorov: { tarif: TarifKod; oy?: number | null; dostlar?: boolean; createdAt: string } | null;
  kontakt: { telefon: string; tel: string };
  /** Sozlangan onlayn to'lov usullari (2026-12-11; eski serverda yo'q — faqat call-markaz) */
  tolovTizimlari?: TolovTizim[];
}
/* ---------- Onlayn to'lov (Payme / Click, 2026-12-11) ---------- */
export type TolovTizim = 'payme' | 'click';
/** kutilmoqda — to'lov kutilmoqda; tolandi — tarif yoqildi; qaytarildi — pul qaytarilgan; bekor — bekor qilingan */
export type TolovHolati = 'kutilmoqda' | 'tolandi' | 'bekor' | 'qaytarildi';
export interface TolovBuyurtma {
  id: number; tizim: TolovTizim; holat: TolovHolati; summa: number; tarif: TarifKod; oy: number | null; dostlar: boolean;
  /** "Premium — Do'stlar tarifi (3 kishigacha), 3 oy" */
  nom: string; manba: 'sayt' | 'ilova'; tolandi: string | null; createdAt: string;
}
export interface TolovHolat extends TolovBuyurtma {
  muddatiOtgan: boolean;
  /** Oxirgi urinish: jarayonda | bekor (karta rad etdi va h.k.) | tolandi; null — hali urinilmagan */
  oxirgiUrinish: 'jarayonda' | 'bekor' | 'tolandi' | null;
  /** Qayta to'lash manzili (buyurtma hali ochiq bo'lsa) */
  url: string | null;
}
export interface TolovTranzaksiyaQator {
  id: number; tashqiId: string; holat: number; yaratildi: string; otkazildi: string | null; bekorVaqti: string | null; sabab: number | null;
}
export interface TolovQator extends TolovBuyurtma { user: TarifShaxs | null; dostTelefonlar: string[]; tranzaksiyalar: TolovTranzaksiyaQator[] }
export interface TolovSozlamaHolati {
  payme: { yoqilgan: boolean; test: boolean; hisob: string; manzil: string };
  click: { yoqilgan: boolean; test?: boolean; fiskal: boolean; prepare: string; complete: string };
  fiskal: boolean; mxik: string; qadoq: string; qqs: number;
}
export interface Bayram { sana: string; nom: string; matn: string }
export interface IlovaMatnlar {
  bayramlar: Bayram[];
  eslatmalar: { matn: string; taqiq?: boolean }[];
  /** {tarif} — har kuni almashadigan tarif nomi */
  reklama: string;
  /** {kun} — "bir", "ikki" ... */
  otkazish: string;
}
export interface TarifShaxs { id: number; firstName: string; phone: string | null; email: string | null }
export interface TarifSorovQator {
  id: number; userId: number; tarif: TarifKod; oy?: number | null; dostlar?: boolean;
  holat: 'yangi' | 'bajarildi' | 'bekor'; createdAt: string; user: TarifShaxs | null;
  /** Do'stlar tarifi: to'lovchi ilovada yozgan raqamlar va ularning egasi (ro'yxatdan o'tgan bo'lsa) */
  dostlar2?: { phone: string; user: { id: number; firstName: string; phone: string | null } | null }[];
}
/** Do'st hali ro'yxatdan o'tmagan — shu raqam bilan kirganda yoqiladigan obuna */
export interface KutilayotganQator { id: number; phone: string; tarif: TarifKod; oy: number; izoh: string; tolovchiId: number; createdAt: string }
export interface ObunaQator { id: number; userId: number; tarif: TarifKod; boshlandi: string; tugaydi: string; narx: number; izoh: string; createdAt: string; user: TarifShaxs | null }
/** Dars muqovasi — ro'yxatlarda videoning o'rniga kichik rasm (4K video yuklanmaydi) */
export const lessonPosterUrl = (id: number) => `${API}/lessons/${id}/poster`;

export interface CommentRow {
  id: number;
  text: string;
  createdAt: string;
  userId: number;
  name: string;
  mine: boolean;
}

export interface Lesson {
  id: number;
  title: string;
  description: string;
  /** A | B | C | D | E | BC | CE | Boshqa */
  category: string;
  order: number;
  status?: 'draft' | 'published';
  /** Admin yuklagan asl fayl nomi — faqat admin ro'yxatida keladi */
  origName?: string;
  sizeBytes: number;
  createdAt: string;
}

/* ---------- Admin (savol boshqaruvi — asosiy ilova ichida) ---------- */
// XAVFSIZLIK: false. Avval true edi — bu har bir tashrifchini avtomat admin
// (admin/admin123) qilib kirgizardi, ya'ni istalgan odam hamma savolni o'qishi/
// o'zgartirishi mumkin edi. Endi admin panelga faqat haqiqiy parol bilan kiriladi.
export const SAVOLLAR_PUBLIC = false;

// Eski AdminUser tokeni (login+parol). Endi asosiy yo'l — foydalanuvchi roli;
// bu esa zaxira sifatida qoladi (/savollar manzilidagi forma).
/**
 * Katta faylni (FormData) yuklash: fetch() yuklash foizini ko'rsatmaydi, shuning uchun XMLHttpRequest. bekor() — to'xtatadi.
 * Admin panelda yuklash navbati (yuklashNavbati.ts) shu orqali ishlaydi — sahifadan chiqib ketilsa ham davom etadi.
 */
export function formaYukla(yol: string, fd: FormData, onProgress?: (foiz: number) => void): { natija: Promise<any>; bekor: () => void } {
  const xhr = new XMLHttpRequest();
  const natija = new Promise<any>((resolve, reject) => {
    xhr.open('POST', API + yol);
    xhr.setRequestHeader('Authorization', 'Bearer ' + (adminToken() || authToken()));
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(Math.floor((e.loaded / e.total) * 100)); };
    xhr.onload = () => {
      let body: any = {};
      try { body = JSON.parse(xhr.responseText); } catch { /* javob JSON emas */ }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(body);
      const xabar = body.error
        || (xhr.status === 413 ? 'Fayl server chegarasidan katta (413)' : xhr.status === 408 || xhr.status === 504 ? 'Server kutib charchadi — internet sekin bo‘lishi mumkin, qayta urinib ko‘ring' : 'Videoni yuklab bo‘lmadi (' + xhr.status + ')');
      reject(Object.assign(new Error(xabar), { status: xhr.status }));
    };
    xhr.onerror = () => reject(new Error('Tarmoq uzildi — yuklash to‘xtadi'));
    xhr.onabort = () => reject(Object.assign(new Error('Yuklash bekor qilindi'), { bekor: true }));
    xhr.send(fd);
  });
  return { natija, bekor: () => xhr.abort() };
}
/** Amaliy dars: meta + video (fayl OXIRIDA — server meta maydonlarini oldin o'qiydi) */
export function darsFormasi(meta: { title: string; description: string; category: string; order: number; status: string }, file: File) {
  const fd = new FormData();
  fd.append('title', meta.title);
  fd.append('description', meta.description);
  fd.append('category', meta.category);
  fd.append('order', String(meta.order));
  fd.append('status', meta.status);
  fd.append('video', file);
  return fd;
}
export function videoFormasi(file: File) {
  const fd = new FormData();
  fd.append('video', file);
  return fd;
}

export function adminToken() {
  return localStorage.getItem('yhq_admin_token') || '';
}
export function hasAdmin() {
  return !!adminToken();
}
// Menyu darhol yangilanishi uchun signal. Brauzerning 'storage' hodisasi
// o'zgarishni QILGAN tabda ishlamaydi — shusiz admin kirgandan keyin ham
// yon menyu eski holatda qolardi ("kirdim, baribir ko'rinmadi").
export const ADMIN_CHANGED = 'yhq-admin-changed';
function notifyAdminChanged() {
  try { window.dispatchEvent(new Event(ADMIN_CHANGED)); } catch { /* ignore */ }
}

export function setAdminToken(t: string) {
  localStorage.setItem('yhq_admin_token', t);
  notifyAdminChanged();
}
export function clearAdmin() {
  localStorage.removeItem('yhq_admin_token');
  notifyAdminChanged();
}
/** To'liq chiqish */
export function forgetAdmin() {
  localStorage.removeItem('yhq_admin_token');
  localStorage.removeItem(ROLE_KEY);
  notifyAdminChanged();
}

async function areq(path: string, opts: RequestInit = {}, _retried = false): Promise<any> {
  // Admin tokeni bo'lsa o'shani, bo'lmasa oddiy foydalanuvchi tokenini yuboramiz —
  // role='admin' bo'lgan foydalanuvchi alohida admin login qilmasdan ishlaydi.
  const at = adminToken() || authToken();
  const res = await fetch(API + path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(at ? { Authorization: `Bearer ${at}` } : {}),
      ...(opts.headers || {}),
    },
  });
  // Token eskirgan/yaroqsiz bo'lsa — tozalab, qayta kirib, bir marta qayta urinamiz
  if ((res.status === 401 || res.status === 403) && !_retried && SAVOLLAR_PUBLIC) {
    clearAdmin();
    if (await ensureAdminAuto()) return areq(path, opts, true);
  }
  if (!res.ok) {
    const b = await res.json().catch(() => ({}));
    // Statusni xatoga biriktiramiz — chaqiruvchi 401/403 ni ajrata olsin
    // (token eskirganda ro'yxat "bo'sh" bo'lib ko'rinmasligi uchun).
    throw Object.assign(new Error(b.error || res.statusText), { status: res.status, data: b });
  }
  return res.json();
}
async function aupload(path: string, field: string, file: File, _retried = false): Promise<any> {
  const fd = new FormData();
  fd.append(field, file);
  const res = await fetch(API + path, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken() || authToken()}` },
    body: fd,
  });
  if ((res.status === 401 || res.status === 403) && !_retried && SAVOLLAR_PUBLIC) {
    clearAdmin();
    if (await ensureAdminAuto()) return aupload(path, field, file, true);
  }
  if (!res.ok) {
    const b = await res.json().catch(() => ({}));
    throw Object.assign(new Error(b.error || res.statusText), { status: res.status, data: b });
  }
  return res.json();
}

/** Yo'l belgisi (admin va ilova uchun bir xil ko'rinish) */
/** Aksiya (Aloqa sahifasi). rasm — "/api/aksiyalar/:id/rasm?v=…" yoki null */
export interface Aksiya { id: number; sarlavha: string; matn: string; rasm: string | null; faol: boolean; tartib: number; sana: string }
export interface AksiyaMaydon { sarlavha: string; matn: string; faol: boolean; tartib: number }

export interface AdminBelgi { id: number; toifa: number; raqam: string; nom: string; tavsif: string; rasm: string | null }
export interface BelgiMaydon { toifa: number; raqam: string; nom: string; tavsif: string; toifaNomi?: string }

export const adminApi = {
  login: async (login: string, password: string) => {
    const res = await fetch(API + '/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login, password }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Login xato');
    const data = await res.json();
    setAdminToken(data.token);
    return data;
  },
  /** Sayt admin ro'yxati — yengil (royxat=1): id, shablon, tartib, matn, rasm, mavzu, variantlar soni */
  questions: (q = ''): Promise<any[]> =>
    areq('/admin/questions?royxat=1' + (q ? '&q=' + encodeURIComponent(q) : '')),
  question: (id: number) => areq('/admin/questions/' + id),
  createQuestion: (data: any) => areq('/admin/questions', { method: 'POST', body: JSON.stringify(data) }),
  updateQuestion: (id: number, data: any) =>
    areq('/admin/questions/' + id, { method: 'PUT', body: JSON.stringify(data) }),
  deleteQuestion: (id: number) => areq('/admin/questions/' + id, { method: 'DELETE' }),
  categories: (): Promise<any[]> => areq('/admin/categories'),
  topics: (): Promise<any[]> => areq('/admin/topics'),
  createTopic: (name: string): Promise<any> => areq('/admin/topics', { method: 'POST', body: JSON.stringify({ name }) }),
  /** Shablonlar soni: kamida 63, yangi shablonga savol qo'shilsa ko'payadi */
  shablonSoni: (): Promise<{ soni: number }> => areq('/admin/shablonlar'),
  /** 3D simulyator sozlamalari va natijalari */
  simSozlama: (): Promise<any> => areq('/admin/sim/sozlama'),
  simSozlamaSaqla: (data: any): Promise<any> => areq('/admin/sim/sozlama', { method: 'PUT', body: JSON.stringify(data) }),
  simNatijalar: (sahifa = 1): Promise<{ jami: number; natijalar: any[] }> => areq('/admin/sim/natijalar?sahifa=' + sahifa),
  /* ---- Tariflar: to'lov qo'lda — foydalanuvchi so'rov qoldiradi, admin to'lovni olib yoqadi ---- */
  tarif: (): Promise<{
    tariflar: Tarif[]; sorovlar: TarifSorovQator[]; obunalar: ObunaQator[]; faol: Record<string, number>; kutilayotgan?: KutilayotganQator[];
    /** Onlayn to'lovlar va sozlama holati (2026-12-11; eski serverda yo'q) */
    tolovlar?: TolovQator[]; tolovSozlama?: TolovSozlamaHolati;
  }> =>
    areq('/admin/tarif'),
  tarifYoq: (d: {
    userId: number; tarif: TarifKod; oy?: number; narx?: number; izoh?: string; sorovId?: number;
    /** Do'stlar tarifi (Premium): to'lovchidan tashqari 2 tagacha do'st — ID yoki telefon (ro'yxatdan o'tmagan raqam kutadi) */
    dostlar?: boolean; dostlarId?: number[]; dostTelefonlar?: string[];
  }): Promise<ObunaQator & { dostlarSoni?: number; kutilmoqda?: string[] }> =>
    areq('/admin/tarif/yoq', { method: 'POST', body: JSON.stringify(d) }),
  /** Kutilayotgan do'st obunasini bekor qilish */
  kutilayotganOchir: (id: number) => areq('/admin/tarif/kutilayotgan/' + id, { method: 'DELETE' }),
  /** Push-xabarnoma: sozlanganmi, nechta qurilma; yuborish (hammaga / tarifsizlarga / tariflilarga) */
  xabarnomaHolat: (): Promise<{ sozlangan: boolean; qurilmalar: number; odamlar: number }> => areq('/admin/tarif/xabarnoma'),
  xabarnomaYubor: (d: { sarlavha: string; matn: string; link?: string; kimga: 'hamma' | 'tarifsiz' | 'tarifli' }):
    Promise<{ jami: number; yuborildi: number; xato: number; ochirildi: number }> =>
    areq('/admin/tarif/xabarnoma', { method: 'POST', body: JSON.stringify(d) }),
  /** Ustozlar — bepul doimiy Premium raqamlari */
  ustozlar: (): Promise<{ ustozlar: UstozQator[] }> => areq('/admin/tarif/ustozlar'),
  ustozQosh: (phone: string, ism: string): Promise<UstozQator> =>
    areq('/admin/tarif/ustozlar', { method: 'POST', body: JSON.stringify({ phone, ism }) }),
  ustozOchir: (id: number) => areq('/admin/tarif/ustozlar/' + id, { method: 'DELETE' }),
  /** "Ustozlar sahifasi" arizalari (ilovadan, 2026-12-04). Tasdiqlansa raqam ustozlar ro'yxatiga qo'shiladi */
  ustozArizalar: (): Promise<{ list: UstozArizaQator[] }> => areq('/admin/avtomaktab/arizalar'),
  ustozArizaHolat: (id: number, holat: 'tasdiqlandi' | 'rad') =>
    areq('/admin/avtomaktab/arizalar/' + id, { method: 'POST', body: JSON.stringify({ holat }) }),
  /** Tarif yoqish uchun foydalanuvchi qidiruvi (Admin ham ishlata oladi; /admin/users — faqat Owner) */
  tarifFoydalanuvchilar: (q: string): Promise<{ users: { id: number; firstName: string; phone: string | null; email: string | null }[] }> =>
    areq('/admin/tarif/foydalanuvchilar?q=' + encodeURIComponent(q)),
  obunaBekor: (id: number) => areq('/admin/tarif/obuna/' + id + '/bekor', { method: 'POST' }),
  sorovHolat: (id: number, holat: 'yangi' | 'bajarildi' | 'bekor') =>
    areq('/admin/tarif/sorov/' + id, { method: 'POST', body: JSON.stringify({ holat }) }),
  ilovaMatnlar: (): Promise<{ matnlar: IlovaMatnlar; standart: IlovaMatnlar; yangilangan: string | null }> => areq('/admin/tarif/matnlar'),
  ilovaMatnlarSaqla: (matnlar: IlovaMatnlar): Promise<{ matnlar: IlovaMatnlar; yangilangan: string | null }> =>
    areq('/admin/tarif/matnlar', { method: 'PUT', body: JSON.stringify({ matnlar }) }),
  translate: (text: string, to = 'ru'): Promise<{ text: string }> =>
    areq('/admin/translate?to=' + to + '&text=' + encodeURIComponent(text)),
  extractQuestion: (file: File): Promise<{ textLat: string; options: string[]; shablon: number | null; tartib: number | null; correctIndex: number | null; izoh: string; topicId: number | null }> =>
    aupload('/admin/extract-question', 'image', file),
  uploadImage: (id: number, file: File) => aupload('/admin/questions/' + id + '/image', 'image', file),
  deleteImage: (id: number) => areq('/admin/questions/' + id + '/image', { method: 'DELETE' }),
  uploadAudio: (id: number, file: File) => aupload('/admin/questions/' + id + '/audio', 'audio', file),
  deleteAudio: (id: number) => areq('/admin/questions/' + id + '/audio', { method: 'DELETE' }),
  /** Video tushuncha — mobil ilovada "O'rganish → Video" da ko'rinadi */
  uploadVideo: (id: number, file: File) => aupload('/admin/questions/' + id + '/video', 'video', file),
  deleteVideo: (id: number) => areq('/admin/questions/' + id + '/video', { method: 'DELETE' }),
  /** Yo'l belgilari (ilova va saytdagi "Yo'l belgilari" bo'limi) */
  signs: (): Promise<AdminBelgi[]> => areq('/admin/signs'),
  createSign: (data: BelgiMaydon): Promise<AdminBelgi> => areq('/admin/signs', { method: 'POST', body: JSON.stringify(data) }),
  updateSign: (id: number, data: BelgiMaydon): Promise<AdminBelgi> =>
    areq('/admin/signs/' + id, { method: 'PUT', body: JSON.stringify(data) }),
  deleteSign: (id: number) => areq('/admin/signs/' + id, { method: 'DELETE' }),
  uploadSignImage: (id: number, file: File): Promise<AdminBelgi> => aupload('/admin/signs/' + id + '/image', 'image', file),
  deleteSignImage: (id: number): Promise<AdminBelgi> => areq('/admin/signs/' + id + '/image', { method: 'DELETE' }),
  /** Aksiyalar (Aloqa sahifasi) — hammasi, yashirinlari ham */
  aksiyalar: (): Promise<Aksiya[]> => areq('/admin/aksiyalar'),
  createAksiya: (data: AksiyaMaydon): Promise<Aksiya> => areq('/admin/aksiyalar', { method: 'POST', body: JSON.stringify(data) }),
  updateAksiya: (id: number, data: AksiyaMaydon): Promise<Aksiya> => areq('/admin/aksiyalar/' + id, { method: 'PUT', body: JSON.stringify(data) }),
  deleteAksiya: (id: number) => areq('/admin/aksiyalar/' + id, { method: 'DELETE' }),
  uploadAksiyaRasm: (id: number, file: File): Promise<Aksiya> => aupload('/admin/aksiyalar/' + id + '/rasm', 'image', file),
  deleteAksiyaRasm: (id: number): Promise<Aksiya> => areq('/admin/aksiyalar/' + id + '/rasm', { method: 'DELETE' }),
  recolorImage: async (
    file: File,
    pairs: { object: string; color: string }[]
  ): Promise<{ imageBase64: string; mime: string }> => {
    const fd = new FormData();
    fd.append('image', file);
    fd.append('pairs', JSON.stringify(pairs));
    const res = await fetch(API + '/admin/recolor-image', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken() || authToken()}` }, // Content-Type YO'Q — browser multipart boundary qo'yadi
      body: fd,
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  /* ---- Foydalanuvchilar va rollar ---- */
  /** staff — Owner va Adminlar (hammasi, faqat skip=0 da); users — talabalar (2000 tadan); total — talabalar jami (qidiruvga mos) */
  users: (q = '', skip = 0): Promise<{ staff?: AdminUserRow[]; users: AdminUserRow[]; total?: number; meId: number | null }> =>
    areq('/admin/users?q=' + encodeURIComponent(q) + (skip ? '&skip=' + skip : '')),
  user: (id: number): Promise<{ user: AdminUserDetail; stats: AdminUserStats }> =>
    areq('/admin/users/' + id),
  createUser: (data: {
    firstName: string; phone?: string; email?: string; password: string; role: Role;
  }): Promise<{ user: AdminUserRow }> =>
    areq('/admin/users', { method: 'POST', body: JSON.stringify(data) }),
  updateUser: (id: number, data: {
    firstName?: string; phone?: string; email?: string; password?: string;
    lang?: string; alphabet?: string; category?: string; examDate?: string;
  }): Promise<{ user: AdminUserDetail }> =>
    areq('/admin/users/' + id, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteUser: (id: number): Promise<{ ok: boolean; id: number }> =>
    areq('/admin/users/' + id, { method: 'DELETE' }),
  messages: (status = ''): Promise<{ list: MessageRow[]; yangi: number }> =>
    areq('/admin/messages' + (status ? '?status=' + status : '')),
  setMessageStatus: (id: number, status: MessageStatus): Promise<{ message: MessageRow }> =>
    areq('/admin/messages/' + id, { method: 'PATCH', body: JSON.stringify({ status }) }),
  deleteMessage: (id: number): Promise<{ ok: boolean; id: number }> =>
    areq('/admin/messages/' + id, { method: 'DELETE' }),
  setUserRole: (id: number, role: Role): Promise<{ user: AdminUserRow }> =>
    areq('/admin/users/' + id + '/role', { method: 'PATCH', body: JSON.stringify({ role }) }),
  /* ---- Amaliy mashg'ulotlar (video darsliklar) ---- */
  lessons: (category = ''): Promise<{ list: Lesson[]; toifalar: string[]; limitMb: number }> =>
    areq('/admin/lessons' + (category ? '?category=' + encodeURIComponent(category) : '')),
  updateLesson: (
    id: number,
    data: { title?: string; description?: string; category?: string; order?: number; status?: string }
  ): Promise<{ lesson: Lesson }> =>
    areq('/admin/lessons/' + id, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteLesson: (id: number): Promise<{ ok: boolean; id: number }> =>
    areq('/admin/lessons/' + id, { method: 'DELETE' }),
  /**
   * Video yuklash. fetch() yuklash jarayonini ko'rsata olmaydi, shuning uchun
   * XMLHttpRequest — 500 MB lik fayl bir necha daqiqa ketadi va admin foizni
   * ko'rmasa ilova qotib qolgandek tuyuladi.
   */
  uploadLesson: (
    meta: { title: string; description: string; category: string; order: number; status: string },
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<{ lesson: Lesson }> => formaYukla('/admin/lessons', darsFormasi(meta, file), onProgress).natija,

  /* ---- Shablon videolari va Smart darslar (2026-12-03) ---- */
  /** Video fayl yuklash (foiz bilan): yol — '/admin/darslar/shablon-video/12' yoki '/admin/darslar/smart/3/video' */
  videoYukla: (yol: string, file: File, onProgress?: (percent: number) => void): Promise<any> =>
    formaYukla(yol, videoFormasi(file), onProgress).natija,
  /** Yuklashdan oldin: serverda shu hajmdagi video uchun joy bormi */
  diskJoy: (hajm: number): Promise<{ ok: boolean; xabar: string | null }> => areq('/admin/darslar/disk-joy?hajm=' + Math.round(hajm)),
  shablonVideolar: (): Promise<{ list: AdminShablonVideo[]; shablonSoni: number; limitMb: number }> => areq('/admin/darslar/shablon-video'),
  shablonVideoOchir: (n: number) => areq('/admin/darslar/shablon-video/' + n, { method: 'DELETE' }),
  smartlar: (): Promise<{ list: AdminSmartDars[]; limitMb: number }> => areq('/admin/darslar/smart'),
  smartYarat: (d: Partial<AdminSmartDars>): Promise<{ dars: AdminSmartDars }> =>
    areq('/admin/darslar/smart', { method: 'POST', body: JSON.stringify(d) }),
  smartSaqla: (id: number, d: Partial<AdminSmartDars>): Promise<{ dars: AdminSmartDars }> =>
    areq('/admin/darslar/smart/' + id, { method: 'PATCH', body: JSON.stringify(d) }),
  smartOchir: (id: number) => areq('/admin/darslar/smart/' + id, { method: 'DELETE' }),
  /** Bankdagi savolni Smart dars testiga olish */
  smartBankSavol: (id: number): Promise<SmartTest> => areq('/admin/darslar/savol/' + id),

  /* ---- Darslik — nazariy darslar (2026-12-04) ---- */
  darslik: (): Promise<{ boblar: AdminDarslikBob[]; mavzular: { id: number; nom: string }[] }> => areq('/admin/darslik'),
  darslikDars: (id: number): Promise<{ dars: AdminDarslikDarsToliq; belgilar: DarslikBelgilar }> => areq('/admin/darslik/dars/' + id),
  /** Oldindan ko'rish uchun: raqamlar bo'yicha katalogdagi belgilar */
  darslikBelgilar: (raqamlar: string[]): Promise<{ belgilar: DarslikBelgilar }> =>
    areq('/admin/darslik/belgilar?r=' + encodeURIComponent(raqamlar.join(','))),
  darslikBobYarat: (nom: string): Promise<{ bob: { id: number; nom: string; tartib: number } }> =>
    areq('/admin/darslik/bob', { method: 'POST', body: JSON.stringify({ nom }) }),
  darslikBobSaqla: (id: number, nom: string) => areq('/admin/darslik/bob/' + id, { method: 'PATCH', body: JSON.stringify({ nom }) }),
  darslikBobOchir: (id: number) => areq('/admin/darslik/bob/' + id, { method: 'DELETE' }),
  /** Boblar va har bob ichidagi darslar tartibi */
  darslikTartib: (boblar: { id: number; darslar: number[] }[]) =>
    areq('/admin/darslik/tartib', { method: 'PUT', body: JSON.stringify({ boblar }) }),
  darslikDarsYarat: (bobId: number, nom: string): Promise<{ dars: AdminDarslikDarsToliq }> =>
    areq('/admin/darslik/dars', { method: 'POST', body: JSON.stringify({ bobId, nom }) }),
  /** v — tahrir boshlangandagi versiya; orada boshqa admin saqlagan bo'lsa 409 */
  darslikDarsSaqla: (id: number, d: Partial<AdminDarslikDarsToliq>): Promise<{ dars: AdminDarslikDarsToliq; belgilar: DarslikBelgilar }> =>
    areq('/admin/darslik/dars/' + id, { method: 'PATCH', body: JSON.stringify(d) }),
  darslikDarsOchir: (id: number) => areq('/admin/darslik/dars/' + id, { method: 'DELETE' }),
  /** Rasm serverda WebP ga aylanadi (eni 1280 gacha); javobdagi raqam blokka yoziladi */
  darslikRasmYukla: (darsId: number, file: File): Promise<{ rasm: number; eni: number; boyi: number; hajm: number }> =>
    aupload(`/admin/darslik/dars/${darsId}/rasm`, 'rasm', file),

  /* ---- Promokod: ilovada do'stining kodi bilan ro'yxatdan o'tganlar ---- */
  /** q — ism, telefon, pochta yoki promokod bo'yicha qidiruv (server oxirgi 100 tasini beradi) */
  promolar: (q = ''): Promise<{ list: PromoRow[] }> =>
    areq('/admin/promo' + (q ? '?q=' + encodeURIComponent(q) : '')),
  /** Do'st maktabga yozildi — tasdiqlash; kod egasi bonus ball oladi (bir marta) */
  promoTasdiqla: (id: number): Promise<{ ok: boolean }> =>
    areq('/admin/promo/' + id + '/tasdiq', { method: 'POST' }),

  /** Tahlil: barcha talabalar bo'yicha eng ko'p xato qilinadigan savollar */
  /** Tahlil: qaysi mavzularda ko'proq xato qilinadi */
  topicAnalytics: (): Promise<{ list: TopicStatRow[] }> => areq('/admin/analytics/topics'),
  mistakeAnalytics: (opts: { shablon?: number; min?: number; limit?: number } = {}):
    Promise<{ list: MistakeStatRow[]; jamiSavol: number }> => {
    const p = new URLSearchParams();
    if (opts.shablon) p.set('shablon', String(opts.shablon));
    if (opts.min) p.set('min', String(opts.min));
    if (opts.limit) p.set('limit', String(opts.limit));
    const qs = p.toString();
    return areq('/admin/analytics/mistakes' + (qs ? '?' + qs : ''));
  },
};

/** Bitta savol bo'yicha umumiy xato statistikasi (Owner/Admin tahlili) */
/** Tahlil: mavzu bo'yicha xato statistikasi */
export interface TopicStatRow {
  topicId: number | null;
  name: string;
  /** Javoblar soni (har talabaning har savolga oxirgi javobi) */
  total: number;
  wrong: number;
  /** Xato foizi */
  rate: number;
  talabalar: number;
  xatoTalabalar: number;
  /** Javob berilgan savollar / shulardan xato qilinganlari / mavzudagi jami savol */
  savollar: number;
  xatoSavollar: number;
  jamiSavollar: number;
}

export interface MistakeStatRow {
  id: number;
  textLat: string;
  shablon: number | null;
  order: number;
  topic: string | null;
  /** To'g'ri javob matni — tahlilda darhol ko'rinishi uchun */
  correctText: string | null;
  /** Talabalar belgilagan NOTO'G'RI variantlar, ko'p tanlangani birinchi */
  xatoJavoblar?: { text: string; count: number }[];
  /** Nechta talaba bu savolga javob bergan */
  total: number;
  /** Shulardan nechtasi (oxirgi urinishida) xato qilgan */
  wrong: number;
  /** wrong / total, foizda */
  rate: number;
}

export interface ShablonProgress {
  shablon: number;
  total: number;
  answered: number;
  correct: number;
  percent: number;
}

export interface DailyStat {
  date: string;
  answered: number;
  correct: number;
  /** Javob berilmagan kunda null — grafikda nuqta qo'yilmaydi */
  accuracy: number | null;
}

/** Onlayn foydalanuvchi — ro'yxat faqat Owner va Adminga qaytariladi */
export interface OnlineRow {
  id: number;
  firstName: string;
  role: Role;
  lastSeen: string | null;
  mehmon: boolean;
}

/** Promokod taklifi: egasi — kod kimniki, dost — shu kod bilan ro'yxatdan o'tgan */
export type PromoHolat = 'yangi' | 'tasdiqlangan';
export interface PromoShaxs {
  id: number;
  firstName: string;
  phone: string | null;
  email: string | null;
}
export interface PromoRow {
  id: number;
  kod: string;
  holat: PromoHolat;
  yaratildi: string;
  tasdiqlandi: string | null;
  /** Akkaunt o'chirilgan bo'lsa null */
  dost: PromoShaxs | null;
  egasi: PromoShaxs | null;
}

export type MessageStatus = 'new' | 'read' | 'done';
export interface MessageRow {
  id: number;
  name: string;
  phone: string;
  subject: string;
  text: string;
  status: MessageStatus;
  userId: number | null;
  createdAt: string;
}

export interface RatingRow {
  userId: number;
  firstName: string;
  solved: number;
  correct: number;
  accuracy: number;
  rank: number;
}
/* ---------- Shablon videolari, Smart darslar, dars jadvali (2026-12-03) ---------- */
export interface SmartTest { savol: string; variantlar: { matn: string; togri: boolean }[]; izoh?: string; savolId?: number | null; rasm?: string | null }
export interface SmartDarsQisqa { id: number; title: string; description: string; video: boolean; v: number; testSoni: number }
export interface SmartDarsToliq extends SmartDarsQisqa { testlar?: SmartTest[]; qulf: boolean }
export interface AdminSmartDars extends SmartDarsQisqa { testlar: SmartTest[]; status: 'draft' | 'published'; order: number; sizeBytes?: number; tayyor?: boolean }
export interface AdminShablonVideo { shablon: number; fileName: string; sizeBytes: number; createdAt: string; updatedAt: string; tayyor: boolean }
export interface DarsJadvali { darslar: { tur: 'nazariy' | 'amaliy'; kunlar: number[]; soat: string }[]; oldin: number }

/* Avtomaktab (2026-12-04) */
export interface AvtomaktabHolat {
  ustoz: boolean;
  /** telefon — o'quvchilar ustozni shu raqam bo'yicha topadi (2026-12-10) */
  ariza: { holat: 'kutilmoqda' | 'tasdiqlandi' | 'rad'; maktab: string; ism: string; telefon?: string | null } | null;
  /** Hisobda telefon bor (ariza uchun shart) */
  telefon: boolean;
  /** Hisob raqami — ustoz formasidagi raqam maydoni shu bilan to'ldiriladi */
  hisobTelefon?: string | null;
  guruhim: { id: number; nom: string } | null;
  guruhlarSoni: number;
  /** Ustozning barcha guruhlaridagi o'quvchilar */
  oquvchilarSoni?: number;
  /** Autostart avtomaktabi o'quvchisi (ERP'da): ism-sharifi va guruhi */
  autostart?: { ism: string; guruh: string } | null;
}
/** Qidiruvda topilgan ustoz: raqami yashirilgan ("+998 91 ••• 86 68") */
export interface UstozTopilgan {
  id: number; ism: string; maktab: string; tel: string; av: string | null;
  guruhlar: { id: number; nom: string; soni: number }[];
}
/** Ustoz sahifasidagi o'quvchi qatori */
export interface UstozOquvchi {
  id: number; ism: string; av: string | null; tayyorlik: number; oxirgi: string | null;
  /** Oxirgi 7 kunda javob bergan savollari */
  hafta?: number;
}
export interface GuruhlarJavob {
  list: GuruhQisqa[];
  /** Eski serverda yo'q */
  jami?: number;
  faolSoni?: number;
  /** Oxirgi 3 kunda faol o'quvchilar (barcha guruhlardan, ko'pi bilan 25) */
  faollar?: (UstozOquvchi & { guruhId: number; guruh: string })[];
  profil?: { ism: string; maktab: string; telefon: string | null } | null;
  /** Hisobdagi ism va raqam — profil formasi bo'sh bo'lsa shu bilan to'ldiriladi */
  hisob?: { ism: string; telefon: string | null };
}
/** Ustoz ko'radigan tahlil: qaysi mavzu va testlarda qiynalayotgani */
export interface OquvchiTahlil {
  mavzular: { id: number; nom: string; jami: number; javob: number; togri: number; xato: number; foiz: number }[];
  xatolar: {
    id: number; matn: string; matnK: string; rasm: string | null; shablon: number | null; mavzu: string | null;
    xato: number; vaqt: string; togri: { matn: string; matnK: string } | null;
  }[];
  shablonlar: { n: number; jami: number; javob: number; xato: number }[];
  hafta: { kun: string; n: number; togri: number }[];
  imtihonlar: { vaqt: string; jami: number; xato: number; otdi: boolean }[];
}
/** O'quvchi sahifasi: tayyorlik, savollar holati va natijalar */
export interface OquvchiBatafsil {
  id: number;
  ism: string;
  av: string | null;
  tayyorlik: number;
  daraja: string;
  /** Joriy tarif nomi; 'Xodim' — owner/admin (hammasi ochiq); null — bepul */
  tarif: string | null;
  /** Oxirgi javob vaqti */
  oxirgi: string | null;
  savollar: { jami: number; ozl: number; takror: number; organ: number; korilmagan: number };
  yechgan: number;
  imtihon: { otdi: number; jami: number };
  bilet: { yechilgan: number; jami: number };
  ochiqXato: number;
}
export interface Guruhim {
  /** erp — Autostart avtomaktabi guruhi (erpautostart.uz, telefon bo'yicha); ilova — ustoz kodi bilan qo'shilgan */
  manba?: 'erp' | 'ilova';
  guruh: { id: number; nom: string; imtihon: string | null; ustoz: string; soni: number; tugash?: string; filial?: string | null } | null;
  qoshilgan?: string;
  orin?: number;
  /** O'z natijasi — guruh bo'lmasa ham ("Mening sahifam") */
  men?: OquvchiBatafsil;
  /** Autostart o'quvchisi (ERP guruhi): ERP'dagi ism-sharifi (2026-12-10; eski serverda yo'q) */
  autostart?: { ism: string };
}
/** ERP guruhi sahifasi (o'quvchi ko'radi): ilovadagi guruhdoshlar tayyorlik bo'yicha, qolganlari — ilovaga kirmagan */
export interface ErpGuruhSahifa {
  nom: string; ustoz: string | null; filial: string | null; boshlanish: string; tugash: string;
  ortacha: number; tayyor: number; yaqin: number;
  oquvchilar: { id: number; ism: string; av: string | null; tayyorlik: number; yechgan: number; oxirgi: string | null; men: boolean }[];
  ilovadaYoq: { ism: string }[];
}
export interface GuruhQisqa {
  id: number; nom: string; kod: string; imtihon: string | null; soni: number; ortacha: number;
  /** Oxirgi 3 kunda faol o'quvchilar soni */
  faol?: number;
}
export interface GuruhBatafsil {
  id: number; nom: string; kod: string; imtihon: string | null;
  ortacha: number; tayyor: number; yaqin: number;
  faol?: number;
  oquvchilar: (UstozOquvchi & { yechgan: number })[];
  /** Guruh qiynalayotgan mavzular (ochiq xatosi ko'p) */
  qiyinMavzular?: { id: number; nom: string; xato: number; odam: number; foiz: number }[];
}
export interface UstozArizaQator {
  id: number; userId: number; ism: string; maktab: string; telefon?: string | null; holat: 'kutilmoqda' | 'tasdiqlandi' | 'rad'; createdAt: string;
  user: { id: number; firstName: string; phone: string | null };
}
/** Shablon / Smart dars videosi va muqovasi (kalit bilan; tarifi yetmaganga server 20 soniyalik namuna beradi) */
export const shablonVideoUrl = (n: number, v: number) => mediaUrl(kalitli(`/api/shablon-video/${n}/video?v=${v}`))!;
export const shablonPosterUrl = (n: number, v: number) => mediaUrl(`/api/shablon-video/${n}/poster?v=${v}`)!;
export const smartVideoUrl = (id: number, v: number) => mediaUrl(kalitli(`/api/smart/${id}/video?v=${v}`))!;
export const smartPosterUrl = (id: number, v: number) => mediaUrl(`/api/smart/${id}/poster?v=${v}`)!;

/* ---- Darslik — nazariy darslar (server: routes/darslik.ts) ---- */
/** Dars matni bloklardan iborat. matn/eslatma ichida **qalin** va yangi qator ishlaydi */
export type DarslikBlok =
  | { tur: 'sarlavha'; matn: string }
  | { tur: 'matn'; matn: string }
  | { tur: 'rasm'; rasm: number; izoh: string }
  | { tur: 'eslatma'; turi: 'diqqat' | 'eslab'; matn: string }
  | { tur: 'royxat'; raqamli: boolean; bandlar: string[] }
  | { tur: 'belgilar'; raqamlar: string[] };
export type DarslikBlokTuri = DarslikBlok['tur'];
/** "Yo'l belgilari" bloki uchun: raqam → katalogdagi belgi (topilmagani yo'q) */
export type DarslikBelgilar = Record<string, { id: number; nom: string; rasm: string | null }>;
export interface DarslikDarsQisqa { id: number; nom: string; tavsif: string; daraja: number; qulf: boolean; tarif: string | null }
export interface DarslikBobQisqa { id: number; nom: string; darslar: DarslikDarsQisqa[] }
/** Darslik qidiruvi: blok -1 — dars nomida topilgan, -2 — yopiq darsdagi jumla (o'zi ko'rsatilmaydi, matn null) */
export interface DarslikTopilgan {
  darsId: number; darsNom: string; bobNom: string; blok: number; matn: string | null; qulf: boolean; tarif: string | null;
}
export interface DarslikQidiruv { sozlar: string[]; natijalar: DarslikTopilgan[]; jami: number }
export interface DarslikDars {
  id: number; nom: string; tavsif: string; bob: { id: number; nom: string };
  daraja: number; qulf: boolean; tarif: string | null;
  /** Qulf bo'lsa — faqat dastlabki bloklar (namuna); blokSoni — jami */
  bloklar: DarslikBlok[]; blokSoni: number; belgilar: DarslikBelgilar;
  mavzu: { id: number; nom: string } | null;
  oldingi: { id: number; nom: string } | null; keyingi: { id: number; nom: string } | null;
}
export interface AdminDarslikDars {
  id: number; bobId: number; nom: string; tavsif: string; status: 'draft' | 'published'; tartib: number;
  /** 0 — hammaga, 1 Standart, 2 Silver, 3 Premium */
  daraja: number; mavzuId: number | null; v: number; blokSoni?: number;
}
export interface AdminDarslikDarsToliq extends AdminDarslikDars { bloklar: DarslikBlok[] }
export interface AdminDarslikBob { id: number; nom: string; tartib: number; darslar: AdminDarslikDars[] }
export const darslikRasmUrl = (id: number) => mediaUrl(`/api/darslik/rasm/${id}`)!;

/** Qidiruvda topilgan savol: shablon raqami, shablon ichidagi tartibi, matni, rasm manzili (yo'q bo'lsa null) */
export interface QidiruvNatija { id: number; shablon: number | null; tartib: number | null; matn: string; rasm: string | null }
export interface RatingSahifa {
  list: RatingRow[];
  meId: number;
  /** Eski serverda yo'q */
  jami?: number;
  keyingi?: boolean;
  men?: RatingRow | null;
  hududYoq?: boolean;
}

export interface AdminUserRow {
  id: number;
  firstName: string;
  phone: string | null;
  email: string | null;
  tgId: string | null;
  role: string;
  createdAt: string;
}

export interface AdminUserDetail extends AdminUserRow {
  lang: string;
  alphabet: string;
  category: string;
  examDate: string | null;
  /** Ochilgan parol. Eski hisoblarda null — bcrypt hashdan tiklab bo'lmaydi. */
  parol?: string | null;
  /** Haydovchilik guvohnomasi (2026-12-10) va "Autostart ilovasidan foydalanib oldim" belgilangan vaqt */
  guvohnoma?: GuvohnomaServer | null;
  autostartBilan?: string | null;
}

export interface AdminUserStats {
  answered: number;
  correct: number;
  wrong: number;
  accuracy: number;
  solvedQuestions: number;
  bookmarks: number;
  complaints: number;
  lastActive: string | null;
  firstActive: string | null;
}

// base64 -> File (AI natijasini mavjud rasm-yuklash oqimiga ulash uchun)
export async function base64ToFile(b64: string, mime: string, name = 'recolored.png'): Promise<File> {
  const res = await fetch(`data:${mime};base64,${b64}`);
  const blob = await res.blob();
  return new File([blob], name, { type: mime });
}

// XAVFSIZLIK: avtomat admin login OLIB TASHLANDI.
// Avval bu yerda admin/admin123 kodda ochiq turardi va har bir tashrifchi
// avtomat admin bo'lardi. Endi admin panelga faqat haqiqiy parol bilan kiriladi.
export async function ensureAdminAuto(): Promise<boolean> {
  return hasAdmin();
}
