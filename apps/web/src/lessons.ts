/**
 * Amaliy mashg'ulot toifalari. Ro'yxat serverdagi apps/api/src/uploads.ts
 * dagi TOIFALAR bilan bir xil bo'lishi kerak — server notanish toifani
 * "Boshqa" ga aylantirib yuboradi.
 */
export const TOIFALAR = ['A', 'B', 'C', 'D', 'E', 'BC', 'CE', 'Boshqa', 'Nazariy'] as const;
/** O'rganish → "Video darsliklar" (nazariy video darslar, 2026-12-10) — avtodrom ro'yxatida ko'rinmaydi */
export const NAZARIY = 'Nazariy';

export const TOIFA_IZOH: Record<string, string> = {
  A: 'Mototsikl',
  B: 'Yengil avtomobil',
  C: 'Yuk avtomobili',
  D: 'Avtobus',
  E: 'Tirkama',
  BC: 'Yengil + yuk',
  CE: 'Yuk + tirkama',
  Boshqa: 'Boshqa toifalar',
  Nazariy: 'Nazariy video darsliklar (O‘rganish → Video darsliklar)',
};

/** 734003200 -> "700 MB" */
export function hajm(bytes: number): string {
  if (!bytes || bytes < 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  if (mb < 1024) return Math.round(mb) + ' MB';
  return (mb / 1024).toFixed(1) + ' GB';
}

export const sana = (s: string) => {
  try { return new Date(s).toLocaleDateString('uz-UZ'); } catch { return ''; }
};
