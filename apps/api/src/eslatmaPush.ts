import fs from 'fs';
import path from 'path';
import { prisma } from './prisma';
import { pushSozlangan, pushYubor } from './push';
import { ilovaMatnlari } from './tarif';
import { UPLOAD_DIR } from './uploads';
import { BALL, kun } from './ball';

/**
 * QOLDIRILGAN KUNLAR UCHUN PUSH-ESLATMA (2026-12-01, @Hisobchi: "Qoldirilgan kunlarga bildirishnomalar berib
 * borish" — Duolingo'dagi "Progress pod ugrozoy" kabi). Har kuni soat 19:00 da (Toshkent) bir marta:
 *  - kecha shug'ullangan, bugun hali test yechmagan — "N kunlik seriyangiz xavf ostida";
 *  - 1, 2, 4, 6, 13, 29 kun o'tkazib yuborgan — admin tahrirlaydigan "o'tkazib yubordingiz" matni
 *    (Ilova matnlari → otkazish, {kun} — "bir", "ikki"…), imtihon sanasi yaqin bo'lsa — sarlavhada qolgan kun.
 * Har kuni emas, faqat shu kunlarda — xabar bezor qilmasin; 30 kundan keyin yozilmaydi. Bir odamga kuniga bitta.
 * Faqat push tokeni bor (ilovani o'rnatib kirgan) haqiqiy foydalanuvchilarga. ESLATMA_PUSH=0 — o'chiq.
 * Shu kuni yuborilgani diskda belgilanadi (server qayta ishga tushsa takrorlanmaydi).
 */
const SOAT = 19; // Toshkent vaqti
const OTKAZILGAN_KUNLAR = new Set([1, 2, 4, 6, 13, 29]); // shuncha kun o'tkazib yuborilganda (oxirgi faollikdan keyin)
const KUN_SOZ = ['', 'bir', 'ikki', 'uch', 'to‘rt', 'besh', 'olti', 'yetti', 'sakkiz', 'to‘qqiz', 'o‘n'];
const HOLAT_FAYLI = path.join(UPLOAD_DIR, 'push-eslatma.json');

const kunlarFarqi = (a: string, b: string) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400_000);
const kunOldin = (k: string, n: number) => new Date(Date.parse(k + 'T00:00:00Z') - n * 86400_000).toISOString().slice(0, 10);

function oxirgiYuborilgan(): string | null {
  try { return JSON.parse(fs.readFileSync(HOLAT_FAYLI, 'utf8'))?.kun || null; } catch { return null; }
}
function belgila(kunKaliti: string, natija: unknown) {
  try {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    fs.writeFileSync(HOLAT_FAYLI, JSON.stringify({ kun: kunKaliti, vaqt: new Date().toISOString(), natija }));
  } catch (e: any) {
    console.error('[eslatma-push] holat yozilmadi:', e?.message || e);
  }
}

interface Eslatma { userId: number; sarlavha: string; matn: string }

/** Bugun kimga nima yuboriladi (yubormaydi — sinov uchun ham) */
export async function bugungiEslatmalar(bugun = kun()): Promise<Eslatma[]> {
  const egalar = await prisma.pushToken.findMany({ distinct: ['userId'], select: { userId: true } });
  const idlar = egalar.map((x) => x.userId);
  if (!idlar.length) return [];
  // Oxirgi 60 kundagi faol kunlar (kunning birinchi javobi — "faollik:YYYY-MM-DD" coini)
  const [faol, userlar, matnlar] = await Promise.all([
    prisma.ballTarix.findMany({
      where: { userId: { in: idlar }, sabab: 'faollik', vaqt: { gte: new Date(Date.now() - 60 * 86400_000) } },
      select: { userId: true, kalit: true },
    }),
    prisma.user.findMany({ where: { id: { in: idlar } }, select: { id: true, tgId: true, examDate: true } }),
    ilovaMatnlari(),
  ]);
  const kunlar = new Map<number, Set<string>>();
  for (const f of faol) {
    const s = kunlar.get(f.userId) || new Set<string>();
    s.add(f.kalit.slice('faollik:'.length));
    kunlar.set(f.userId, s);
  }

  const natija: Eslatma[] = [];
  for (const u of userlar) {
    if (u.tgId?.startsWith('guest-')) continue;
    const s = kunlar.get(u.id);
    if (!s?.size || s.has(bugun)) continue; // hali boshlamagan yoki bugun shug'ullangan
    const oxirgi = [...s].sort().pop()!;
    const otkazilgan = kunlarFarqi(bugun, oxirgi) - 1; // oxirgi faol kun bilan bugun orasidagi bo'sh kunlar
    // Imtihon sanasi yaqin (60 kun ichida) — sarlavhada
    const imtihon = u.examDate ? kunlarFarqi(kun(u.examDate), bugun) : -1;
    const imtihonQoldi = imtihon >= 1 && imtihon <= 60 ? `Imtihoningizga ${imtihon} kun qoldi` : '';
    if (otkazilgan === 0) {
      // Kecha shug'ullangan: seriya bugun uziladi
      let seriya = 0;
      for (let k = oxirgi; s.has(k); k = kunOldin(k, 1)) seriya++;
      natija.push({
        userId: u.id,
        sarlavha: seriya >= 2 ? `🔥 ${seriya} kunlik seriyangiz xavf ostida!` : imtihonQoldi || 'Bugungi mashg‘ulot qoldi',
        matn: `Bugun hali test yechmadingiz. Bitta test yeching — seriya saqlanadi va +${BALL.faollik} coin olasiz.`,
      });
    } else if (OTKAZILGAN_KUNLAR.has(otkazilgan)) {
      const soz = otkazilgan <= 10 ? KUN_SOZ[otkazilgan] : String(otkazilgan);
      natija.push({
        userId: u.id,
        sarlavha: imtihonQoldi || (otkazilgan >= 6 ? 'Sizni sog‘indik!' : 'Mashg‘ulotni davom ettiring'),
        matn: matnlar.otkazish.replace(/\{kun\}/g, soz),
      });
    }
  }
  return natija;
}

/** Bugungi eslatmalarni yuboradi: bir xil matnlilar bitta so'rovda (pushYubor foydalanuvchilar ro'yxati bilan) */
async function yubor(bugun: string) {
  const eslatmalar = await bugungiEslatmalar(bugun);
  const guruh = new Map<string, { sarlavha: string; matn: string; idlar: number[] }>();
  for (const e of eslatmalar) {
    const k = e.sarlavha + '\n' + e.matn;
    const g = guruh.get(k) || { sarlavha: e.sarlavha, matn: e.matn, idlar: [] };
    g.idlar.push(e.userId);
    guruh.set(k, g);
  }
  let yuborildi = 0, xato = 0;
  for (const g of guruh.values()) {
    const r = await pushYubor({ sarlavha: g.sarlavha, matn: g.matn, link: '/' }, g.idlar);
    yuborildi += r.yuborildi;
    xato += r.xato;
  }
  return { odam: eslatmalar.length, yuborildi, xato };
}

let ishlayapti = false;
async function tekshir() {
  if (ishlayapti || !pushSozlangan()) return;
  const toshkent = new Date(Date.now() + 5 * 3600_000);
  const bugun = toshkent.toISOString().slice(0, 10);
  if (toshkent.getUTCHours() < SOAT || oxirgiYuborilgan() === bugun) return;
  ishlayapti = true;
  // Avval belgilanadi: yuborish yarmida server qayta ishga tushsa ham kuniga bir martadan oshmasin
  belgila(bugun, 'boshlandi');
  try {
    const natija = await yubor(bugun);
    belgila(bugun, natija);
    console.log(`[eslatma-push] ${bugun}: ${natija.odam} kishi, ${natija.yuborildi} qurilmaga yuborildi, ${natija.xato} xato`);
  } catch (e: any) {
    console.error('[eslatma-push] xato:', e?.message || e);
  } finally {
    ishlayapti = false;
  }
}

/** Server ishga tushganda: har 10 daqiqada soat tekshiriladi */
export function eslatmaPushniBoshla() {
  if (process.env.ESLATMA_PUSH === '0') return;
  setInterval(() => { void tekshir(); }, 10 * 60_000).unref();
  setTimeout(() => { void tekshir(); }, 60_000).unref();
}
