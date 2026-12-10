import fs from 'fs';
import path from 'path';
import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { pushSozlangan, pushYubor } from './push';
import { UPLOAD_DIR } from './uploads';
import { jadvalniTozala } from './routes/darslar';

/**
 * DARS JADVALI ESLATMASI (2026-12-03, @Hisobchi: "Nazariy darslar kuni, amaliy darslar kuni — keyin dastur eslatma
 * berib turadi: avtomaktabga boring, bugun amaliy mashg'ulot 9:00 da").
 * O'quvchi Profil → "Dars jadvalim" da kunlar va soatni kiritadi (User.darsJadvali). Har 5 daqiqada tekshiriladi:
 * darsdan `oldin` daqiqa oldin (standart 1 soat) push keladi. Bir dars uchun kuniga bitta — yuborilganlar diskda
 * belgilanadi (server qayta ishga tushsa takrorlanmaydi). Toshkent vaqti (UTC+5). ESLATMA_PUSH=0 — o'chiq.
 */
const HOLAT = path.join(UPLOAD_DIR, 'dars-eslatma.json');
const OYNA_DAQ = 10; // eslatma vaqtidan keyin shuncha daqiqa ichida yuboriladi (tekshiruv 5 daqiqada bir)
const TUR_NOMI = { nazariy: 'nazariy dars', amaliy: 'amaliy mashg‘ulot' } as const;

function oqi(): { kun: string; kalitlar: string[] } {
  try {
    const j = JSON.parse(fs.readFileSync(HOLAT, 'utf8'));
    if (j && typeof j.kun === 'string' && Array.isArray(j.kalitlar)) return j;
  } catch { /* yo'q */ }
  return { kun: '', kalitlar: [] };
}
function yoz(h: { kun: string; kalitlar: string[] }) {
  try { fs.mkdirSync(UPLOAD_DIR, { recursive: true }); fs.writeFileSync(HOLAT, JSON.stringify(h)); } catch { /* disk */ }
}

/** Hozir yuborilishi kerak bo'lgan eslatmalar (Toshkent vaqti) */
export async function hozirgiDarsEslatmalari(hozir = new Date()) {
  const t = new Date(hozir.getTime() + 5 * 3600_000);
  const kun = t.toISOString().slice(0, 10);
  const haftaKuni = ((t.getUTCDay() + 6) % 7) + 1; // 1 — dushanba … 7 — yakshanba
  const daqiqa = t.getUTCHours() * 60 + t.getUTCMinutes();
  const egalar = await prisma.pushToken.findMany({ distinct: ['userId'], select: { userId: true } });
  if (!egalar.length) return { kun, list: [] as { userId: number; kalit: string; sarlavha: string; matn: string }[] };
  const users = await prisma.user.findMany({
    where: { id: { in: egalar.map((x) => x.userId) }, darsJadvali: { not: Prisma.DbNull } },
    select: { id: true, darsJadvali: true },
  });
  const list: { userId: number; kalit: string; sarlavha: string; matn: string }[] = [];
  for (const u of users) {
    const j = jadvalniTozala(u.darsJadvali);
    if (!j) continue;
    for (const d of j.darslar) {
      if (!d.kunlar.includes(haftaKuni)) continue;
      const [s, m] = d.soat.split(':').map(Number);
      // Ilovada soat 1…24 tanlanadi, 24 "00:00" bo'lib saqlanadi — bu tanlangan kunning OXIRI (yarim tun), boshi emas
      // (2026-12-10: aks holda eslatma vaqti manfiy chiqib, push umuman kelmasdi). oldin — kamida 15 daqiqa.
      const yarimTun = s === 0 && m === 0;
      const eslatish = (yarimTun ? 24 * 60 : s * 60 + m) - j.oldin;
      if (daqiqa < eslatish || daqiqa >= eslatish + OYNA_DAQ) continue;
      list.push({
        userId: u.id,
        kalit: `${u.id}:${d.tur}:${d.soat}`,
        sarlavha: d.tur === 'amaliy' ? '🚗 Bugun amaliy mashg‘ulot' : '📘 Bugun nazariy dars',
        matn: `Bugun soat ${yarimTun ? '24:00' : d.soat} da ${TUR_NOMI[d.tur]}. Avtomaktabga o‘z vaqtida boring!`,
      });
    }
  }
  return { kun, list };
}

let band = false;
async function tekshir() {
  if (band || !pushSozlangan()) return;
  band = true;
  try {
    const { kun, list } = await hozirgiDarsEslatmalari();
    if (!list.length) return;
    let h = oqi();
    if (h.kun !== kun) h = { kun, kalitlar: [] };
    for (const e of list) {
      if (h.kalitlar.includes(e.kalit)) continue;
      h.kalitlar.push(e.kalit);
      yoz(h); // avval belgilanadi — yuborish paytida server qayta ishga tushsa ikki marta ketmasin
      await pushYubor({ sarlavha: e.sarlavha, matn: e.matn, link: '/' }, [e.userId]).catch((x) => console.error('[dars-eslatma]', x?.message || x));
    }
  } catch (e: any) {
    console.error('[dars-eslatma] xato:', e?.message || e);
  } finally {
    band = false;
  }
}

export function darsEslatmasiniBoshla() {
  if (process.env.ESLATMA_PUSH === '0') return;
  setInterval(() => { void tekshir(); }, 5 * 60_000).unref();
  setTimeout(() => { void tekshir(); }, 90_000).unref();
}
