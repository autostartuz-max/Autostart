import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { requireUser } from '../auth';
import { IMKONIYAT_DARAJA, kalitDarajasi, tarifDarajasi } from '../tarif';
import {
  NAMUNA_SONIYA, UPLOAD_DIR, ensureLessonDir, lessonFilePath, lessonFileniOchir, mobilFilePath, namunaFilePath, posterFilePath,
  diskTekshir, diskYetmasa,
} from '../uploads';
import { mobilNusxaBormi, mobilNusxaNavbatga, muqovaYasa, namunaYasa } from '../video';
import { BALL, ballQosh } from '../ball';
import { keshla } from '../kesh';

/**
 * 2026-12-03 (@Hisobchi vazifalari #30–#33):
 *  - Shablon videolari: har 20 talik shablonga bitta video dars (test oynasidagi "Video").
 *  - Smart darslar: muhim mavzu bo'yicha video + 4–5 ta test (Premium).
 *  - Avatar: o'zi yuklagan rasm yoki tayyor chizilgan avatar.
 *  - Dars jadvali: nazariy/amaliy dars kunlari va soati — push-eslatma uchun (darsEslatma.ts).
 * Video fayllar amaliy darslar papkasida (uploads/lessons): siqilgan 720p nusxa, muqova va bepul namuna
 * amaliy mashg'ulotlardagi yo'l bilan yasaladi (video.ts).
 */
export const darslarRouter = Router();
export const darslarAdminRouter = Router();

const ah =
  (fn: (req: Request, res: Response) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);

/* ────────────────────────── Video yuklash va berish (umumiy) ────────────────────────── */
const VIDEO_LIMIT_MB = Number(process.env.VIDEO_LIMIT_MB || 8192);
const videoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      try { cb(null, ensureLessonDir()); } catch (e: any) { cb(e, ''); }
    },
    filename: (req, file, cb) => {
      const ext = (path.extname(file.originalname) || '.mp4').toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 6);
      const tur = req.path.startsWith('/smart') ? 'smart' : 'shablon';
      cb(null, `${tur}-${Date.now()}-${crypto.randomBytes(5).toString('hex')}${ext || '.mp4'}`);
    },
  }),
  limits: { fileSize: VIDEO_LIMIT_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!/^video\//.test(file.mimetype)) return cb(new Error('Faqat video fayl yuklash mumkin'));
    cb(null, true);
  },
});
const videoField = (req: Request, res: Response, next: NextFunction) =>
  diskTekshir(req, res, () => videoUpload.single('video')(req, res, (err: any) => {
    if (!err) return next();
    const xabar = err?.code === 'LIMIT_FILE_SIZE'
      ? `Video juda katta — eng ko'pi ${(VIDEO_LIMIT_MB / 1024).toFixed(0)} GB`
      : err?.message || 'Faylni yuklab bo‘lmadi';
    res.status(400).json({ error: xabar });
  }));

/**
 * Yuklashdan oldin tekshiruv (brauzerdagi yuklash navbati chaqiradi): video sig'adimi. Javob kelmay turib 1-2 GB
 * yuborilmasin — server erta rad etsa, brauzer buni ko'pincha "tarmoq uzildi" deb ko'rsatadi.
 */
darslarAdminRouter.get('/disk-joy', (req, res) => {
  const xabar = diskYetmasa(Number(req.query.hajm) || 0);
  res.json({ ok: !xabar, xabar });
});

/**
 * Videoni berish: tarifi yetmasa — 20 soniyalik namuna (X-Namuna), aks holda siqilgan nusxa (bo'lmasa asl fayl), Range bilan.
 * bepul — tarif tekshirilmaydi (1-shablon kabi namuna bo'limlar).
 */
async function videoniBer(req: Request, res: Response, fileName: string, kerakDaraja: number, bepul = false) {
  const sendOpt = (headers: Record<string, string>) => ({ acceptRanges: true, headers });
  const xatoBolsa = (err: any) => { if (err && !res.headersSent) res.status(404).json({ error: 'Videoni o‘qib bo‘lmadi' }); };
  if (!bepul && kalitDarajasi(req.query.k) < kerakDaraja) {
    if (!(await namunaYasa(fileName))) return res.status(403).json({ error: 'Bu video tarifda ochiladi' });
    return res.sendFile(namunaFilePath(fileName), sendOpt({ 'Content-Type': 'video/mp4', 'Cache-Control': 'private, max-age=3600', 'X-Namuna': String(NAMUNA_SONIYA) }), xatoBolsa);
  }
  const mobil = mobilNusxaBormi(fileName);
  const fayl = mobil ? mobilFilePath(fileName) : lessonFilePath(fileName);
  if (!fs.existsSync(fayl)) return res.status(404).json({ error: 'Video fayli topilmadi' });
  res.sendFile(fayl, sendOpt({ 'Content-Type': 'video/mp4', 'Cache-Control': 'private, max-age=604800' }), xatoBolsa);
}

async function muqovaniBer(res: Response, fileName: string) {
  if (!(await muqovaYasa(fileName))) return res.status(404).json({ error: 'Muqova yo‘q' });
  res.sendFile(posterFilePath(fileName), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400' } });
}

/* ────────────────────────── Shablon videolari ────────────────────────── */
/** Videosi bor shablonlar: [{ shablon, v }] — v: versiya (almashtirilganda manzil o'zgaradi) */
const shablonVideolar = keshla(60_000, async () =>
  (await prisma.shablonVideo.findMany({ select: { shablon: true, updatedAt: true }, orderBy: { shablon: 'asc' } }))
    .map((x) => ({ shablon: x.shablon, v: x.updatedAt.getTime() })));

darslarRouter.get('/shablon-video', ah(async (_req, res) => res.json({ list: await shablonVideolar() })));

// 1-shablon — hammaga ochiq namuna (savollarning audio/videosi kabi); qolgani Silver tarifidan
darslarRouter.get('/shablon-video/:n/video', ah(async (req, res) => {
  const n = Number(req.params.n);
  const sv = Number.isInteger(n) ? await prisma.shablonVideo.findUnique({ where: { shablon: n } }) : null;
  if (!sv) return res.status(404).json({ error: 'Video yo‘q' });
  await videoniBer(req, res, sv.fileName, IMKONIYAT_DARAJA.video, n === 1);
}));

darslarRouter.get('/shablon-video/:n/poster', ah(async (req, res) => {
  const sv = await prisma.shablonVideo.findUnique({ where: { shablon: Number(req.params.n) || 0 } });
  if (!sv) return res.status(404).json({ error: 'Video yo‘q' });
  await muqovaniBer(res, sv.fileName);
}));

/** Shablon videosi oxirigacha ko'rildi — shablon sharhi coini (+20, har shablon bir marta; savol videolari bilan bir kalit) */
darslarRouter.post('/shablon-video/:n/korildi', requireUser, ah(async (req, res) => {
  const men = (req as any).userId as number;
  const n = Number(req.params.n);
  const sv = Number.isInteger(n) ? await prisma.shablonVideo.findUnique({ where: { shablon: n }, select: { shablon: true } }) : null;
  if (!sv) return res.status(404).json({ error: 'Video yo‘q' });
  if (n !== 1 && (await tarifDarajasi(men)).daraja < IMKONIYAT_DARAJA.video) return res.json({ ok: false, sabab: 'namuna', ball: 0 });
  const ok = await ballQosh(men, 'sharh', BALL.sharh, `sharh:${n}`);
  res.json({ ok, ball: ok ? BALL.sharh : 0 });
}));

darslarAdminRouter.get('/shablon-video', ah(async (_req, res) => {
  const [list, maks] = await Promise.all([
    prisma.shablonVideo.findMany({ orderBy: { shablon: 'asc' } }),
    prisma.question.aggregate({ _max: { shablon: true } }),
  ]);
  res.json({
    list: list.map((x) => ({ ...x, tayyor: mobilNusxaBormi(x.fileName) })),
    shablonSoni: maks._max.shablon || 0,
    limitMb: VIDEO_LIMIT_MB,
  });
}));

darslarAdminRouter.post('/shablon-video/:n', videoField, ah(async (req, res) => {
  const n = Number(req.params.n);
  const f = req.file;
  if (!f) return res.status(400).json({ error: 'Video fayl tanlanmagan' });
  if (!Number.isInteger(n) || n < 1 || n > 500) { lessonFileniOchir(f.filename); return res.status(400).json({ error: 'Shablon raqami noto‘g‘ri' }); }
  const eski = await prisma.shablonVideo.findUnique({ where: { shablon: n } });
  const sv = await prisma.shablonVideo.upsert({
    where: { shablon: n },
    update: { fileName: f.filename, sizeBytes: f.size },
    create: { shablon: n, fileName: f.filename, sizeBytes: f.size },
  });
  if (eski && eski.fileName !== f.filename) lessonFileniOchir(eski.fileName);
  shablonVideolar.tozala();
  mobilNusxaNavbatga(f.filename);
  res.json({ video: sv });
}));

darslarAdminRouter.delete('/shablon-video/:n', ah(async (req, res) => {
  const n = Number(req.params.n);
  const eski = await prisma.shablonVideo.findUnique({ where: { shablon: n } });
  if (eski) {
    await prisma.shablonVideo.delete({ where: { shablon: n } });
    lessonFileniOchir(eski.fileName);
  }
  shablonVideolar.tozala();
  res.json({ ok: true });
}));

/* ────────────────────────── Smart darslar ────────────────────────── */
interface SmartTest { savol: string; variantlar: { matn: string; togri: boolean }[]; izoh?: string; savolId?: number | null; rasm?: string | null }

/** Admin yuborgan testlarni tekshirib tozalash: bo'sh savol/variantlar tashlanadi, aniq bitta to'g'ri javob */
function testlarniTozala(x: any): SmartTest[] {
  if (!Array.isArray(x)) return [];
  return x.slice(0, 30).map((t: any) => {
    const variantlar = (Array.isArray(t?.variantlar) ? t.variantlar : [])
      .map((v: any) => ({ matn: String(v?.matn || '').trim().slice(0, 400), togri: !!v?.togri }))
      .filter((v: any) => v.matn)
      .slice(0, 8);
    return {
      savol: String(t?.savol || '').trim().slice(0, 1000),
      variantlar,
      izoh: String(t?.izoh || '').trim().slice(0, 2000),
      savolId: Number(t?.savolId) > 0 ? Number(t.savolId) : null,
      rasm: typeof t?.rasm === 'string' && t.rasm.startsWith('/api/') ? t.rasm.slice(0, 300) : null,
    };
  }).filter((t) => t.savol && t.variantlar.length >= 2 && t.variantlar.some((v: any) => v.togri));
}

const smartJson = (d: any, toliq: boolean) => ({
  id: d.id,
  title: d.title,
  description: d.description,
  video: !!d.fileName,
  v: d.updatedAt.getTime(),
  testSoni: Array.isArray(d.testlar) ? d.testlar.length : 0,
  ...(toliq ? { testlar: d.testlar } : {}),
});

/** Ro'yxat — hammaga (Premium'siz ham ko'rinadi: video namunasi va qulf) */
darslarRouter.get('/smart', requireUser, ah(async (_req, res) => {
  const list = await prisma.smartDars.findMany({ where: { status: 'published' }, orderBy: [{ order: 'asc' }, { id: 'asc' }] });
  res.json({ list: list.map((d) => smartJson(d, false)) });
}));

/** Bitta dars. Testlar faqat Premium'ga (yoki xodimga) beriladi; qolganlarga qulf */
darslarRouter.get('/smart/:id', requireUser, ah(async (req, res) => {
  const men = (req as any).userId as number;
  const d = await prisma.smartDars.findUnique({ where: { id: Number(req.params.id) || 0 } });
  if (!d || d.status !== 'published') return res.status(404).json({ error: 'Dars topilmadi' });
  const ochiq = (await tarifDarajasi(men)).daraja >= IMKONIYAT_DARAJA.mavzu;
  res.json({ ...smartJson(d, ochiq), qulf: !ochiq });
}));

darslarRouter.get('/smart/:id/video', ah(async (req, res) => {
  const d = await prisma.smartDars.findUnique({ where: { id: Number(req.params.id) || 0 } });
  if (!d?.fileName || d.status !== 'published') return res.status(404).json({ error: 'Video yo‘q' });
  await videoniBer(req, res, d.fileName, IMKONIYAT_DARAJA.mavzu);
}));

darslarRouter.get('/smart/:id/poster', ah(async (req, res) => {
  const d = await prisma.smartDars.findUnique({ where: { id: Number(req.params.id) || 0 } });
  if (!d?.fileName) return res.status(404).json({ error: 'Muqova yo‘q' });
  await muqovaniBer(res, d.fileName);
}));

/** Smart dars videosi oxirigacha ko'rildi — "nazariy" coin (+20, har dars bir marta; faqat Premium) */
darslarRouter.post('/smart/:id/korildi', requireUser, ah(async (req, res) => {
  const men = (req as any).userId as number;
  const id = Number(req.params.id) || 0;
  const d = await prisma.smartDars.findUnique({ where: { id }, select: { id: true } });
  if (!d) return res.status(404).json({ error: 'Dars topilmadi' });
  if ((await tarifDarajasi(men)).daraja < IMKONIYAT_DARAJA.mavzu) return res.json({ ok: false, sabab: 'namuna', ball: 0 });
  const ok = await ballQosh(men, 'nazariy', BALL.nazariy, `nazariy:smart:${id}`);
  res.json({ ok, ball: ok ? BALL.nazariy : 0 });
}));

darslarAdminRouter.get('/smart', ah(async (_req, res) => {
  const list = await prisma.smartDars.findMany({ orderBy: [{ order: 'asc' }, { id: 'asc' }] });
  res.json({ list: list.map((d) => ({ ...smartJson(d, true), status: d.status, order: d.order, sizeBytes: d.sizeBytes, tayyor: d.fileName ? mobilNusxaBormi(d.fileName) : false })), limitMb: VIDEO_LIMIT_MB });
}));

function smartMaydonlar(b: any) {
  const data: any = {};
  if (b.title !== undefined) data.title = String(b.title).trim().slice(0, 200);
  if (b.description !== undefined) data.description = String(b.description).trim().slice(0, 3000);
  if (b.order !== undefined) data.order = Number(b.order) || 0;
  if (b.status !== undefined) data.status = b.status === 'published' ? 'published' : 'draft';
  if (b.testlar !== undefined) data.testlar = testlarniTozala(b.testlar);
  return data;
}

darslarAdminRouter.post('/smart', ah(async (req, res) => {
  const data = smartMaydonlar(req.body || {});
  if (!data.title) return res.status(400).json({ error: 'Sarlavha kiritilmagan' });
  const d = await prisma.smartDars.create({ data });
  res.json({ dars: { ...smartJson(d, true), status: d.status, order: d.order } });
}));

darslarAdminRouter.patch('/smart/:id', ah(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const data = smartMaydonlar(req.body || {});
  if (data.title === '') return res.status(400).json({ error: 'Sarlavha bo‘sh bo‘lmasin' });
  const bor = await prisma.smartDars.findUnique({ where: { id }, select: { id: true } });
  if (!bor) return res.status(404).json({ error: 'Dars topilmadi' });
  const d = await prisma.smartDars.update({ where: { id }, data });
  res.json({ dars: { ...smartJson(d, true), status: d.status, order: d.order } });
}));

darslarAdminRouter.post('/smart/:id/video', videoField, ah(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const f = req.file;
  if (!f) return res.status(400).json({ error: 'Video fayl tanlanmagan' });
  const eski = await prisma.smartDars.findUnique({ where: { id } });
  if (!eski) { lessonFileniOchir(f.filename); return res.status(404).json({ error: 'Dars topilmadi' }); }
  const d = await prisma.smartDars.update({ where: { id }, data: { fileName: f.filename, sizeBytes: f.size } });
  if (eski.fileName && eski.fileName !== f.filename) lessonFileniOchir(eski.fileName);
  mobilNusxaNavbatga(f.filename);
  res.json({ dars: { ...smartJson(d, true), status: d.status, order: d.order } });
}));

darslarAdminRouter.delete('/smart/:id', ah(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const eski = await prisma.smartDars.findUnique({ where: { id } });
  if (eski) {
    await prisma.smartDars.delete({ where: { id } });
    if (eski.fileName) lessonFileniOchir(eski.fileName);
  }
  res.json({ ok: true });
}));

/** Bankdagi savolni Smart dars testiga olish: matn, variantlar, to'g'ri javob, rasm manzili */
darslarAdminRouter.get('/savol/:id', ah(async (req, res) => {
  const q = await prisma.question.findUnique({
    where: { id: Number(req.params.id) || 0 },
    include: { options: { orderBy: { order: 'asc' } } },
  });
  if (!q) return res.status(404).json({ error: 'Savol topilmadi' });
  res.json({
    savol: q.textLat,
    variantlar: q.options.map((o) => ({ matn: o.textLat, togri: o.isCorrect })),
    izoh: q.explanation || '',
    savolId: q.id,
    rasm: q.imageUrl || null,
  });
}));

/* ────────────────────────── Avatar ────────────────────────── */
export const AVATAR_DIR = path.join(UPLOAD_DIR, 'avatar');
/** Tayyor avatarlar kalitlari (web: ilova/avatarlar.tsx bilan bir xil) */
export const AVATAR_KALITLAR = ['poygachi', 'agent', 'haydovchi', 'taksist', 'motochi', 'yukchi', 'talaba', 'futbolchi', 'ustoz',
  'qiz-haydovchi', 'qiz-poygachi', 'qiz-talaba', 'qiz-romol', 'qiz-ustoz'] as const;

let sharpYuk: Promise<any | null> | null = null;
const sharpOl = () => (sharpYuk ??= Promise.resolve().then(() => require('sharp')).catch(() => null));
const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => (/^image\//.test(file.mimetype) ? cb(null, true) : cb(new Error('Faqat rasm yuklash mumkin'))),
});

/** O'z rasmini yuklash: 320×320 WebP (yuzi o'rtada — markazdan kesiladi), eski rasm o'chadi */
darslarRouter.post('/me/avatar', requireUser, (req, res, next) =>
  avatarUpload.single('rasm')(req, res, (err: any) => {
    if (!err) return next();
    res.status(400).json({ error: err?.code === 'LIMIT_FILE_SIZE' ? 'Rasm juda katta — eng ko‘pi 8 MB' : err?.message || 'Rasmni yuklab bo‘lmadi' });
  }),
ah(async (req, res) => {
  const men = (req as any).userId as number;
  if (!req.file) return res.status(400).json({ error: 'Rasm tanlanmagan' });
  const sharp = await sharpOl();
  if (!sharp) return res.status(500).json({ error: 'Rasmni qayta ishlab bo‘lmadi' });
  let webp: Buffer;
  try {
    webp = await sharp(req.file.buffer).rotate().resize(320, 320, { fit: 'cover', position: 'attention' }).webp({ quality: 82 }).toBuffer();
  } catch {
    return res.status(400).json({ error: 'Rasm o‘qilmadi — boshqa rasm tanlang' });
  }
  fs.mkdirSync(AVATAR_DIR, { recursive: true });
  fs.writeFileSync(path.join(AVATAR_DIR, `${men}.webp`), webp);
  const avatarUrl = `/api/avatar/${men}?v=${Date.now()}`;
  await prisma.user.update({ where: { id: men }, data: { avatarUrl } });
  res.json({ avatarUrl });
}));

/** Tayyor avatar tanlash ({ kalit }) yoki olib tashlash ({ kalit: null }) — yuklangan rasm o'chadi */
darslarRouter.put('/me/avatar', requireUser, ah(async (req, res) => {
  const men = (req as any).userId as number;
  const kalit = req.body?.kalit;
  if (kalit !== null && !(AVATAR_KALITLAR as readonly string[]).includes(String(kalit))) return res.status(400).json({ error: 'Bunday avatar yo‘q' });
  const avatarUrl = kalit === null ? null : `preset:${kalit}`;
  await prisma.user.update({ where: { id: men }, data: { avatarUrl } });
  try { fs.unlinkSync(path.join(AVATAR_DIR, `${men}.webp`)); } catch { /* yo'q edi */ }
  res.json({ avatarUrl });
}));

darslarRouter.get('/avatar/:id', ah(async (req, res) => {
  const fayl = path.join(AVATAR_DIR, `${Number(req.params.id) || 0}.webp`);
  if (!fs.existsSync(fayl)) return res.status(404).json({ error: 'Rasm yo‘q' });
  // Manzilda ?v= bor — almashtirilsa manzil o'zgaradi
  res.sendFile(fayl, { maxAge: 30 * 86400_000, immutable: true, headers: { 'Content-Type': 'image/webp' } });
}));

/* ────────────────────────── Dars jadvali (push-eslatma) ────────────────────────── */
export interface DarsJadvali { darslar: { tur: 'nazariy' | 'amaliy'; kunlar: number[]; soat: string }[]; oldin: number }
export function jadvalniTozala(x: any): DarsJadvali | null {
  if (!x || typeof x !== 'object') return null;
  const darslar = (Array.isArray(x.darslar) ? x.darslar : []).slice(0, 10).map((d: any) => ({
    tur: d?.tur === 'nazariy' ? 'nazariy' as const : 'amaliy' as const,
    kunlar: [...new Set((Array.isArray(d?.kunlar) ? d.kunlar : []).map(Number).filter((k: number) => k >= 1 && k <= 7))].sort() as number[],
    soat: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(d?.soat)) ? String(d.soat) : '',
  })).filter((d: any) => d.kunlar.length && d.soat);
  const oldin = [15, 30, 60, 120, 180].includes(Number(x.oldin)) ? Number(x.oldin) : 60;
  return darslar.length ? { darslar, oldin } : null;
}

darslarRouter.get('/me/dars-jadvali', requireUser, ah(async (req, res) => {
  const u = await prisma.user.findUnique({ where: { id: (req as any).userId }, select: { darsJadvali: true } });
  res.json({ jadval: jadvalniTozala(u?.darsJadvali) });
}));

darslarRouter.put('/me/dars-jadvali', requireUser, ah(async (req, res) => {
  const jadval = jadvalniTozala(req.body?.jadval);
  await prisma.user.update({ where: { id: (req as any).userId }, data: { darsJadvali: jadval ? (jadval as any) : Prisma.DbNull } });
  res.json({ jadval });
}));
