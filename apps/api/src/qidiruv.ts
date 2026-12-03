import { prisma } from './prisma';

/**
 * SAVOLLAR ICHIDAN QIDIRUV (2026-12-03, @Hisobchi: "Testlarda, biletlarda poisk qo'yishimiz kerak — testda biron
 * so'zni yozsa o'sha testni topishi kerak. Qidiruv bo'lishi kerak bir so'z bilan").
 * Savol matni va javob variantlari bo'yicha; katta-kichik harf va apostrof turlari (o‘ / o' / oʻ) farq qilmaydi.
 * Kirillcha yozilsa lotinchaga o'giriladi (kirillcha matni bo'sh savollar ham topilsin). Avval savol matnida
 * topilganlar, keyin faqat variantida topilganlar; ichida shablon va tartib bo'yicha. ~1300 savol — LIKE yetarli.
 */
const APOSTROFLAR = '‘’ʻʼ`´';
const BIR_XIL = "''''''"; // har biri oddiy apostrofga

const KIRILL: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: "'",
  ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: "o'", қ: 'q', ғ: "g'", ҳ: 'h',
};
const kirillLotin = (s: string) => Array.from(s).map((ch) => KIRILL[ch] ?? ch).join('');

/** Qidiruv so'zini bir xil ko'rinishga keltirish: kichik harf, apostroflar bitta, ortiqcha bo'shliqsiz */
export function qidiruvSozi(q: string) {
  return kirillLotin(String(q || '').toLowerCase())
    .replace(/[‘’ʻʼ`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/** Topilgan savollar id'lari (tartib bilan). 2 harfdan qisqa so'z — bo'sh */
export async function savolQidir(q: string, limit = 60): Promise<number[]> {
  const soz = qidiruvSozi(q);
  if (soz.length < 2) return [];
  const naqsh = '%' + soz.replace(/[\\%_]/g, (m) => '\\' + m) + '%';
  const rows = await prisma.$queryRaw<{ id: number }[]>`
    SELECT q.id,
      (translate(lower(q."textLat"), ${APOSTROFLAR}, ${BIR_XIL}) LIKE ${naqsh}) AS matnda
    FROM "Question" q
    WHERE q.status = 'published' AND (
      translate(lower(q."textLat"), ${APOSTROFLAR}, ${BIR_XIL}) LIKE ${naqsh}
      OR EXISTS (
        SELECT 1 FROM "Option" o
        WHERE o."questionId" = q.id AND translate(lower(o."textLat"), ${APOSTROFLAR}, ${BIR_XIL}) LIKE ${naqsh}
      )
    )
    ORDER BY matnda DESC, q.shablon ASC NULLS LAST, q."order" ASC, q.id ASC
    LIMIT ${limit}`;
  return rows.map((r) => r.id);
}
