import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Menu, Search, X, ChevronRight, ImageOff } from 'lucide-react';
import { useOrqaga } from '../orqaga';
import OrqagaTugma from '../components/OrqagaTugma';
import AppSidebar from '../components/AppSidebar';
import { api, savolRasmUrl, type QidiruvNatija } from '../api';
import '../dashboard.css';

/**
 * Savollar ichidan qidiruv (2026-12-03, @Hisobchi: "Testlarda, biletlarda poisk qo'yishimiz kerak — testda biron
 * so'zni yozsa o'sha testni topishi kerak. Qidiruv bo'lishi kerak bir so'z bilan").
 * Savol matni va javob variantlari bo'yicha; natija bosilsa test oynasi o'sha savoldan ochiladi (qolgan topilganlar
 * ham ketma-ket). So'z manzilda (?q=) — orqaga qaytilganda natijalar joyida. Ilovada ham, saytda ham.
 */
const KECHIKISH = 300;

/** So'zni matnda ajratib ko'rsatish: apostrof turlari va katta-kichik harf farq qilmaydi */
function Ajrat({ matn, soz }: { matn: string; soz: string }) {
  const qismlar = useMemo(() => {
    const t = soz.trim();
    if (t.length < 2) return [matn];
    const re = new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['‘’ʻʼ`´]/g, "['‘’ʻʼ`´]") + ')', 'gi');
    return matn.split(re);
  }, [matn, soz]);
  return <>{qismlar.map((q, i) => (i % 2 ? <mark key={i}>{q}</mark> : q))}</>;
}

export default function Qidiruv() {
  const nav = useNavigate();
  const orqaga = useOrqaga();
  const [sp, setSp] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [soz, setSoz] = useState(() => sp.get('q') || '');
  const [natija, setNatija] = useState<QidiruvNatija[] | null>(null);
  const [yuklanmoqda, setYuklanmoqda] = useState(false);
  const [xato, setXato] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (!sp.get('q')) inputRef.current?.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Yozish to'xtagach qidiriladi; so'z manzilga yoziladi (tarixga yangi yozuv qo'shilmaydi)
  useEffect(() => {
    const t = soz.trim();
    const vaqt = setTimeout(() => {
      setSp(t ? { q: t } : {}, { replace: true });
      if (t.length < 2) { setNatija(null); setXato(''); return; }
      setYuklanmoqda(true);
      setXato('');
      api.qidiruv(t)
        .then((r) => setNatija(r.list || []))
        .catch((e: any) => setXato(e?.message || 'Qidirib bo‘lmadi'))
        .finally(() => setYuklanmoqda(false));
    }, KECHIKISH);
    return () => clearTimeout(vaqt);
  }, [soz]); // eslint-disable-line react-hooks/exhaustive-deps

  const och = (x: QidiruvNatija) => nav(`/test?mode=qidiruv&q=${encodeURIComponent(soz.trim())}&savol=${x.id}`);

  return (
    <div className="db">
      <AppSidebar active="/qidiruv" open={open} onClose={() => setOpen(false)} />
      <div className="db-main">
        <header className="db-top">
          <button className="db-burger" onClick={() => setOpen(true)} aria-label="Menyu"><Menu size={22} /></button>
          <OrqagaTugma className="adm-back" onClick={orqaga} />
        </header>

        <div className="db-content">
          <div className="adm-head">
            <div className="adm-head-l">
              <span className="rt-ic qd-ic"><Search size={20} /></span>
              <h1 className="adm-title">Testlardan qidirish</h1>
            </div>
          </div>

          <form className="qd-qator" role="search" onSubmit={(e) => { e.preventDefault(); inputRef.current?.blur(); }}>
            <Search size={20} aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              inputMode="search"
              enterKeyHint="search"
              value={soz}
              onChange={(e) => setSoz(e.target.value)}
              placeholder="So‘z yozing: masalan «svetofor», «piyoda»…"
              aria-label="Qidiruv so‘zi"
              maxLength={80}
            />
            {soz && (
              <button type="button" className="qd-tozala" onClick={() => { setSoz(''); inputRef.current?.focus(); }} aria-label="Tozalash">
                <X size={18} />
              </button>
            )}
          </form>

          {xato && <div className="adm-err">{xato}</div>}
          {soz.trim().length < 2 ? (
            <p className="xt-lead qd-izoh">Savol matni yoki javob variantlaridagi so‘z bo‘yicha qidiriladi. Kamida 2 ta harf yozing.</p>
          ) : natija === null || (yuklanmoqda && !natija.length) ? (
            <div className="adm-empty">Qidirilmoqda…</div>
          ) : natija.length === 0 ? (
            <div className="adm-empty">«{soz.trim()}» bo‘yicha test topilmadi</div>
          ) : (
            <>
              <div className="qd-soni">{natija.length >= 60 ? '60 dan ortiq' : natija.length} ta test topildi</div>
              <div className="qd-royxat">
                {natija.map((x) => (
                  <button key={x.id} type="button" className="qd-natija" onClick={() => och(x)}>
                    <span className="qd-rasm">
                      {x.rasm ? (
                        <img src={savolRasmUrl(x.rasm, { w: 320 })} alt="" loading="lazy" decoding="async"
                          onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden'; }} />
                      ) : <ImageOff size={20} aria-hidden="true" />}
                    </span>
                    <span className="qd-matn">
                      <small>{x.shablon ? `${x.shablon}-shablon` : 'Shablonsiz'}{x.tartib ? ` · ${x.tartib}-savol` : ''}</small>
                      <span><Ajrat matn={x.matn} soz={soz} /></span>
                    </span>
                    <ChevronRight size={18} className="qd-strelka" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
