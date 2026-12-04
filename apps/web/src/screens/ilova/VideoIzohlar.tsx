import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu, Clapperboard, Play, Lock, Check } from 'lucide-react';
import { useOrqaga } from '../../orqaga';
import OrqagaTugma from '../../components/OrqagaTugma';
import AppSidebar from '../../components/AppSidebar';
import { api, shablonPosterUrl, tarifniYangila } from '../../api';
import { IMKONIYAT_DARAJA, NAMUNA_SONIYA, useTarif } from '../../tarif/holat';
import { IZOH_TARIFI, izohOchiqmi, korilganIzohlar } from './VideoIzoh';
import '../../dashboard.css';
import '../../tarif/tarif.css';
import '../../ilova/video-izoh.css';

/**
 * Testlarga video izohlar (2026-12-05, egasi: O'rganish ekranida uchta bo'lim — "Smart darslar, Video darsliklar,
 * Testlarga video izohlar"). Shablon videolari (admin "Shablon videolari" bo'limiga yuklaydi) — avval faqat test
 * ichidan ochilardi. Har shablonga bitta video; oxirigacha ko'rilgani ✓ bilan, tarifi yetmagani qulf bilan.
 */
export default function VideoIzohlar() {
  const nav = useNavigate();
  const orqaga = useOrqaga('/organish');
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<{ shablon: number; v: number }[] | null>(null);
  const [err, setErr] = useState('');
  const tarif = useTarif();
  const korilgan = korilganIzohlar.useBelgilar();

  useEffect(() => {
    tarifniYangila();
    api.shablonVideolar()
      .then((r) => setList(r.list || []))
      .catch((e: any) => { setErr(e?.message || 'Yuklab bo‘lmadi'); setList([]); });
  }, []);

  const jami = list?.length ?? 0;
  const korildi = (list || []).filter((x) => korilgan.has(x.shablon)).length;
  const toliq = tarif.daraja >= IMKONIYAT_DARAJA.video;
  // 1-shablondan boshqasi yopiq bo'lsa — tarif haqida bir og'iz
  const yopiqBor = (list || []).some((x) => !izohOchiqmi(x.shablon, tarif.daraja));

  return (
    <div className="db">
      <AppSidebar active="/video-izohlar" open={open} onClose={() => setOpen(false)} />
      <div className="db-main">
        <header className="db-top">
          <button className="db-burger" onClick={() => setOpen(true)} aria-label="Menyu"><Menu size={22} /></button>
          <OrqagaTugma className="adm-back" onClick={orqaga} />
        </header>
        <div className="db-content">
          <div className="adm-head">
            <div className="adm-head-l">
              <span className="am-ic vi-ic"><Clapperboard size={20} /></span>
              <h1 className="adm-title">Testlarga video izohlar</h1>
            </div>
          </div>
          <p className="xt-lead">
            Shablon testlardagi savollarning video izohlari — har shablon bo‘yicha bitta video. Videoni ko‘rib, so‘ng
            shu shablon testini yeching.
            {yopiqBor && (
              <> <b>{IZOH_TARIFI}</b> tarifida to‘liq ochiladi — hozir har videoning {NAMUNA_SONIYA} soniyasini ko‘rishingiz
                mumkin, 1-shablon esa bepul.</>
            )}
          </p>
          {jami > 0 && (
            <div className="vi-jarayon">
              <div className="vi-jarayon-bar"><i style={{ width: Math.round((korildi / jami) * 100) + '%' }} /></div>
              <span>{korildi}/{jami} video ko‘rildi</span>
            </div>
          )}
          {err && <div className="adm-err">{err}</div>}
          {list === null && <div className="adm-empty">Yuklanmoqda…</div>}
          {list && list.length === 0 && !err && <div className="adm-empty">Video izohlar tez orada qo‘shiladi.</div>}
          <div className="vi-tor">
            {(list || []).map((x) => {
              const ochiq = izohOchiqmi(x.shablon, tarif.daraja);
              const bor = korilgan.has(x.shablon);
              return (
                <button
                  key={x.shablon}
                  type="button"
                  className="vi-karta"
                  onClick={() => nav('/video-izohlar/' + x.shablon)}
                  aria-label={`${x.shablon}-shablon video izohi` + (bor ? ', ko‘rilgan' : '') + (ochiq ? '' : `, ${NAMUNA_SONIYA} soniyalik namuna`)}
                >
                  <span className="vi-muqova">
                    <img src={shablonPosterUrl(x.shablon, x.v)} alt="" loading="lazy" decoding="async"
                      onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden'; }} />
                    <span className="vi-play"><Play size={18} fill="currentColor" /></span>
                    {!ochiq && <span className="tf-qulf vi-qulf"><Lock size={12} /> {IZOH_TARIFI}</span>}
                    {x.shablon === 1 && !toliq && <span className="vi-bepul">Bepul</span>}
                    {bor && <span className="vi-korildi"><Check size={15} strokeWidth={3} /></span>}
                  </span>
                  <span className="vi-matn">
                    <b>{x.shablon}-shablon</b>
                    <small>Video izoh</small>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
