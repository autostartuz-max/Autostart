import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Menu, Lock, RotateCcw, CheckCircle2, XCircle } from 'lucide-react';
import { useOrqaga } from '../orqaga';
import OrqagaTugma from '../components/OrqagaTugma';
import AppSidebar from '../components/AppSidebar';
import VideoTushuncha from '../components/VideoTushuncha';
import { api, savolRasmUrl, smartVideoUrl, tarifniYangila, type SmartDarsToliq } from '../api';
import { NAMUNA_SONIYA, ruxsat, tarifTaklif } from '../tarif/holat';
import '../dashboard.css';

/**
 * Bitta Smart dars: video, tavsif va mavzu bo'yicha testlar (2026-12-03). Premium'siz — 20 soniyalik namuna, so'ng
 * tarif taklifi; testlar yopiq. Video oxirigacha ko'rilsa — +20 coin (har dars bir marta). Testlar shu yerning o'zida:
 * variant bosilsa to'g'ri/xato va izoh ko'rinadi, oxirida natija va "Qayta yechish".
 */
export default function SmartDars() {
  const { id } = useParams();
  const orqaga = useOrqaga();
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<SmartDarsToliq | null>(null);
  const [err, setErr] = useState('');
  const [javob, setJavob] = useState<Record<number, number>>({}); // test indeksi → tanlangan variant
  const [qayta, setQayta] = useState(0);
  const premium = ruxsat('mavzu');

  useEffect(() => {
    tarifniYangila();
    setD(null);
    api.smartDars(Number(id)).then(setD).catch((e: any) => setErr(e?.message || 'Dars topilmadi'));
  }, [id]);

  const testlar = d?.testlar || [];
  const javobSoni = Object.keys(javob).length;
  const togriSoni = testlar.filter((t, i) => javob[i] !== undefined && t.variantlar[javob[i]]?.togri).length;

  return (
    <div className="db">
      <AppSidebar active="/smart" open={open} onClose={() => setOpen(false)} />
      <div className="db-main">
        <header className="db-top">
          <button className="db-burger" onClick={() => setOpen(true)} aria-label="Menyu"><Menu size={22} /></button>
          <OrqagaTugma className="adm-back" onClick={orqaga} />
        </header>
        <div className="db-content sd-sahifa">
          {err && <div className="adm-err">{err}</div>}
          {!d && !err && <div className="adm-empty">Yuklanmoqda…</div>}
          {d && (
            <>
              <h1 className="adm-title sd-sarlavha">{d.title}</h1>
              {d.video ? (
                <VideoTushuncha
                  key={d.id + ':' + d.v}
                  src={smartVideoUrl(d.id, d.v)}
                  namuna={premium ? undefined : NAMUNA_SONIYA}
                  onNamunaTugadi={() => tarifTaklif('mavzu', NAMUNA_SONIYA)}
                  onTugadi={() => { api.smartKorildi(d.id).catch(() => {}); }}
                />
              ) : <div className="adm-empty">Video tez orada qo‘shiladi</div>}
              {d.description && <p className="sd-tavsif">{d.description}</p>}

              {d.testSoni > 0 && (
                <>
                  <h2 className="sd-bolim">Mavzu bo‘yicha testlar ({d.testSoni})</h2>
                  {d.qulf ? (
                    <div className="sd-qulf-karta">
                      <Lock size={22} aria-hidden="true" />
                      <p>Testlar <b>Premium</b> tarifida ochiladi</p>
                      <button type="button" className="adm-btn" onClick={() => tarifTaklif('mavzu')}>Tariflarni ko‘rish</button>
                    </div>
                  ) : (
                    <div className="sd-testlar" key={qayta}>
                      {testlar.map((t, i) => {
                        const tanlangan = javob[i];
                        const javobBor = tanlangan !== undefined;
                        return (
                          <div key={i} className="sd-test">
                            <div className="sd-test-savol"><span>{i + 1}.</span> {t.savol}</div>
                            {t.rasm && <img className="sd-test-rasm" src={savolRasmUrl(t.rasm, { w: 960 })} alt="" loading="lazy" />}
                            <div className="sd-variantlar">
                              {t.variantlar.map((v, k) => {
                                const holat = !javobBor ? '' : v.togri ? ' togri' : k === tanlangan ? ' xato' : ' xira';
                                return (
                                  <button key={k} type="button" className={'sd-variant' + holat} disabled={javobBor}
                                    onClick={() => setJavob((j) => ({ ...j, [i]: k }))}>
                                    <span className="sd-f">F{k + 1}</span>
                                    <span>{v.matn}</span>
                                    {javobBor && v.togri && <CheckCircle2 size={18} aria-hidden="true" />}
                                    {javobBor && !v.togri && k === tanlangan && <XCircle size={18} aria-hidden="true" />}
                                  </button>
                                );
                              })}
                            </div>
                            {javobBor && t.izoh && <div className="sd-izoh">{t.izoh}</div>}
                          </div>
                        );
                      })}
                      {javobSoni === testlar.length && testlar.length > 0 && (
                        <div className="sd-natija">
                          <b>{togriSoni} / {testlar.length}</b> to‘g‘ri javob
                          <button type="button" className="adm-btn sec" onClick={() => { setJavob({}); setQayta((n) => n + 1); }}>
                            <RotateCcw size={15} /> Qayta yechish
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
