/**
 * Ilovaning to'liq bo'yalgan (filled) belgilari — 2026-11-30, @Hisobchi: "Kalendar uchun belgi",
 * "Nastroyki uchun belgi" (namuna: yumaloq burchakli, ichi to'la belgilar). Rang — currentColor,
 * o'lcham — CSS (width/height). lucide chiziqli belgilari o'rnida ishlatiladi.
 */

interface GlifProps { className?: string }

/** Kalendar: yumaloq tana, tepada ikki halqa, sarlavha chizig'i va sana nuqtalari (teshik) */
export function KalendarGlif({ className }: GlifProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d={
          // tana (4.5 radiusli to'rtburchak)
          'M7.5 4.5H16.5A4.5 4.5 0 0 1 21 9V16.5A4.5 4.5 0 0 1 16.5 21H7.5A4.5 4.5 0 0 1 3 16.5V9A4.5 4.5 0 0 1 7.5 4.5Z'
          // sarlavha chizig'i
          + 'M3 9.1H21V10.5H3Z'
          // sana nuqtalari: yuqori qatorda 3 ta, pastda 2 ta
          + 'M6.55 13.6a1.35 1.35 0 1 0 2.7 0a1.35 1.35 0 1 0 -2.7 0Z'
          + 'M10.65 13.6a1.35 1.35 0 1 0 2.7 0a1.35 1.35 0 1 0 -2.7 0Z'
          + 'M14.75 13.6a1.35 1.35 0 1 0 2.7 0a1.35 1.35 0 1 0 -2.7 0Z'
          + 'M6.55 17.3a1.35 1.35 0 1 0 2.7 0a1.35 1.35 0 1 0 -2.7 0Z'
          + 'M10.65 17.3a1.35 1.35 0 1 0 2.7 0a1.35 1.35 0 1 0 -2.7 0Z'
        }
      />
      <rect x="6.6" y="2" width="2.6" height="5" rx="1.3" fill="currentColor" />
      <rect x="14.8" y="2" width="2.6" height="5" rx="1.3" fill="currentColor" />
    </svg>
  );
}

/** Sozlamalar: yumaloq burchakli olti qirrali gayka, o'rtasida dumaloq teshik */
export function SozlamaGlif({ className }: GlifProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d={
          'M10.1 3.1Q12 2 13.9 3.1L18.76 5.9Q20.66 7 20.66 9.2V14.8Q20.66 17 18.76 18.1L13.9 20.9Q12 22 10.1 20.9'
          + 'L5.24 18.1Q3.34 17 3.34 14.8V9.2Q3.34 7 5.24 5.9Z'
          + 'M8.35 12a3.65 3.65 0 1 0 7.3 0a3.65 3.65 0 1 0 -7.3 0Z'
        }
      />
    </svg>
  );
}
