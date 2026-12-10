import { useEffect, useRef, useState } from 'react';
import { Check, Users } from 'lucide-react';
import { api, type TolovBuyurtma } from '../api';
import { TarifLogo } from './Logolar';
import { narxMatn, sanaMatn } from './holat';
import './tarif.css';
import './tolov.css';

/** Ilovada brauzerda to'lanayotgan buyurtma: { id, vaqt } — ilovaga qaytganda tekshiriladi */
const KALIT = 'yhq_tolov_kut';
/** Shundan eski kutish unutiladi (buyurtma 24 soat amal qiladi, lekin foydalanuvchi odatda darhol qaytadi) */
const ESKIRISH = 6 * 3600_000;
/** Qaytgandan keyin tasdiq kechiksa — shu oraliqlarda qayta tekshiriladi (ms) */
const QAYTA = [3000, 8000, 15000, 30000, 60000];

export function tolovniKut(id: number) {
  try { localStorage.setItem(KALIT, JSON.stringify({ id, vaqt: Date.now() })); } catch { /* xotira yo'q */ }
}
function kutilayotgan(): { id: number; vaqt: number } | null {
  try {
    const k = JSON.parse(localStorage.getItem(KALIT) || 'null');
    return k && Number.isInteger(k.id) && typeof k.vaqt === 'number' ? k : null;
  } catch { return null; }
}
const unut = () => { try { localStorage.removeItem(KALIT); } catch { /* ignore */ } };

/**
 * Ilova (2026-12-11): Payme/Click sahifasi tizim brauzerida ochiladi, to'lovdan keyin foydalanuvchi ilovaga
 * qaytadi. Shu komponent ilova ochilganda va har qaytishda (native.ts → 'ilova:qaytdi', visibilitychange)
 * kutilayotgan buyurtmani tekshiradi: to'langan bo'lsa — tarif yangilanadi va "To'lov qabul qilindi" oynasi chiqadi.
 */
export default function TolovKuzatuvchi() {
  const [natija, setNatija] = useState<(TolovBuyurtma & { tugaydi?: string | null }) | null>(null);
  const band = useRef(false);
  const taymerlar = useRef<number[]>([]);

  useEffect(() => {
    let tirik = true;
    const tozala = () => { taymerlar.current.forEach(clearTimeout); taymerlar.current = []; };
    const tekshir = async (): Promise<boolean> => {
      const k = kutilayotgan();
      if (!k) return true;
      if (Date.now() - k.vaqt > ESKIRISH) { unut(); return true; }
      if (band.current) return false;
      band.current = true;
      try {
        const r = await api.tolovMeniki(k.id);
        if (!tirik) return true;
        if (r.holat === 'tolandi') {
          unut();
          // Tarif holati (useTarif) va media kaliti yangilanadi; Tariflar sahifasi ham o'zini yangilaydi
          const t = await api.tarif().catch(() => null);
          window.dispatchEvent(new Event('tolov:tolandi'));
          setNatija({ ...r, tugaydi: t?.joriy?.kod === r.tarif ? t.joriy.tugaydi : null });
          return true;
        }
        if (r.holat !== 'kutilmoqda') { unut(); return true; }
        return false;
      } catch (e: any) {
        if (e?.status === 404) { unut(); return true; }
        return false;
      } finally {
        band.current = false;
      }
    };
    // Qaytgach: darhol, so'ng bir necha marta (to'lov tizimi tasdig'i bir necha soniya kechikishi mumkin)
    const qaytdi = () => {
      if (!kutilayotgan()) return;
      tozala();
      tekshir().then((tugadi) => {
        if (tugadi || !tirik) return;
        taymerlar.current = QAYTA.map((ms) => window.setTimeout(() => { if (kutilayotgan()) tekshir().then((t) => t && tozala()); }, ms));
      });
    };
    const korindi = () => { if (document.visibilityState === 'visible') qaytdi(); };
    qaytdi();
    window.addEventListener('ilova:qaytdi', qaytdi);
    document.addEventListener('visibilitychange', korindi);
    return () => {
      tirik = false;
      tozala();
      window.removeEventListener('ilova:qaytdi', qaytdi);
      document.removeEventListener('visibilitychange', korindi);
    };
  }, []);

  useEffect(() => {
    if (!natija) return;
    const orqaga = (e: Event) => { e.preventDefault(); setNatija(null); };
    window.addEventListener('ilova:orqaga', orqaga);
    return () => window.removeEventListener('ilova:orqaga', orqaga);
  }, [natija]);

  if (!natija) return null;
  const yop = () => setNatija(null);
  return (
    <div className="tf-oyna-fon" onClick={yop}>
      <div className="tf-oyna" role="dialog" aria-modal="true" aria-label="To‘lov qabul qilindi" onClick={(e) => e.stopPropagation()}>
        <div className="tf-oyna-belgi"><Check aria-hidden="true" /></div>
        <h2>To‘lov qabul qilindi!</h2>
        <div className="tf-oyna-tarif">
          <TarifLogo kod={natija.tarif} size={28} />
          <span>{natija.nom} — {narxMatn(natija.summa)}</span>
        </div>
        <p>
          Tarifingiz yoqildi{natija.tugaydi ? <> — <b>{sanaMatn(natija.tugaydi)}</b> gacha</> : ''}. Barcha imkoniyatlardan foydalanishingiz mumkin.
        </p>
        {natija.dostlar && (
          <p className="tf-dost-izoh">
            <Users aria-hidden="true" />
            <span>Do‘stlaringizga ham Premium yoqildi. Hali ro‘yxatdan o‘tmagan bo‘lsa — o‘z raqami bilan kirganda yoqiladi.</span>
          </p>
        )}
        <button type="button" className="tf-tugma" onClick={yop}>Ajoyib!</button>
      </div>
    </div>
  );
}
