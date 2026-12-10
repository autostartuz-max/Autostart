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

/**
 * Disk to'lsa butun sayt yiqiladi (Postgres yoza olmay qoladi). Shuning uchun video yuklashdan oldin: fayl o'zi
 * + siqilgan nusxa (~30%) + kamida 3 GB zaxira bo'sh qolishi shart (2026-12-04; 1,8 GB lik shablon videolari).
 */
const DISK_ZAXIRA = 3 * 1024 ** 3;
const gb = (n: number) => (n / 1024 ** 3).toFixed(1).replace('.', ',');
export function diskJoyi(): number | null {
  try { const s = fs.statfsSync(UPLOAD_DIR); return s.bavail * s.bsize; } catch { return null; }
}
/** hajm baytli video sig'adimi: null — sig'adi, aks holda admin uchun xabar */
export function diskYetmasa(hajm: number): string | null {
  const bosh = diskJoyi();
  if (bosh === null || !(hajm > 0)) return null;
  if (bosh - hajm * 1.3 >= DISK_ZAXIRA) return null;
  return `Serverda joy yetmaydi: ${gb(bosh)} GB bo‘sh, video ${gb(hajm)} GB. Sayt ishlashi uchun kamida 3 GB bo‘sh `
    + 'qolishi kerak — serverning diskini kengaytirish yoki keraksiz fayllarni o‘chirish kerak.';
}
/** Express oraliq qatlami: multer'dan oldin, Content-Length bo'yicha */
export function diskTekshir(req: { headers: Record<string, any> }, res: any, next: () => void) {
  const xabar = diskYetmasa(Number(req.headers['content-length']) || 0);
  if (!xabar) return next();
  res.set('Connection', 'close');
  res.status(507).json({ error: xabar });
}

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
 * Siqilgan (720p) nusxaning yo'li — asl fayl yonida turadi (sayt ham, ilova ham shuni oladi):
 *   1788519069530-8910d77db6ba.mp4          ← asl; 2026-12-04 dan siqilgach shu nusxaga hard link (video.ts aslniAlmashtir)
 *   1788519069530-8910d77db6ba.mp4.mobil.mp4 ← siqilgan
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

/**
 * Toifalar — admin va foydalanuvchi sahifalari shu ro'yxatga tayanadi.
 * Nazariy — O'rganish → "Video darsliklar" (nazariy video darslar, 2026-12-10); avtodrom ro'yxatiga kirmaydi.
 */
export const TOIFALAR = ['A', 'B', 'C', 'D', 'E', 'BC', 'CE', 'Boshqa', 'Nazariy'] as const;
export const NAZARIY = 'Nazariy';

/** Kelgan toifani ro'yxatdagi qiymatga keltiradi; notanishi — "Boshqa" */
export function toifaniTekshir(raw: any): string {
  const v = String(raw || '').trim().toUpperCase();
  const topildi = (TOIFALAR as readonly string[]).find((t) => t.toUpperCase() === v);
  return topildi || 'Boshqa';
}
