import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { PORT, HOST, DEV_AUTH } from './env';
import { userRouter, keshlarniIsit } from './routes/user';
import { eslatmaPushniBoshla } from './eslatmaPush';
import { darsEslatmasiniBoshla } from './darsEslatma';
import { oktagonRouter } from './routes/oktagon';
import { ballRouter } from './routes/ball';
import { adminRouter } from './routes/admin';
import { darslarRouter, darslarAdminRouter } from './routes/darslar';
import { darslikRouter, darslikAdminRouter } from './routes/darslik';
import { avtomaktabRouter, avtomaktabAdminRouter } from './routes/avtomaktab';
import { simRouter, simAdminRouter } from './routes/sim';
import { tarifRouter, tarifAdminRouter } from './routes/tarif';
import { tolovTizimRouter, tolovOchiqRouter } from './routes/tolov';
import { requireAdmin } from './auth';
import { rateLimit } from './rateLimit';

const app = express();
// nginx reverse-proxy orqasida — haqiqiy foydalanuvchi IP'sini bilish uchun
app.set('trust proxy', 1);
// XAVFSIZLIK: "X-Powered-By: Express" sarlavhasi qaysi texnologiya
// ishlatilayotganini oshkor qiladi — hujumchiga kerakli ma'lumot.
app.disable('x-powered-by');
app.use(cors());
// Payme / Click serverimizni chaqiradi (2026-12-11): o'z o'quvchisi bor (Payme — text/json, Click — form) va
// so'rov chegarasiga tushmasligi kerak — to'lov tasdig'i 429 bilan qaytsa, pul yechilib tarif yoqilmay qolardi
app.use('/api/tolov', tolovTizimRouter);
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true, devAuth: DEV_AUTH }));

// ---- XAVFSIZLIK: rate limiting ----
// 1) Login/ro'yxatdan o'tish — qattiq (parol taxminlashga qarshi)
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: 'Juda ko‘p urinish. 15 daqiqa kuting.' });
app.use('/api/admin/login', authLimiter);
// Sessiyani uzaytirish (/auth/refresh) bu chegaraga kirmaydi: u amaldagi token bilan ishlaydi
// (parol taxminlashga yaramaydi) va ilova HAR ochilganda chaqiriladi — bitta maktab Wi-Fi'idan
// 20 ta o'quvchi ilovani ochsa, qolganlarga login/ro'yxatdan o'tish 15 daqiqa yopilib qolardi.
app.use('/api/auth', (req, res, next) => (req.path === '/refresh' ? next() : authLimiter(req, res, next)));
// 2) Savol/rasm — ommaviy ko'chirishga qarshi (bitta test ~20 savol/rasm).
// Rasmlar alohida, kengroq chegarada (2026-11-28): ular endi diskdan beriladi va brauzer 30 kun saqlaydi;
// "Yechilgan"/"Xatolarim" ro'yxatini aylantirgan yoki bitta Wi-Fi'dagi sinf 240 ga urilib, rasmlar 429 bilan yo'qolardi.
const savolLimit = rateLimit({ windowMs: 5 * 60 * 1000, max: 240, message: 'Savol/rasm so‘rovlari cheklandi. Biroz kuting.' });
const rasmLimit = rateLimit({ windowMs: 5 * 60 * 1000, max: 2000, message: 'Rasm so‘rovlari cheklandi. Biroz kuting.' });
const RASM_YOLI = /^\/\d+\/image$/;
app.use('/api/questions', (req, res, next) =>
  (req.method === 'GET' && RASM_YOLI.test(req.path) ? rasmLimit(req, res, next) : savolLimit(req, res, next)));
// 3) Umumiy chegara — har qanday IP uchun
const umumiyLimit = rateLimit({ windowMs: 5 * 60 * 1000, max: 1000 });
app.use('/api', (req, res, next) => {
  // Amaliy mashg'ulot videosi chegaradan tashqarida: bitta darsni ko'rish
  // o'nlab Range so'rovi qiladi va bitta sinf bitta IP dan kirsa, hammasi
  // 429 bilan to'xtab qolardi. Fayl statik kontent — cheklash foyda bermaydi.
  if (/^\/(lessons|smart|shablon-video)\/\d+\/video$/.test(req.path)) return next();
  // Oktagon jang holati va raqib qidirish soniyasiga bir marta so'raladi —
  // bitta sinf bitta IP dan o'ynasa ham umumiy chegaraga urilmasin (so'rov yengil)
  if (req.method === 'GET' && /^\/oktagon\/(qidir|taklif|jang\/\d+(\/qasos)?)$/.test(req.path)) return next();
  // Savol rasmlari o'z chegarasida (yuqorida) — umumiy chegarani yemasin
  if (req.method === 'GET' && /^\/questions\/\d+\/image$/.test(req.path)) return next();
  // Darslik rasmlari ham rasm chegarasida: bitta darsda o'nlab rasm bo'ladi
  if (req.method === 'GET' && /^\/darslik\/rasm\/\d+$/.test(req.path)) return rasmLimit(req, res, next);
  umumiyLimit(req, res, next);
});

app.use('/api/oktagon', oktagonRouter);
app.use('/api/sim', simRouter);
app.use('/api/admin/sim', requireAdmin, simAdminRouter);
app.use('/api/tarif', tarifRouter);
app.use('/api/tolov', tolovOchiqRouter);
app.use('/api/admin/tarif', requireAdmin, tarifAdminRouter);
app.use('/api/ball', ballRouter);
// Shablon videolari, Smart darslar, avatar, dars jadvali (2026-12-03)
app.use('/api/admin/darslar', requireAdmin, darslarAdminRouter);
app.use('/api', darslarRouter);
// Darslik — nazariy darslar: admin saytda yozadi, ilova ko'rsatadi (2026-12-04)
app.use('/api/admin/darslik', requireAdmin, darslikAdminRouter);
app.use('/api', darslikRouter);
// Avtomaktab: ustoz arizasi, guruhlar, o'quvchi sahifasi, imtihon natijalari (2026-12-04)
app.use('/api/admin/avtomaktab', requireAdmin, avtomaktabAdminRouter);
app.use('/api', avtomaktabRouter);
app.use('/api', userRouter);
app.use('/api/admin', adminRouter);

// ---- Production: qurilgan frontendlarni xizmat qilish (bitta server) ----
const webDist = path.resolve(__dirname, '../../web/dist');
const adminDist = path.resolve(__dirname, '../../admin/dist');

// Admin panel — /admin ostida
if (fs.existsSync(adminDist)) {
  app.use('/admin', express.static(adminDist));
  app.get('/admin/*', (_req, res) => res.sendFile(path.join(adminDist, 'index.html')));
}

// Mini App — ildizda
if (fs.existsSync(webDist)) {
  // Vite fayllari nomida hash bor (assets/index-AbC123.js) — o'zgarsa nomi o'zgaradi: 1 yil keshlanadi.
  // index.html har safar tekshiriladi (yangi versiya darhol ko'rinsin); qolgan rasmlar — 1 soat.
  app.use(express.static(webDist, {
    setHeaders: (res, fayl) => {
      if (fayl.includes(path.sep + 'assets' + path.sep)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      else if (fayl.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
      else res.setHeader('Cache-Control', 'public, max-age=3600');
    },
  }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    // SPA sahifalari (/tahlil, /amaliy…) — index.html keshlanmaydi: deploydan keyin yangi JS darhol olinadi
    res.sendFile(path.join(webDist, 'index.html'), { headers: { 'Cache-Control': 'no-cache' } });
  });
}

// Xatoliklarni ushlash
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[API xato]', err?.message || err);
  res.status(500).json({ error: err?.message || 'Server xatosi' });
});

const server = app.listen(PORT, HOST, () => {
  // Reyting va qiyin savollar keshi — server tinchlangach oldindan hisoblanadi
  setTimeout(keshlarniIsit, 5000);
  // Qoldirilgan kunlar uchun push-eslatma — har kuni 19:00 da (eslatmaPush.ts)
  eslatmaPushniBoshla();
  // Dars jadvali bo'yicha push — darsdan oldin (darsEslatma.ts)
  darsEslatmasiniBoshla();
  console.log(`✅ Autostart API ishga tushdi: http://${HOST}:${PORT}  (DEV_AUTH=${DEV_AUTH})`);
  if (fs.existsSync(webDist)) console.log('   Frontend (web + admin) shu serverdan xizmat qilinmoqda.');
});
// Node 18+ butun so'rovni 5 daqiqada qabul qilishni talab qiladi (requestTimeout) — 1-2 GB video yuklash undan uzoq
// davom etadi va yarmida 408 bilan uzilardi (2026-12-04). Sekin mijozni nginx o'zi 1 soatda uzadi (client_body_timeout).
server.requestTimeout = 2 * 60 * 60 * 1000;
