import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { spawn } from 'child_process';
import { prisma } from './prisma';
import {
  AUDIO_NAMUNA_DIR, AUDIO_NAMUNA_SONIYA, LESSON_DIR, NAMUNA_SONIYA, SAVOL_VIDEO_DIR,
  lessonFilePath, mobilFilePath, namunaFilePath, posterFilePath, savolVideoNamunaYoli, savolVideoYoli,
} from './uploads';

export { NAMUNA_SONIYA, AUDIO_NAMUNA_SONIYA };

/**
 * SIQILGAN NUSXA (1080p) VA MUQOVA
 *
 * Asl fayl — 4K, 20–30 Mbit/s, 1,5–2,7 GB. Ko'rish uchun sayt ham, ilova ham yonidagi siqilgan nusxani
 * oladi — 4K ni server ham, talabaning interneti ham tez bera olmasdi (2026-11-14). Ro'yxatlarda esa
 * videoning o'zi emas, kichik JPEG muqova ko'rsatiladi.
 * 2026-12-04 dan siqish tugagach asl fayl o'chiriladi (aslniAlmashtir, pastda) — disk yetmay qolayotgan edi.
 *
 * Siqish ffmpeg bilan, fonda bajariladi — admin yuklash tugagach kutib
 * turmaydi. ffmpeg o'rnatilmagan bo'lsa hech narsa buzilmaydi: nusxa
 * yaratilmaydi, ilova asl faylni oladi (avvalgidek).
 */

/**
 * Siqish sozlamasi (2026-12-10, egasi: "Shablon video sifati juda yomon — 1.5 GB li videoni 18 MB qilib qo'yibdi").
 * Avval 720p, CRF 28, "veryfast" edi: 9:49 lik 19-shablon videosi ~0,25 Mbit/s bo'lib qolgan, ustoz ko'rsatayotgan
 * ekrandagi test matni o'qib bo'lmas darajada xira chiqqan. Endi:
 *   - 1080p — uzun tomoni 1920 gacha (tik video ham), kichik video kattalashtirilmaydi;
 *   - CRF 23, "fast" — ekrandagi mayda matn tiniq; jim sahna (ustoz + ekran) ~1 Mbit/s: 10 daqiqa ≈ 70–130 MB;
 *   - 3 Mbit/s cho'qqi chegarasi — harakatli avtodrom videosi ham mobil internetda oqadi;
 *   - yuv420p, High profil — 10 bitli telefon videosi ham hamma Android'da ochilsin;
 *   - ovoz 128 kbit/s.
 * Sinov (4K, mayda matnli ekran, kamera shovqini bilan): eski — 0,22 Mbit/s, matn yoyilib ketgan; yangi — 1,1 Mbit/s,
 * matn tiniq; CRF 21 + 4 Mbit/s (3,7 Mbit/s) ko'zga deyarli farq qilmadi — keraksiz og'ir.
 * Eski (xira) nusxalarni qayta siqib bo'lmaydi — asli o'chirilgan; admin videoni qayta yuklaydi.
 * Ikkala tomon ham juft (trunc(x/2)*2 va -2): libx264 + yuv420p toq o'lchamni qabul qilmaydi — 1365×768 kabi ekran
 * yozuvi siqilmay qolardi (2026-12-10, deploy oldi tekshiruvi).
 */
const KODLASH = [
  '-vf', "scale='if(gte(iw,ih),trunc(min(1920,iw)/2)*2,-2)':'if(gte(iw,ih),-2,trunc(min(1920,ih)/2)*2)'",
  '-c:v', 'libx264', '-preset', 'fast', '-crf', '23', '-maxrate', '3M', '-bufsize', '6M',
  '-pix_fmt', 'yuv420p', '-profile:v', 'high',
  '-c:a', 'aac', '-b:a', '128k',
  '-movflags', '+faststart',
];

/** Linux serverda ffmpeg eng past ustuvorlikda (nice 19) — siqish faqat bo'sh protsessor vaqtini oladi, sayt sekinlashmaydi */
function ffmpegFonda(args: string[]) {
  return process.platform === 'win32' ? spawn('ffmpeg', args) : spawn('nice', ['-n', '19', 'ffmpeg', ...args]);
}

/** Bir vaqtda bitta ffmpeg — server boshqa ish qilolmay qolmasin */
const navbat: string[] = [];
let ishlayapti = false;

let ffmpegHolati: boolean | null = null;
/** ffmpeg o'rnatilganmi (bir marta tekshiriladi) */
export function ffmpegBormi(): Promise<boolean> {
  if (ffmpegHolati !== null) return Promise.resolve(ffmpegHolati);
  return new Promise((resolve) => {
    // Linux serverda eng past ustuvorlik (nice 19): siqish faqat bo'sh
    // protsessor vaqtidan foydalanadi — sayt sekinlashmaydi.
    const [buyruq, oldi] = process.platform === 'win32' ? ['ffmpeg', [] as string[]] : ['nice', ['-n', '19', 'ffmpeg']];
    const p = spawn(buyruq, [
      ...oldi,'-version']);
    p.on('error', () => { ffmpegHolati = false; resolve(false); });
    p.on('close', (kod) => { ffmpegHolati = kod === 0; resolve(ffmpegHolati); });
  });
}

/**
 * Dars muqovasi: videoning 20-soniyasidagi kadr (boshidagi logotip emas — dars mazmuni; qisqa
 * videoda 1-soniya), eni 640px JPEG (~30–60 KB). Bir marta yasaladi
 * va diskda saqlanadi. Siqilgan nusxa bo'lsa o'shandan (tez), bo'lmasa asl fayldan.
 * Bir vaqtda bitta fayl uchun bitta ffmpeg.
 */
const muqovaJarayon = new Map<string, Promise<boolean>>();
export function muqovaYasa(fileName: string): Promise<boolean> {
  const chiqish = posterFilePath(fileName);
  try { if (fs.statSync(chiqish).size > 0) return Promise.resolve(true); } catch { /* hali yo'q */ }
  const bor = muqovaJarayon.get(fileName);
  if (bor) return bor;
  const kirish = mobilNusxaBormi(fileName) ? mobilFilePath(fileName) : lessonFilePath(fileName);
  const vaqtinchalik = chiqish + '.tmp';
  // Bitta kadr: soniya — qayerdan; muvaffaqiyatli bo'lsa true
  const kadr = (soniya: string) => new Promise<boolean>((resolve) => {
    const f = spawn('ffmpeg', ['-y', '-ss', soniya, '-i', kirish, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', '-f', 'image2', vaqtinchalik]);
    f.on('error', () => resolve(false));
    f.on('close', (kod) => {
      try {
        if (kod === 0 && fs.statSync(vaqtinchalik).size > 0) { fs.renameSync(vaqtinchalik, chiqish); return resolve(true); }
      } catch { /* pastda */ }
      try { fs.unlinkSync(vaqtinchalik); } catch { /* yo'q */ }
      resolve(false);
    });
  });
  const p = (fs.existsSync(kirish) ? kadr('20').then((ok) => ok || kadr('1')) : Promise.resolve(false))
    .finally(() => muqovaJarayon.delete(fileName));
  muqovaJarayon.set(fileName, p);
  return p;
}

/**
 * BEPUL NAMUNA — faylning boshidan qisqa bo'lak (2026-11-30, @Hisobchi: "Amaliy mashg'ulot oddiy tarifda berk
 * bo'lishi kerak, deylik 30 sekund ko'rsatib keyin tarif sotib olishni taklif qilsak"; 2026-12-01 — 20 s, savol
 * videosi va audio sharh ham shunday). Tarifi yetmaganlarga to'liq fayl emas, shu qisqa nusxa beriladi — to'liq
 * fayl manzili ochilib qolmaydi. Namuna bir marta yasalib diskda turadi; bir fayl uchun bir vaqtda bitta ffmpeg.
 * urinishlar — kodlash variantlari (birinchisi o'tmasa keyingisi: tez nusxalash, keyin qayta siqish).
 */
const COPY_MP4 = ['-c', 'copy', '-movflags', '+faststart'];
const SIQ_MP4 = KODLASH;
const kesishJarayon = new Map<string, Promise<boolean>>();
function boshiniKes(kirish: string, chiqish: string, soniya: number, urinishlar: string[][], format: string): Promise<boolean> {
  try { if (fs.statSync(chiqish).size > 0) return Promise.resolve(true); } catch { /* hali yo'q */ }
  const bor = kesishJarayon.get(chiqish);
  if (bor) return bor;
  const vaqtinchalik = chiqish + '.tmp';
  const bir = (kodlash: string[]) => new Promise<boolean>((resolve) => {
    const f = spawn('ffmpeg', ['-y', '-i', kirish, '-t', String(soniya), ...kodlash, '-f', format, vaqtinchalik]);
    f.on('error', () => resolve(false));
    f.on('close', (kod) => {
      try {
        if (kod === 0 && fs.statSync(vaqtinchalik).size > 0) { fs.renameSync(vaqtinchalik, chiqish); return resolve(true); }
      } catch { /* pastda */ }
      try { fs.unlinkSync(vaqtinchalik); } catch { /* yo'q */ }
      resolve(false);
    });
  });
  const p = (async () => {
    if (!fs.existsSync(kirish)) return false;
    for (const k of urinishlar) if (await bir(k)) return true;
    return false;
  })().finally(() => kesishJarayon.delete(chiqish));
  kesishJarayon.set(chiqish, p);
  return p;
}

/** Amaliy mashg'ulot namunasi: siqilgan nusxa bo'lsa undan (-c copy, bir soniyada), bo'lmasa asl fayldan siqib */
export function namunaYasa(fileName: string): Promise<boolean> {
  const mobil = mobilNusxaBormi(fileName);
  const kirish = mobil ? mobilFilePath(fileName) : lessonFilePath(fileName);
  return boshiniKes(kirish, namunaFilePath(fileName), NAMUNA_SONIYA, mobil ? [COPY_MP4] : [SIQ_MP4], 'mp4');
}

/** Savol videosi (video sharh) namunasi — Silver tarifi yo'qlarga (2026-12-01) */
export function savolVideoNamuna(fileName: string): Promise<boolean> {
  return boshiniKes(savolVideoYoli(fileName), savolVideoNamunaYoli(fileName), NAMUNA_SONIYA, [COPY_MP4, SIQ_MP4], 'mp4');
}

/**
 * Audio sharh namunasi (2026-12-01): ovoz bazada saqlanadi — vaqtinchalik faylga yozilib, boshidagi AUDIO_NAMUNA_SONIYA (10) soniyasi
 * MP3 ga kesiladi. Nomida ovozning xeshi bor: admin ovozni almashtirsa namuna ham yangidan yasaladi (eskisi o'chadi).
 * Namunani yasab bo'lmasa (ffmpeg yo'q) — null, server avvalgidek 403 qaytaradi.
 */
const audioJarayon = new Map<string, Promise<string | null>>();
export function audioNamuna(savolId: number, data: Uint8Array): Promise<string | null> {
  const xesh = crypto.createHash('md5').update(data).digest('hex').slice(0, 12);
  const nom = `${savolId}-${xesh}-${AUDIO_NAMUNA_SONIYA}`;
  const chiqish = path.join(AUDIO_NAMUNA_DIR, nom + '.mp3');
  try { if (fs.statSync(chiqish).size > 0) return Promise.resolve(chiqish); } catch { /* hali yo'q */ }
  const bor = audioJarayon.get(chiqish);
  if (bor) return bor;
  const p = (async () => {
    fs.mkdirSync(AUDIO_NAMUNA_DIR, { recursive: true });
    const kirish = path.join(AUDIO_NAMUNA_DIR, nom + '.asl');
    fs.writeFileSync(kirish, data);
    try {
      if (!(await boshiniKes(kirish, chiqish, AUDIO_NAMUNA_SONIYA, [['-vn', '-c:a', 'libmp3lame', '-b:a', '64k']], 'mp3'))) return null;
    } finally {
      try { fs.unlinkSync(kirish); } catch { /* yo'q */ }
    }
    // Shu savolning eski namunalari (ovoz almashgan) — o'chiriladi
    for (const f of fs.readdirSync(AUDIO_NAMUNA_DIR)) {
      if (f.startsWith(savolId + '-') && f !== nom + '.mp3') { try { fs.unlinkSync(path.join(AUDIO_NAMUNA_DIR, f)); } catch { /* yo'q */ } }
    }
    return chiqish;
  })().catch(() => null).finally(() => audioJarayon.delete(chiqish));
  audioJarayon.set(chiqish, p);
  return p;
}

/** Server ishga tushganda: eski uzunlikdagi namunalar (30 soniyalik ….namuna.mp4 va h.k.) o'chiriladi — keshi, kerak bo'lsa yangisi yasaladi */
export function eskiNamunalarniTozala() {
  const joriy = `.namuna${NAMUNA_SONIYA}.mp4`;
  for (const papka of [LESSON_DIR, SAVOL_VIDEO_DIR]) {
    let fayllar: string[] = [];
    try { fayllar = fs.readdirSync(papka); } catch { continue; }
    for (const f of fayllar) {
      if (/\.namuna\d*\.mp4(\.tmp)?$/.test(f) && !f.endsWith(joriy)) {
        try { fs.unlinkSync(path.join(papka, f)); } catch { /* yo'q */ }
      }
    }
  }
}

/** Siqilgan nusxa tayyormi */
export function mobilNusxaBormi(fileName: string): boolean {
  try { return fs.statSync(mobilFilePath(fileName)).size > 0; } catch { return false; }
}

/** Darsni navbatga qo'yadi (takrorlanmaydi) va navbatni yurgizadi */
export function mobilNusxaNavbatga(fileName: string) {
  if (!fileName || navbat.includes(fileName) || mobilNusxaBormi(fileName)) return;
  navbat.push(fileName);
  navbatniYurgiz();
}

async function navbatniYurgiz() {
  if (ishlayapti) return;
  const fileName = navbat.shift();
  if (!fileName) return;

  if (!(await ffmpegBormi())) {
    console.warn('[video] ffmpeg topilmadi — mobil nusxa yaratilmaydi. O‘rnatish: sudo apt install -y ffmpeg');
    navbat.length = 0;
    return;
  }

  ishlayapti = true;
  try {
    await siq(fileName);
    // Muqova va namuna siqilgan nusxadan qayta yasalsin (yuklash paytida asl fayldan yasalgan bo'lishi mumkin)
    try { fs.unlinkSync(posterFilePath(fileName)); } catch { /* yo'q */ }
    await muqovaYasa(fileName);
    try { fs.unlinkSync(namunaFilePath(fileName)); } catch { /* yo'q */ }
    await namunaYasa(fileName);
    await aslniAlmashtir(fileName);
  } catch (e: any) {
    console.error('[video] siqishda xato:', fileName, e?.message || e);
  } finally {
    ishlayapti = false;
    if (navbat.length) navbatniYurgiz();
  }
}

/** Video davomiyligi (soniya) — `ffmpeg -i` sarlavhasidagi "Duration: 00:12:34.56" dan; aniqlab bo'lmasa null */
function davomiylik(fayl: string): Promise<number | null> {
  return new Promise((resolve) => {
    let matn = '';
    const p = spawn('ffmpeg', ['-hide_banner', '-i', fayl]);
    p.stderr.on('data', (d) => { if (matn.length < 20000) matn += String(d); });
    p.on('error', () => resolve(null));
    // Chiqish fayli berilmagani uchun ffmpeg 1 kodi bilan tugaydi — bu normal, faqat matn kerak
    p.on('close', () => {
      const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(matn);
      const s = m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : NaN;
      resolve(Number.isFinite(s) && s > 0 ? s : null);
    });
  });
}

/**
 * ASL FAYLNI O'CHIRISH (2026-12-04, egasi tanladi: "Asl nusxani o'chirish") — 1,8 GB lik shablon videolarining
 * asli diskda qolsa 62 tadan 2 tasi sig'ardi. Siqilgan nusxa tayyor va butun bo'lsa (davomiyligi aslnikidan
 * 2 soniyadan ko'p farq qilmasa) asl nom siqilgan faylga HARD LINK bo'ladi: asl faylni o'qiydigan hamma joy
 * (zaxira yo'l, muqova, namuna) avvalgidek ishlaydi, diskda esa bitta 720p fayl. Qayta tiklab bo'lmaydi —
 * kerak bo'lsa admin videoni qayta yuklaydi. ASL_VIDEO_SAQLA=1 (.env) — o'chirilmaydi (disk kengaytirilsa).
 */
export async function aslniAlmashtir(fileName: string): Promise<number> {
  if (process.env.ASL_VIDEO_SAQLA === '1') return 0;
  const asl = lessonFilePath(fileName);
  const mobil = mobilFilePath(fileName);
  let a: fs.Stats, m: fs.Stats;
  try { a = fs.statSync(asl); m = fs.statSync(mobil); } catch { return 0; }
  if (a.ino === m.ino) { await hajmniYoz(fileName, m.size); return 0; } // allaqachon almashgan — bazadagi hajm ham to'g'ri bo'lsin
  if (m.size === 0 || m.size >= a.size) return 0; // siqish foyda bermagan
  const [da, dm] = await Promise.all([davomiylik(asl), davomiylik(mobil)]);
  if (!da || !dm || Math.abs(da - dm) > 2) {
    console.warn(`[video] ${fileName}: asl fayl qoldirildi — nusxa davomiyligi mos emas (${da} / ${dm} s)`);
    return 0;
  }
  const vaqtinchalik = asl + '.almash';
  try { fs.unlinkSync(vaqtinchalik); } catch { /* yo'q */ }
  fs.linkSync(mobil, vaqtinchalik);
  fs.renameSync(vaqtinchalik, asl); // bir zumda almashadi; ochiq turgan o'qish tugagach joy bo'shaydi
  console.log(`[video] ${fileName}: asl fayl o'chirildi, ${(a.size / 1048576).toFixed(0)} MB bo'shadi`);
  await hajmniYoz(fileName, m.size);
  return a.size;
}

/**
 * Bazadagi hajm — diskdagi faylniki (2026-12-04, egasi: "yuklangan video 1.7 GB turipti, o'lchami kichiklashmadi"):
 * sizeBytes yuklash paytida yoziladi, asl fayl siqilgan nusxa bilan almashgach admin ro'yxatlari (shablon
 * videolari, Smart darslar, amaliy darslar) va ilovadagi Amaliy ro'yxati eski 1,7 GB ni ko'rsatib turardi.
 * To'g'ridan-to'g'ri SQL: updatedAt o'zgarmasin — video manzilidagi ?v= undan, ilovadagi keshlangan video qayta
 * yuklanmasin. Xato bo'lsa ham video ishi to'xtamaydi.
 */
async function hajmniYoz(fileName: string, hajm: number) {
  try {
    await prisma.$transaction([
      prisma.$executeRaw`UPDATE "Lesson" SET "sizeBytes" = ${hajm} WHERE "fileName" = ${fileName} AND "sizeBytes" <> ${hajm}`,
      prisma.$executeRaw`UPDATE "ShablonVideo" SET "sizeBytes" = ${hajm} WHERE "fileName" = ${fileName} AND "sizeBytes" <> ${hajm}`,
      prisma.$executeRaw`UPDATE "SmartDars" SET "sizeBytes" = ${hajm} WHERE "fileName" = ${fileName} AND "sizeBytes" <> ${hajm}`,
    ]);
  } catch (e: any) {
    console.error('[video] bazadagi hajmni yangilab bo‘lmadi:', fileName, e?.message || e);
  }
}

/** Server ishga tushganda: siqilgan nusxasi bor, lekin asli hali turgan videolar (2026-12-04 gacha yuklanganlar) */
export async function asllarniAlmashtir() {
  let fayllar: string[] = [];
  try { fayllar = fs.readdirSync(LESSON_DIR); } catch { return; }
  if (!(await ffmpegBormi())) return;
  let jami = 0;
  for (const f of fayllar) {
    if (!f.endsWith('.mp4') || /\.(mobil|namuna\d*)\.mp4$/.test(f)) continue;
    if (!fayllar.includes(f + '.mobil.mp4')) continue;
    try { jami += await aslniAlmashtir(f); } catch (e: any) { console.error('[video] asl faylni almashtirib bo‘lmadi:', f, e?.message || e); }
  }
  if (jami) console.log(`[video] eski asl fayllar: ${(jami / 1024 ** 3).toFixed(1)} GB bo'shadi`);
}

/** Bitta faylni siqadi: 1080p, H.264 (KODLASH), faststart (birinchi kadr tez ochilsin) */
export function siq(fileName: string): Promise<void> {
  const kirish = lessonFilePath(fileName);
  const chiqish = mobilFilePath(fileName);
  // Yarim qolgan fayl "tayyor" deb o'qilmasligi uchun avval .tmp ga yozamiz
  const vaqtinchalik = chiqish + '.tmp';

  return new Promise((resolve, reject) => {
    if (!fs.existsSync(kirish)) return reject(new Error('asl fayl yo‘q: ' + fileName));

    const p = ffmpegFonda([
      '-y', '-i', kirish,
      ...KODLASH,
      // Format ochiq ko'rsatiladi: chiqish fayli `.tmp` bilan tugagani uchun
      // ffmpeg uni kengaytmasidan aniqlay olmaydi va "Unable to find a
      // suitable output format" deb to'xtab qoladi.
      '-f', 'mp4',
      vaqtinchalik,
    ]);

    let xato = '';
    p.stderr.on('data', (d) => { xato = String(d).slice(-500); });
    p.on('error', reject);
    p.on('close', (kod) => {
      if (kod !== 0) {
        try { fs.unlinkSync(vaqtinchalik); } catch { /* yo'q bo'lsa ham mayli */ }
        return reject(new Error('ffmpeg xatosi (' + kod + '): ' + xato));
      }
      try {
        fs.renameSync(vaqtinchalik, chiqish);
        const a = fs.statSync(kirish).size;
        const b = fs.statSync(chiqish).size;
        console.log(`[video] ${fileName}: ${(a / 1048576).toFixed(0)} MB → ${(b / 1048576).toFixed(0)} MB`);
        resolve();
      } catch (e) { reject(e as Error); }
    });
  });
}
