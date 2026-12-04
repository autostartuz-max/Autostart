import { useEffect, useState } from 'react';
import { oxirgiJavob } from '../api';

/**
 * O'qilgan darslar (Darslik ro'yxatidagi ✓ va "N/M dars o'qildi") — shu telefonda, har foydalanuvchiga alohida.
 * Dars oxirigacha o'qilganda (sahifa oxiri ko'ringanda) belgilanadi.
 */
const HODISA = 'darslik:oqildi';
const kalit = () => 'yhq_darslik_oqildi_' + (oxirgiJavob<any>('me')?.user?.id ?? 0);

export function oqilganlar(): Set<number> {
  try {
    const r = JSON.parse(localStorage.getItem(kalit()) || '[]');
    return new Set(Array.isArray(r) ? r.filter((x) => Number.isInteger(x)) : []);
  } catch {
    return new Set();
  }
}

export function oqildiDeb(id: number) {
  const s = oqilganlar();
  if (s.has(id)) return;
  s.add(id);
  try { localStorage.setItem(kalit(), JSON.stringify([...s])); } catch { /* joy yo'q */ }
  try { window.dispatchEvent(new Event(HODISA)); } catch { /* ignore */ }
}

export function useOqilgan() {
  const [s, setS] = useState(oqilganlar);
  useEffect(() => {
    const f = () => setS(oqilganlar());
    window.addEventListener(HODISA, f);
    return () => window.removeEventListener(HODISA, f);
  }, []);
  return s;
}
