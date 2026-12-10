/**
 * Matndagi haydovchilik toifasi kodlari (B, BC, CE, C1E…) kirillchada ham lotincha qoladi: "8-guruh (BC toifa)" →
 * "8-гурух (BC тоифа)", avval "БК" bo'lardi (2026-12-10, @Hisobchi: "kategoriyalar tarjima qilinmasin").
 * Faqat alohida turgan katta harfli kodlar — "Autostart" kabi so'zlarning bosh harfi tegmaydi.
 */
export default function ToifaKodlari({ matn }: { matn: string }) {
  const qismlar = matn.split(/\b(BC|[ABCD]1?E?|Tm|Tb)\b/);
  return <>{qismlar.map((q, i) => (i % 2 ? <span key={i} data-notr>{q}</span> : q))}</>;
}
