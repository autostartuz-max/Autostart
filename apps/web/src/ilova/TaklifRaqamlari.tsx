import { useEffect, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { api, type TaklifRaqam } from '../api';
import './profil-qoshimcha.css';

/**
 * Do'stni telefon raqami bilan taklif qilish (Profil → "Do'stlarni taklif qiling", 2026-11-30).
 * @Hisobchi: "telefon nomerga bog'lab qo'yish kerak — o'sha raqam Autostartda qatnashsa, taklif qilganga 100 coin".
 * Do'st shu raqam bilan ro'yxatdan o'tsa (promokodsiz ham) — taklif qiluvchiga coin (2026-12-01 dan +20),
 * maktabga yozilsa (admin tasdiqlaydi) — yana +100.
 */
const korinish = (p: string) => p.replace(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/, '+998 $1 $2 $3 $4');
const HOLAT: Record<TaklifRaqam['holat'], string> = { kutilmoqda: 'Kutilmoqda', otdi: 'Ro‘yxatdan o‘tdi', boshqa: 'Avval ro‘yxatdan o‘tgan' };

export default function TaklifRaqamlari({ coin, maktab }: { coin?: number; maktab?: number }) {
  const [royxat, setRoyxat] = useState<TaklifRaqam[] | null>(null);
  const [raqam, setRaqam] = useState('');
  const [xabar, setXabar] = useState<{ m: string; xato?: boolean } | null>(null);
  const [band, setBand] = useState(false);

  useEffect(() => {
    api.taklifRaqamlar().then((r) => setRoyxat(r.raqamlar)).catch(() => setRoyxat(null));
  }, []);

  const qosh = async () => {
    if (!raqam.trim() || band) return;
    setBand(true);
    setXabar(null);
    try {
      const r = await api.taklifRaqamQosh(raqam);
      setRoyxat((x) => [r, ...(x || []).filter((y) => y.id !== r.id)]);
      setRaqam('');
      setXabar({
        m: `Qo‘shildi. Do‘stingiz shu raqam bilan ro‘yxatdan o‘tsa${coin ? ` — +${coin} coin` : ''}`
          + (maktab ? `, maktabga yozilsa — yana +${maktab} coin.` : '.'),
      });
    } catch (e: any) {
      setXabar({ m: e?.message || 'Qo‘shib bo‘lmadi', xato: true });
    } finally {
      setBand(false);
    }
  };

  const ochir = async (id: number) => {
    setRoyxat((x) => (x || []).filter((y) => y.id !== id));
    api.taklifRaqamOchir(id).catch(() => {});
  };

  // Eski server (endpoint yo'q) — bo'lim ko'rinmaydi
  if (royxat === null) return null;

  return (
    <div className="ilv-pr-tr">
      <div className="ilv-pr-tr-sarlavha">Yoki do‘stingiz raqamini yozing</div>
      <form className="ilv-pr-tr-qator" onSubmit={(e) => { e.preventDefault(); qosh(); }}>
        <input
          type="tel"
          inputMode="tel"
          autoComplete="off"
          placeholder="+998 90 123 45 67"
          value={raqam}
          onChange={(e) => { setRaqam(e.target.value); setXabar(null); }}
          aria-label="Do‘stingizning telefon raqami"
        />
        <button type="submit" disabled={band || !raqam.trim()}>
          <UserPlus aria-hidden="true" /> Qo‘shish
        </button>
      </form>
      {xabar && <div className={'ilv-pr-tr-xabar' + (xabar.xato ? ' xato' : '')} role="status">{xabar.m}</div>}
      {royxat.length > 0 && (
        <ul className="ilv-pr-tr-royxat">
          {royxat.map((r) => (
            <li key={r.id}>
              <span className="ilv-pr-tr-raqam" data-notr>{korinish(r.phone)}</span>
              <span className={'ilv-pr-tr-holat ' + r.holat}>{HOLAT[r.holat]}</span>
              {r.holat === 'kutilmoqda' && (
                <button type="button" className="ilv-pr-tr-ochir" onClick={() => ochir(r.id)} aria-label="Raqamni o‘chirish"><X aria-hidden="true" /></button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
