import { useEffect, useState, type ReactNode } from 'react';
import { Menu } from 'lucide-react';
import AppSidebar from '../../components/AppSidebar';
import OrqagaTugma from '../../components/OrqagaTugma';
import { mobilIlova } from '../../native';
import '../../dashboard.css';

/**
 * Bellashuv saytda (2026-12-12): boshqa bo'limlar kabi yon menyu va tepa qator ichida.
 * Ilovada ishlatilmaydi — u yerda ekranlar avvalgidek to'liq ekran (.ie).
 */
export default function SaytQobiq({ orqaga, yozuv, ong, children }: {
  orqaga: () => void;
  /** Orqaga tugmasidagi yozuv (standart: "Bosh sahifa") */
  yozuv?: string;
  /** Tepa qatorning o'ng tomoni */
  ong?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="db">
      <AppSidebar active="/oktagon" open={open} onClose={() => setOpen(false)} />
      <div className="db-main">
        <header className="db-top">
          <button className="db-burger" onClick={() => setOpen(true)} aria-label="Menyu"><Menu size={22} /></button>
          <OrqagaTugma className="adm-back" onClick={orqaga} yozuv={yozuv} />
          {ong && <div className="db-top-right">{ong}</div>}
        </header>
        <div className="db-content">
          <div className="ok-ekran ok-sayt">{children}</div>
        </div>
      </div>
    </div>
  );
}

/**
 * Saytda klaviaturaning Esc tugmasi telefonning "orqaga" tugmasi o'rnini bosadi: ochiq oyna yopiladi, jang
 * paytida esa "Jangdan chiqasizmi?" so'raladi — oynalar 'ilova:orqaga' hodisasini o'zi tinglaydi.
 */
export function useEscOrqaga() {
  useEffect(() => {
    if (mobilIlova()) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') window.dispatchEvent(new Event('ilova:orqaga', { cancelable: true }));
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
}

/**
 * Sayt: brauzerning "orqaga" tugmasi yoki yangilash bilan tugamagan jangdan chiqib qolgan odam Bellashuv
 * sahifasidan unga qaytishi uchun — jang id'si shu oynada (tab) eslab qolinadi. Ilovada "orqaga" o'zi so'raydi.
 */
const JANG_KALITI = 'ok_jang';
export const jangniEsla = (id: number | null) => {
  if (mobilIlova()) return;
  try {
    if (id) sessionStorage.setItem(JANG_KALITI, String(id));
    else sessionStorage.removeItem(JANG_KALITI);
  } catch { /* xotira yopiq */ }
};
export const eslanganJang = (): number | null => {
  if (mobilIlova()) return null;
  try { return Number(sessionStorage.getItem(JANG_KALITI)) || null; } catch { return null; }
};
