import { useEffect, useState } from 'react';
import { oxirgiJavob } from '../api';

/**
 * Shu telefonda, har foydalanuvchiga alohida saqlanadigan raqamlar to'plami (localStorage, kalit
 * `yhq_<nom>_<userId>`) — ro'yxatlardagi ✓ belgilari uchun: Darslik (o'qilgan darslar), Testlarga video izohlar
 * (oxirigacha ko'rilgan shablon videolari). Belgilansa shu ilovadagi ochiq ro'yxatlar darhol yangilanadi.
 */
export function belgilanganlar(nom: string) {
  const hodisa = 'belgilandi:' + nom;
  const kalit = () => `yhq_${nom}_${oxirgiJavob<any>('me')?.user?.id ?? 0}`;

  const oqi = (): Set<number> => {
    try {
      const r = JSON.parse(localStorage.getItem(kalit()) || '[]');
      return new Set(Array.isArray(r) ? r.filter((x) => Number.isInteger(x)) : []);
    } catch {
      return new Set();
    }
  };

  const belgila = (id: number) => {
    const s = oqi();
    if (s.has(id)) return;
    s.add(id);
    try { localStorage.setItem(kalit(), JSON.stringify([...s])); } catch { /* joy yo'q */ }
    try { window.dispatchEvent(new Event(hodisa)); } catch { /* ignore */ }
  };

  const useBelgilar = () => {
    const [s, setS] = useState(oqi);
    useEffect(() => {
      const f = () => setS(oqi());
      window.addEventListener(hodisa, f);
      return () => window.removeEventListener(hodisa, f);
    }, []);
    return s;
  };

  return { oqi, belgila, useBelgilar };
}
