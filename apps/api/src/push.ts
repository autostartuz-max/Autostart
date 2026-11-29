import crypto from 'crypto';
import fs from 'fs';
import { prisma } from './prisma';

/**
 * PUSH-XABARNOMA (Firebase Cloud Messaging, HTTP v1) — 2026-11-30, @Hisobchi: "tariflarga chegirmalarni va
 * yangi qo'shilgan testlarni opoveshcheniya qilib berib turish zarur".
 *
 * Sozlash: Firebase loyihasining service account kaliti (JSON) serverga qo'yiladi va .env da
 *   FCM_SERVICE_ACCOUNT=/opt/autostart/apps/api/firebase-sa.json
 * Kalit bo'lmasa push o'chiq — hech narsa buzilmaydi (pushSozlangan() false). Qo'shimcha kutubxona yo'q:
 * Google OAuth uchun JWT shu yerda RS256 bilan imzolanadi, kirish tokeni ~1 soat keshlanadi.
 * FCM_API_BASE — faqat sinov uchun (soxta server), odatda bo'sh.
 */
interface ServiceAccount { project_id: string; client_email: string; private_key: string; token_uri?: string }

let sa: ServiceAccount | null | undefined;
function serviceAccount(): ServiceAccount | null {
  if (sa !== undefined) return sa;
  const yol = process.env.FCM_SERVICE_ACCOUNT;
  let natija: ServiceAccount | null = null;
  try {
    const j = yol ? JSON.parse(fs.readFileSync(yol, 'utf8')) : null;
    natija = j?.project_id && j?.client_email && j?.private_key ? j : null;
  } catch (e: any) {
    console.error('[push] service account o‘qilmadi:', e?.message || e);
  }
  sa = natija;
  return natija;
}

export const pushSozlangan = () => !!serviceAccount();

const b64 = (x: Buffer | string) => Buffer.from(x).toString('base64url');
let kirish: { token: string; tugaydi: number } | null = null;

async function kirishTokeni(s: ServiceAccount): Promise<string> {
  if (kirish && kirish.tugaydi > Date.now() + 60_000) return kirish.token;
  const tokenUri = s.token_uri || 'https://oauth2.googleapis.com/token';
  const hozir = Math.floor(Date.now() / 1000);
  const sarlavha = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const tana = b64(JSON.stringify({
    iss: s.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: tokenUri, iat: hozir, exp: hozir + 3600,
  }));
  const imzo = crypto.createSign('RSA-SHA256').update(`${sarlavha}.${tana}`).sign(s.private_key);
  const r = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${sarlavha}.${tana}.${b64(imzo)}` }),
    signal: AbortSignal.timeout(15_000),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error('FCM kirish tokeni olinmadi: ' + (j.error_description || j.error || r.status));
  kirish = { token: j.access_token, tugaydi: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
  return kirish.token;
}

export interface Xabar { sarlavha: string; matn: string; link?: string }

/** Bitta qurilmaga. 'ochir' — token eskirgan (ilova o'chirilgan), bazadan olib tashlash kerak */
async function bittaga(s: ServiceAccount, tok: string, token: string, x: Xabar): Promise<'ok' | 'ochir' | 'xato'> {
  const base = process.env.FCM_API_BASE || 'https://fcm.googleapis.com';
  const r = await fetch(`${base}/v1/projects/${s.project_id}/messages:send`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: x.sarlavha, body: x.matn },
        data: x.link ? { link: x.link } : {},
        android: { priority: 'high', notification: { channel_id: 'umumiy', color: '#ffcc00' } },
      },
    }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!r) return 'xato';
  if (r.ok) return 'ok';
  const j: any = await r.json().catch(() => ({}));
  const kod = j?.error?.details?.find?.((d: any) => d?.errorCode)?.errorCode || j?.error?.status;
  return r.status === 404 || kod === 'UNREGISTERED' || kod === 'INVALID_ARGUMENT' ? 'ochir' : 'xato';
}

/** Bir nechta foydalanuvchining barcha qurilmalariga (userIdlar = null — hammaga). 10 tadan parallel. */
export async function pushYubor(x: Xabar, userIdlar: number[] | null) {
  const s = serviceAccount();
  if (!s) throw new Error('Push sozlanmagan: FCM_SERVICE_ACCOUNT (Firebase service account) yo‘q');
  const tokenlar = await prisma.pushToken.findMany({
    where: userIdlar ? { userId: { in: userIdlar } } : {},
    select: { id: true, token: true },
  });
  const tok = await kirishTokeni(s);
  let yuborildi = 0, xato = 0;
  const ochirish: number[] = [];
  for (let i = 0; i < tokenlar.length; i += 10) {
    const bolak = tokenlar.slice(i, i + 10);
    const natija = await Promise.all(bolak.map((t) => bittaga(s, tok, t.token, x)));
    natija.forEach((n, k) => { if (n === 'ok') yuborildi++; else if (n === 'ochir') ochirish.push(bolak[k].id); else xato++; });
  }
  if (ochirish.length) await prisma.pushToken.deleteMany({ where: { id: { in: ochirish } } });
  return { jami: tokenlar.length, yuborildi, xato, ochirildi: ochirish.length };
}
