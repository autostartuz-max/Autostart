import { useEffect, useState } from 'react';
import { ChevronRight, ExternalLink, Loader2, PhoneCall, Users, X } from 'lucide-react';
import { api, type TolovTizim } from '../api';
import { mobilIlova } from '../native';
import { TarifLogo } from './Logolar';
import { narxMatn, variantNarx, variantNomi, type Tarif } from './holat';
import { tolovniKut } from './TolovKuzatuvchi';
import './tolov.css';

const TIZIM: Record<TolovTizim, { nom: string; izoh: string }> = {
  payme: { nom: 'Payme', izoh: 'Uzcard, Humo karta yoki Payme ilovasi' },
  click: { nom: 'Click', izoh: 'Uzcard, Humo karta yoki Click ilovasi' },
};
const raqamKorinish = (p: string) => p.replace(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/, '+998 $1 $2 $3 $4');

/**
 * To'lov usulini tanlash (2026-12-11): Payme, Click (sozlanganlari) yoki avvalgidek call-markaz orqali.
 * Payme/Click tanlansa — buyurtma yaratilib, to'lov sahifasi ochiladi: saytda shu oynada (to'lovdan keyin
 * /tolov/<kod> ga qaytadi), ilovada — Click ilovasida (telefonda bo'lsa) yoki tizim brauzerida; Autostart'ga
 * qaytganda TolovKuzatuvchi natijani ko'rsatadi.
 */
export default function TolovUsuli({ tarif, oy, dostlar, dostTelefonlar, tizimlar, onSorov, onClose }: {
  tarif: Tarif; oy: 1 | 3; dostlar: boolean; dostTelefonlar: string[]; tizimlar: TolovTizim[];
  /** Call-markaz orqali — avvalgi so'rov oqimi */
  onSorov: () => void;
  onClose: () => void;
}) {
  const ilova = mobilIlova();
  const [band, setBand] = useState<TolovTizim | null>(null);
  const [xato, setXato] = useState('');
  // Ilovada: to'lov sahifasi brauzerda ochildi — qayta ochish uchun manzil
  const [ochildi, setOchildi] = useState<{ tizim: TolovTizim; url: string } | null>(null);

  useEffect(() => {
    const orqaga = (e: Event) => { e.preventDefault(); onClose(); };
    // To'lov tasdiqlandi (ilovaga qaytilganda TolovKuzatuvchi xabar beradi) — bu oyna kerak emas
    window.addEventListener('ilova:orqaga', orqaga);
    window.addEventListener('tolov:tolandi', onClose);
    return () => { window.removeEventListener('ilova:orqaga', orqaga); window.removeEventListener('tolov:tolandi', onClose); };
  }, [onClose]);

  const tola = async (tizim: TolovTizim) => {
    if (band) return;
    setBand(tizim);
    setXato('');
    try {
      const r = await api.tolovYarat({ tarif: tarif.kod, oy, dostlar, dostTelefonlar, tizim, ilova });
      if (ilova) {
        tolovniKut(r.id);
        setOchildi({ tizim, url: r.url });
        setBand(null);
      }
      // Ilovada tashqi manzilni telefonning o'zi ochadi (Capacitor): Click ilovasi bor bo'lsa — o'sha, bo'lmasa brauzer;
      // saytda — shu oynada
      window.location.href = r.url;
    } catch (e: any) {
      setXato(e?.message || 'To‘lov sahifasini ochib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.');
      setBand(null);
    }
  };

  const tarifQatori = (
    <div className="tf-oyna-tarif">
      <TarifLogo kod={tarif.kod} size={28} />
      <span>{variantNomi(tarif, oy, dostlar)} — {narxMatn(variantNarx(tarif, oy, dostlar))}</span>
    </div>
  );

  return (
    <div className="tf-oyna-fon" onClick={onClose}>
      <div className="tf-oyna" role="dialog" aria-modal="true" aria-label="To‘lov usuli" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="tf-oyna-x" onClick={onClose} aria-label="Yopish"><X aria-hidden="true" /></button>
        {ochildi ? (
          <>
            <div className="tf-oyna-belgi"><ExternalLink aria-hidden="true" /></div>
            <h2>To‘lov sahifasi ochildi</h2>
            {tarifQatori}
            <p>
              To‘lovni <span data-notr>{TIZIM[ochildi.tizim].nom}</span> sahifasida yakunlang va ilovaga qayting — tarifingiz avtomatik yoqiladi.
            </p>
            <button type="button" className="tf-tugma tf-qongiroq" onClick={() => { window.location.href = ochildi.url; }}>
              <ExternalLink aria-hidden="true" /><span>Sahifani qayta ochish</span>
            </button>
            <button type="button" className="tf-oyna-keyin" onClick={onClose}>Yopish</button>
          </>
        ) : (
          <>
            <h2>To‘lov usulini tanlang</h2>
            {tarifQatori}
            {dostlar && tarif.dostlar && dostTelefonlar.length > 0 && (
              <p className="tf-dost-izoh">
                <Users aria-hidden="true" />
                <span>Do‘stlaringiz: <b data-notr>{dostTelefonlar.map(raqamKorinish).join(', ')}</b> — to‘lovdan so‘ng ularga ham Premium yoqiladi.</span>
              </p>
            )}
            {xato && <div className="tf-xato tl-xato" role="alert">{xato}</div>}
            <div className="tl-usullar">
              {tizimlar.map((t) => (
                <button key={t} type="button" className={'tl-usul tl-usul-' + t} disabled={band != null} onClick={() => tola(t)}>
                  <span className="tl-usul-belgi" data-notr>{t}</span>
                  <span className="tl-usul-matn">
                    <b data-notr>{TIZIM[t].nom}</b>
                    <small>{band === t ? (ilova ? 'To‘lov sahifasi ochilmoqda…' : 'To‘lov sahifasiga o‘tilmoqda…') : TIZIM[t].izoh}</small>
                  </span>
                  {band === t ? <Loader2 className="tl-usul-oxir tl-aylan" aria-hidden="true" /> : <ChevronRight className="tl-usul-oxir" aria-hidden="true" />}
                </button>
              ))}
              <button type="button" className="tl-usul tl-usul-sorov" disabled={band != null} onClick={onSorov}>
                <span className="tl-usul-belgi"><PhoneCall aria-hidden="true" /></span>
                <span className="tl-usul-matn">
                  <b>Call-markaz orqali</b>
                  <small>So‘rov qoldiring — operatorimiz bog‘lanadi</small>
                </span>
                <ChevronRight className="tl-usul-oxir" aria-hidden="true" />
              </button>
            </div>
            <p className="tl-izoh"><span data-notr>Payme</span> yoki <span data-notr>Click</span> orqali to‘langach tarifingiz darhol, avtomatik yoqiladi.</p>
          </>
        )}
      </div>
    </div>
  );
}
