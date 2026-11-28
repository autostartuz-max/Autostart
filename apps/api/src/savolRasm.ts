import fs from 'fs';
import path from 'path';
import { prisma } from './prisma';
import { UPLOAD_DIR } from './uploads';

/**
 * Savol rasmlari — tez va yengil berish (2026-11-28).
 *
 * Muammo: rasm har ko'rilganda bazadan TO'LIQ o'qilardi (o'rtacha 0,9 MB, eng kattasi 11 MB) — hatto brauzer
 * keshidagi nusxani tekshirish (304) uchun ham, chunki ETag tanadan hisoblanardi. Bazaga 5 ta ulanish band bo'lib,
 * rasm va javob saqlash 10 s kutib yiqilardi; telefonlarga asl o'lcham (MB lab) ketardi; javob "no-cache" bo'lgani
 * uchun telefon rasmni saqlab qolmasdi — server o'chganda (27-noyabr) ilovada savollar chiqdi, rasmlar chiqmadi.
 *
 * Yechim: ekran eniga moslab kichraytirilgan nusxa (WebP; brauzer WebP qabul qilmasa — JPEG) DISK keshida.
 * Bazadan faqat birinchi so'rovda o'qiladi. Manzil ?v= bilan versiyalangan — brauzer 30 kun saqlaydi.
 * Rasm almashtirilsa/o'chirilsa (admin) — rasmKeshiniTozala(id). Bazadagi rasmni to'g'ridan-to'g'ri o'zgartiruvchi
 * skriptlar ham shu papkani (yoki shu savol fayllarini) tozalashi SHART, aks holda eski nusxa berilaveradi.
 *
 * sharp — sayt paketining (apps/web) bog'liqligi, ildiz node_modules da. Topilmasa — asl rasm bazadan beriladi.
 */
export const RASM_KESH_DIR = path.join(UPLOAD_DIR, 'savol-rasm');
const ENLAR = [480, 960, 1280, 1920];

let sharpYuk: Promise<any | null> | null = null;
function sharpOl(): Promise<any | null> {
  if (!sharpYuk) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    sharpYuk = Promise.resolve().then(() => require('sharp')).catch(() => null);
  }
  return sharpYuk;
}

/** So'ralgan en → keshdagi standart enlardan biri (kichikdan kattaga, eng yaqin yuqorisi) */
export const rasmEni = (en: number) => ENLAR.find((x) => x >= en) || ENLAR[ENLAR.length - 1];

const jarayonda = new Map<string, Promise<string | null>>();

/**
 * Savol rasmining kichraytirilgan nusxasi (fayl yo'li). Rasm yo'q yoki sharp ishlamasa — null.
 * Bir vaqtda kelgan bir xil so'rovlar bitta yasash jarayonini kutadi.
 */
export async function rasmVariant(id: number, en: number, webp: boolean): Promise<{ fayl: string; mime: string } | null> {
  const w = rasmEni(en);
  const fayl = path.join(RASM_KESH_DIR, `${id}-${w}.${webp ? 'webp' : 'jpg'}`);
  const mime = webp ? 'image/webp' : 'image/jpeg';
  if (fs.existsSync(fayl)) return { fayl, mime };
  let p = jarayonda.get(fayl);
  if (!p) {
    p = (async () => {
      const sharp = await sharpOl();
      if (!sharp) return null;
      const r = await prisma.questionImage.findUnique({ where: { questionId: id }, select: { data: true } });
      if (!r) return null;
      fs.mkdirSync(RASM_KESH_DIR, { recursive: true });
      const vaqtinchalik = `${fayl}.${process.pid}.${Date.now()}.tmp`;
      let s = sharp(Buffer.from(r.data), { failOn: 'none' }).rotate().resize({ width: w, withoutEnlargement: true });
      s = webp ? s.webp({ quality: 82, effort: 4 }) : s.flatten({ background: '#ffffff' }).jpeg({ quality: 85, mozjpeg: true });
      await s.toFile(vaqtinchalik);
      fs.renameSync(vaqtinchalik, fayl);
      return fayl;
    })()
      .catch((e) => { console.error('[savol rasmi] nusxa yasalmadi', id, e?.message || e); return null; })
      .finally(() => jarayonda.delete(fayl));
    jarayonda.set(fayl, p);
  }
  const f = await p;
  return f ? { fayl: f, mime } : null;
}

/** Savol rasmi almashtirilganda/o'chirilganda — uning kesh nusxalari o'chiriladi */
export function rasmKeshiniTozala(id: number) {
  try {
    for (const f of fs.readdirSync(RASM_KESH_DIR)) {
      if (f.startsWith(`${id}-`)) fs.rmSync(path.join(RASM_KESH_DIR, f), { force: true });
    }
  } catch { /* papka hali yo'q */ }
}
