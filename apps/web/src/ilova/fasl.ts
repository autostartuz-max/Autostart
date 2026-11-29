/**
 * Joriy fasl (Toshkent sanasi bo'yicha): dekabr–fevral qish, mart–may bahor, iyun–avgust yoz, sentabr–noyabr kuz.
 * Bosh sahifa bezagi (FaslBezak.tsx) va ilova belgisi (faslIkona.ts) shundan oladi.
 * Sinov uchun: localStorage yhq_fasl = qish | bahor | yoz | kuz.
 */
export type Fasl = 'qish' | 'bahor' | 'yoz' | 'kuz';

export function joriyFasl(d = new Date()): Fasl {
  try {
    const o = localStorage.getItem('yhq_fasl');
    if (o === 'qish' || o === 'bahor' || o === 'yoz' || o === 'kuz') return o;
  } catch { /* yo'q */ }
  const oy = new Date(d.getTime() + 5 * 3600_000).getUTCMonth() + 1; // Toshkent vaqti
  return oy === 12 || oy <= 2 ? 'qish' : oy <= 5 ? 'bahor' : oy <= 8 ? 'yoz' : 'kuz';
}
