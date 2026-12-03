import fs from 'fs';
import path from 'path';

/**
 * Yuklangan fayllar joyi.
 *
 * Videolar bazaga emas, diskka yoziladi. Papka .gitignore'da — ya'ni serverdagi
 * `git pull` unga tegmaydi va deploy'dan keyin videolar joyida qoladi.
 * Boshqa diskka ko'chirish kerak bo'lsa: UPLOAD_DIR=/var/autostart-uploads
 */
export const UPLOAD_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.resolve(__dirname, '../uploads');

/** Amaliy mashg'ulot videolari shu papkada */
export const LESSON_DIR = path.join(UPLOAD_DIR, 'lessons');

/** Papka yo'q bo'lsa yaratadi va yo'lini qaytaradi */
export function ensureLessonDir(): string {
  fs.mkdirSync(LESSON_DIR, { recursive: true });
  return LESSON_DIR;
}

/**
 * Bazadagi nomdan diskdagi to'liq yo'lni yasaydi.
 * path.basename — bazaga qandaydir yo'l bilan "../../etc/passwd" tushib qolsa ham
 * papkadan tashqariga chiqib ketmaslik uchun.
 */
export function lessonFilePath(fileName: string): string {
  return path.join(ensureLessonDir(), path.basename(fileName));
}

/**
 * Mobil ilova uchun siqilgan nusxaning yo'li — asl fayl yonida turadi:
 *   1788519069530-8910d77db6ba.mp4          ← sayt oladi (asl, tegilmaydi)
 *   1788519069530-8910d77db6ba.mp4.mobil.mp4 ← ilova oladi (siqilgan)
 * Alohida maydon bazaga qo'shilmadi: fayl bor-yo'qligi o'zi yetarli belgi.
 */
export function mobilFilePath(fileName: string): string {
  return lessonFilePath(fileName) + '.mobil.mp4';
}

/** Dars muqovasi (ro'yxatda ko'rinadigan kichik JPEG) — asl fayl yonida: <fayl>.poster.jpg */
export function posterFilePath(fileName: string): string {
  return lessonFilePath(fileName) + '.poster.jpg';
}

/**
 * Tarifi yetmaganlarga beriladigan bepul namuna uzunligi (video.ts): amaliy mashg'ulot va savol videosi — 20 s
 * (2026-12-01, @Hisobchi: "20 sekunda bepul, keyin tarif sotib oling"; avval 30 s), audio sharh — 10 s (2026-12-03: "ovozda ham 10 sek"; avval 15 s)
 * ("10 sekund, 15 sekund izoh berib turib keyin [tarif oynasini] qo'ysak").
 */
export const NAMUNA_SONIYA = 20;
export const AUDIO_NAMUNA_SONIYA = 10;

/** Dars namunasi (video.ts → namunaYasa): <fayl>.namuna20.mp4 — uzunlik nomda: o'zgarsa yangisi yasaladi */
export function namunaFilePath(fileName: string): string {
  return lessonFilePath(fileName) + `.namuna${NAMUNA_SONIYA}.mp4`;
}

/** Faylni o'chiradi; yo'q bo'lsa ham xato bermaydi */
export function lessonFileniOchir(fileName: string) {
  try { fs.unlinkSync(lessonFilePath(fileName)); } catch { /* fayl allaqachon yo'q */ }
  // Siqilgan nusxa, muqova va namuna ham ketadi — aks holda diskda egasiz fayl qoladi
  try { fs.unlinkSync(mobilFilePath(fileName)); } catch { /* bo'lmasligi ham mumkin */ }
  try { fs.unlinkSync(posterFilePath(fileName)); } catch { /* bo'lmasligi ham mumkin */ }
  try { fs.unlinkSync(namunaFilePath(fileName)); } catch { /* bo'lmasligi ham mumkin */ }
}

/** Savollarning video tushunchalari shu papkada (bazada faqat fayl nomi) */
export const SAVOL_VIDEO_DIR = path.join(UPLOAD_DIR, 'savol-video');

export function ensureSavolVideoDir(): string {
  fs.mkdirSync(SAVOL_VIDEO_DIR, { recursive: true });
  return SAVOL_VIDEO_DIR;
}

/** Bazadagi nomdan to'liq yo'l (path.basename — papkadan chiqib ketmaslik uchun) */
export function savolVideoYoli(fileName: string): string {
  return path.join(ensureSavolVideoDir(), path.basename(fileName));
}

/** Savol videosining bepul namunasi (video.ts → savolVideoNamuna): <fayl>.namuna20.mp4 */
export function savolVideoNamunaYoli(fileName: string): string {
  return savolVideoYoli(fileName) + `.namuna${NAMUNA_SONIYA}.mp4`;
}

export function savolVideoniOchir(fileName?: string | null) {
  if (!fileName) return;
  try { fs.unlinkSync(savolVideoYoli(fileName)); } catch { /* allaqachon yo'q */ }
  try { fs.unlinkSync(savolVideoNamunaYoli(fileName)); } catch { /* bo'lmasligi ham mumkin */ }
}

/** Audio sharh namunalari (bazadagi ovozdan kesiladi): <savolId>-<xesh>.mp3 */
export const AUDIO_NAMUNA_DIR = path.join(UPLOAD_DIR, 'audio-namuna');

/** Toifalar — admin va foydalanuvchi sahifalari shu ro'yxatga tayanadi */
export const TOIFALAR = ['A', 'B', 'C', 'D', 'E', 'BC', 'CE', 'Boshqa'] as const;

/** Kelgan toifani ro'yxatdagi qiymatga keltiradi; notanishi — "Boshqa" */
export function toifaniTekshir(raw: any): string {
  const v = String(raw || '').trim().toUpperCase();
  const topildi = (TOIFALAR as readonly string[]).find((t) => t.toUpperCase() === v);
  return topildi || 'Boshqa';
}
