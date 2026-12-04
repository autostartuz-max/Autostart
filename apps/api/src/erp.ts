/**
 * ERP (erpautostart.uz — Autostart avtomaktabining boshqaruv tizimi) bilan integratsiya (2026-12-04, egasi:
 * "bu ma'lumotlar erpautostart.uz saytidan olinadi, integratsiya qilamiz").
 *
 * O'quvchi ilovadagi telefon raqami bo'yicha ERP'dagi faol shartnomasi orqali guruhiga bog'lanadi: guruh nomi,
 * ustozi, qachondan beri o'qiydi va guruhdoshlari. ERP tomoni: POST /api/ilova/guruh (Bearer ILOVA_TOKEN).
 * Sozlama (.env): ERP_URL=https://erpautostart.uz, ERP_TOKEN=<ERP'dagi ILOVA_TOKEN>. Bo'lmasa — o'chiq (null).
 *
 * Profil va guruh sahifasi tez-tez ochiladi — javob 10 daqiqa keshda. ERP javob bermasa, eski javob ishlatiladi
 * (bo'lmasa null — ilova ERP'siz ishlayveradi) va 1 daqiqa qayta so'ralmaydi.
 */

export interface ErpGuruh {
  oquvchi: { ism: string; shartnomaSana: string };
  guruh: {
    id: string;
    nomi: string | null;
    raqam: number;
    toifa: string;
    boshlanish: string;
    tugash: string;
    holat: string;
    ustoz: string | null;
    filial: string | null;
  };
  /** Guruhdagi faol o'quvchilar; telefon — 9 raqam (901234567), faqat ilovadagi hisobni topish uchun */
  azolar: { ism: string; telefon: string | null }[];
}

const KESH_MS = 10 * 60_000;
const XATO_KUTISH_MS = 60_000;
const kesh = new Map<string, { t: number; muddat: number; d: ErpGuruh | null }>();

export const erpYoqilgan = () => !!(process.env.ERP_URL && process.env.ERP_TOKEN);

/** "+998901234567" → "901234567" (9 raqam bo'lmasa — null) */
export const erpTelefon = (phone: string | null | undefined) => {
  const t = String(phone || '').replace(/\D/g, '').slice(-9);
  return t.length === 9 ? t : null;
};

/** O'quvchining ERP'dagi guruhi (telefon bo'yicha). ERP o'chiq, topilmadi yoki xato — null */
export async function erpGuruh(phone: string | null | undefined): Promise<ErpGuruh | null> {
  const url = process.env.ERP_URL;
  const token = process.env.ERP_TOKEN;
  const tel = erpTelefon(phone);
  if (!url || !token || !tel) return null;
  const hozir = Date.now();
  const k = kesh.get(tel);
  if (k && hozir - k.t < k.muddat) return k.d;
  try {
    const r = await fetch(url.replace(/\/+$/, '') + '/api/ilova/guruh', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ phone: tel }),
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = (await r.json()) as Partial<ErpGuruh> & { guruh?: ErpGuruh['guruh'] | null };
    const d = j?.guruh && Array.isArray(j.azolar) && j.oquvchi ? (j as ErpGuruh) : null;
    kesh.set(tel, { t: hozir, muddat: KESH_MS, d });
    if (kesh.size > 5000) for (const [kk, v] of kesh) if (hozir - v.t > v.muddat) kesh.delete(kk);
    return d;
  } catch (e: any) {
    console.warn('[erp] guruh olinmadi:', e?.message || e);
    // Eski javob (bo'lsa) qoladi; ERP tiklanguncha har so'rovda 5 soniya kutib qolmaslik uchun 1 daqiqa so'ralmaydi
    kesh.set(tel, { t: hozir, muddat: XATO_KUTISH_MS, d: k?.d ?? null });
    return k?.d ?? null;
  }
}

/** Ilovada ko'rinadigan nom: "82-guruh (B toifa)" (maket: "15-guruh (kechki)") */
export function erpGuruhNomi(g: ErpGuruh['guruh']) {
  const toifa = /^express$/i.test(g.toifa) ? 'Express' : `${g.toifa} toifa`;
  return `${g.raqam}-guruh (${toifa})`;
}

/** ERP'dagi to'liq ism → ilovada qisqa: "Abdullayev Jasur Akmal o'g'li" → "Abdullayev Jasur" */
export const erpQisqaIsm = (ism: string) => ism.trim().split(/\s+/).slice(0, 2).join(' ') || ism;
