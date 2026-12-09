/**
 * Darslik paketini bazaga yuklash (2026-12-09, egasi: "o'rganish viewdagi darslik oynasida 172-son qaror bo'lishi kerak").
 * Paket: data/darslik/<nom>/paket.json — { manba, boblar: [{ nom, darslar: [{ nom, tavsif, bloklar }] }] }.
 * Rasm bloki { tur: 'rasm', fayl: 'rasm/123.jpg', izoh } — fayl paket papkasida; admin yuklagandek WebP (1280 px) bo'ladi.
 * Bloklar routes/darslik.ts dagi bloklarniTozala dan o'tadi; birortasi tashlansa yoki qisqarsa — hech narsa yozilmaydi.
 * Yangi boblar mavjud boblardan keyin qo'shiladi; darslar hammaga ochiq (daraja 0).
 *
 *   npx tsx scripts/darslik-yukla.ts data/darslik/172-qaror/paket.json              — shu nomdagi bob bo'lsa, yuklamaydi
 *   npx tsx scripts/darslik-yukla.ts data/darslik/172-qaror/paket.json --almashtir  — shu nomdagi boblarni (darslari va
 *                                                                                   rasmlari bilan) o'chirib, qaytadan yuklaydi
 *   --qoralama — darslar "draft" bo'ladi (faqat admin ko'radi), odatda "published"
 */
import fs from 'fs';
import path from 'path';
import { prisma } from '../src/prisma';
import { bloklarniTozala } from '../src/routes/darslik';

type PaketBlok = Record<string, any> & { tur: string };
type Paket = { manba?: string; boblar: { nom: string; darslar: { nom: string; tavsif?: string; bloklar: PaketBlok[] }[] }[] };

async function main() {
  const fayl = process.argv[2];
  if (!fayl || !fs.existsSync(fayl)) throw new Error('Paket fayli ko‘rsatilmagan yoki topilmadi');
  const almashtir = process.argv.includes('--almashtir');
  const status = process.argv.includes('--qoralama') ? 'draft' : 'published';
  const papka = path.dirname(path.resolve(fayl));
  const paket = JSON.parse(fs.readFileSync(fayl, 'utf8')) as Paket;
  const sharp = require('sharp');

  // Rasmlar oldindan (tranzaksiyadan tashqarida) WebP'ga — admin yuklashidagi bilan bir xil sozlama
  const rasmlar = new Map<string, { data: Uint8Array; eni: number; boyi: number }>();
  for (const b of paket.boblar) for (const d of b.darslar) for (const x of d.bloklar) {
    if (x.tur !== 'rasm' || rasmlar.has(x.fayl)) continue;
    const chiq = await sharp(fs.readFileSync(path.join(papka, x.fayl)), { animated: false })
      .rotate()
      .resize({ width: 1280, height: 4000, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    rasmlar.set(x.fayl, { data: new Uint8Array(chiq.data), eni: chiq.info.width, boyi: chiq.info.height });
  }

  const nomlar = paket.boblar.map((b) => b.nom);
  const bor = await prisma.darslikBob.findMany({ where: { nom: { in: nomlar } }, select: { id: true, nom: true } });
  if (bor.length && !almashtir) {
    console.log('Bazada shu nomdagi boblar bor — yuklanmadi (qaytadan yuklash: --almashtir):\n  ' + bor.map((b) => b.nom).join('\n  '));
    return;
  }

  const natija = await prisma.$transaction(async (tx) => {
    if (bor.length) await tx.darslikBob.deleteMany({ where: { id: { in: bor.map((b) => b.id) } } });
    const oxirgi = await tx.darslikBob.aggregate({ _max: { tartib: true } });
    let tartib = (oxirgi._max.tartib ?? -1) + 1;
    let darsSoni = 0, rasmSoni = 0, blokSoni = 0;
    for (const b of paket.boblar) {
      const bob = await tx.darslikBob.create({ data: { nom: b.nom, tartib: tartib++ } });
      for (const [i, d] of b.darslar.entries()) {
        const dars = await tx.darslikDars.create({
          data: { bobId: bob.id, nom: d.nom, tavsif: d.tavsif || '', status, tartib: i, daraja: 0, bloklar: [] },
        });
        const bloklar: PaketBlok[] = [];
        for (const x of d.bloklar) {
          if (x.tur !== 'rasm') { bloklar.push(x); continue; }
          const r = rasmlar.get(x.fayl)!;
          const yoz = await tx.darslikRasm.create({ data: { darsId: dars.id, data: r.data, mime: 'image/webp', eni: r.eni, boyi: r.boyi } });
          bloklar.push({ tur: 'rasm', rasm: yoz.id, izoh: x.izoh || '' });
          rasmSoni++;
        }
        const toza = bloklarniTozala(bloklar);
        // Tozalash hech narsani tashlamasligi va qisqartirmasligi kerak (matn chegarasi, bo'sh blok va h.k.)
        if (JSON.stringify(toza) !== JSON.stringify(bloklar.map((x) => tozaKorinish(x))))
          throw new Error(`"${d.nom}" darsining bloklari tekshiruvdan o'zgarib qaytdi — yuklanmadi`);
        await tx.darslikDars.update({ where: { id: dars.id }, data: { bloklar: toza as any } });
        darsSoni++;
        blokSoni += toza.length;
      }
    }
    return { bob: paket.boblar.length, dars: darsSoni, blok: blokSoni, rasm: rasmSoni };
  }, { timeout: 180_000, maxWait: 30_000 });

  console.log(`Yuklandi (${status}): ${natija.bob} bob, ${natija.dars} dars, ${natija.blok} blok, ${natija.rasm} rasm.` + (bor.length ? ` Oldingi ${bor.length} bob almashtirildi.` : ''));
  if (paket.manba) console.log('Manba: ' + paket.manba);
}

/** bloklarniTozala qaytaradigan ko'rinish (maydonlar tartibi va keraksiz maydonlarsiz) — solishtirish uchun */
function tozaKorinish(x: PaketBlok) {
  switch (x.tur) {
    case 'sarlavha': case 'matn': return { tur: x.tur, matn: x.matn };
    case 'eslatma': return { tur: x.tur, turi: x.turi, matn: x.matn };
    case 'rasm': return { tur: x.tur, rasm: x.rasm, izoh: x.izoh };
    case 'royxat': return { tur: x.tur, raqamli: !!x.raqamli, bandlar: x.bandlar };
    case 'belgilar': return { tur: x.tur, raqamlar: x.raqamlar };
    default: return x;
  }
}

main()
  .catch((e) => { console.error(e?.message || e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
