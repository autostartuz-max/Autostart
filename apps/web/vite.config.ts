import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';

/**
 * Push-xabarnoma (2026-11-30): faqat mobil build'da va Firebase sozlamasi (android/app/google-services.json)
 * bor bo'lsa yoqiladi — usiz PushNotifications.register() Android'da ilovani yiqitadi.
 */
const pushYoqiq = (mode: string) => mode === 'mobile' && fs.existsSync('android/app/google-services.json');

/**
 * Mobil build'da (`--mode mobile`) Telegram skripti kerak emas: ilova ichida
 * Telegram yo'q, ustiga Apple tashqi serverdan kod yuklanishini yoqtirmaydi.
 */
const telegramniOlib = (mode: string) => ({
  name: 'telegram-skriptini-olib-tashlash',
  transformIndexHtml(html: string) {
    if (mode !== 'mobile') return html;
    return html.replace(/\s*<script src="https:\/\/telegram\.org[^>]*><\/script>/, '');
  },
});

/**
 * Avtodrom simulyatori (2026-12-08, O'rganish → Simulyator) — alohida Unity loyihasi (Projects/avtodrom-unity, Tools/web.sh).
 * Tayyor fayllari katta (~100 MB) va FAQAT ilovaga kerak, shuning uchun repoda ham, sayt build'ida ham yo'q: mobil build ularni
 * dist/sim3d ga nusxalaydi. Papka topilmasa (masalan Codemagic'da) ilova simulyatorsiz yig'iladi — karta ko'rinmaydi.
 */
const SIM3D = path.resolve(process.env.AVTODROM_WEB || '../../../avtodrom-unity/Builds/Web');
const sim3dBor = (mode: string) => mode !== 'production' && fs.existsSync(path.join(SIM3D, 'index.html'));

const simulyator = (mode: string) => ({
  name: 'avtodrom-simulyatori',
  closeBundle() {
    if (mode !== 'mobile' || !sim3dBor(mode)) return;
    fs.cpSync(SIM3D, 'dist/sim3d', { recursive: true });
    // Eski (three.js) simulyator o'rnini bosadi — uning og'ir rasm va modellari APK'ga kerak emas
    for (const p of ['sim-osmon', 'sim-modellar', 'sim-teksturalar']) fs.rmSync(`dist/${p}`, { recursive: true, force: true });
  },
  // Faqat ishlab chiqishda (npm run dev): brauzerda sinash uchun
  configureServer(server: any) {
    const tur: Record<string, string> = { html: 'text/html; charset=utf-8', js: 'text/javascript', wasm: 'application/wasm', png: 'image/png', json: 'application/json' };
    server.middlewares.use('/sim3d', (req: any, res: any, next: any) => {
      const f = path.join(SIM3D, decodeURIComponent((req.url || '/').split('?')[0]).replace(/\/$/, '/index.html'));
      if (!f.startsWith(SIM3D + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return next();
      res.setHeader('Content-Type', tur[f.split('.').pop() || ''] || 'application/octet-stream');
      res.setHeader('Content-Length', fs.statSync(f).size);
      fs.createReadStream(f).pipe(res);
    });
  },
});

export default defineConfig(({ mode }) => ({
  plugins: [react(), telegramniOlib(mode), simulyator(mode)],
  define: { __PUSH__: JSON.stringify(pushYoqiq(mode)), __SIM3D__: JSON.stringify(sim3dBor(mode)) },
  server: {
    port: 5173,
    host: true, // LAN + tunnel orqali kirishga ruxsat
    allowedHosts: true, // istalgan host (cloudflare tunnel) qabul qilinadi
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
}));
