import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu, GraduationCap, Lock, Check, ChevronRight, BookOpen } from 'lucide-react';
import { useOrqaga } from '../../orqaga';
import OrqagaTugma from '../../components/OrqagaTugma';
import AppSidebar from '../../components/AppSidebar';
import { api, tarifniYangila, type DarslikBobQisqa } from '../../api';
import { useOqilgan } from '../../darslik/oqilgan';
import '../../dashboard.css';
import '../../tarif/tarif.css';
import '../../darslik/darslik.css';

/**
 * Darslik — nazariy darslar ro'yxati (2026-12-04, ilova: O'rganish → Darslik). Boblar ketma-ket, har bobda darslar;
 * o'qilgani ✓ bilan, tarifi yetmagani qulf bilan. Darslarni admin saytda yozadi (/darslik/boshqaruv).
 * 2026-12-09: 172-son qaror (Yo'l harakati qoidalari va ilovalari) yuklandi — apps/api/scripts/darslik-yukla.ts.
 */

/** Dars nomi boshidagi raqam: "17¹-bob. Nomi" → ["17¹", "Nomi"], "1. Nomi" → ["1", "Nomi"] */
const RAQAM = /^(\d+[⁰¹²³⁴⁵⁶⁷⁸⁹]*)(?:-bob)?\.\s+(.+)$/;
export default function Darslik() {
  const nav = useNavigate();
  const orqaga = useOrqaga();
  const [open, setOpen] = useState(false);
  const [boblar, setBoblar] = useState<DarslikBobQisqa[] | null>(null);
  const [err, setErr] = useState('');
  const oqilgan = useOqilgan();

  useEffect(() => {
    tarifniYangila();
    api.darslik()
      .then((r) => setBoblar(r.boblar || []))
      .catch((e: any) => { setErr(e?.message || 'Yuklab bo‘lmadi'); setBoblar([]); });
  }, []);

  const jami = (boblar || []).reduce((s, b) => s + b.darslar.length, 0);
  const oqildi = (boblar || []).reduce((s, b) => s + b.darslar.filter((d) => oqilgan.has(d.id)).length, 0);

  return (
    <div className="db">
      <AppSidebar active="/darslik" open={open} onClose={() => setOpen(false)} />
      <div className="db-main">
        <header className="db-top">
          <button className="db-burger" onClick={() => setOpen(true)} aria-label="Menyu"><Menu size={22} /></button>
          <OrqagaTugma className="adm-back" onClick={orqaga} />
        </header>
        <div className="db-content">
          <div className="adm-head">
            <div className="adm-head-l">
              <span className="am-ic dk-ic"><GraduationCap size={20} /></span>
              <h1 className="adm-title">Darslik</h1>
            </div>
          </div>
          <p className="xt-lead">
            Yo‘l harakati qoidalari bo‘yicha nazariy darslar. Boblar bo‘yicha ketma-ket o‘qing — dars oxirida shu mavzu
            bo‘yicha test yechib, bilimingizni mustahkamlang.
          </p>
          {jami > 0 && (
            <div className="dk-jarayon">
              <div className="dk-jarayon-bar"><i style={{ width: Math.round((oqildi / jami) * 100) + '%' }} /></div>
              <span>{oqildi}/{jami} dars o‘qildi</span>
            </div>
          )}
          {err && <div className="adm-err">{err}</div>}
          {boblar === null && <div className="adm-empty">Yuklanmoqda…</div>}
          {boblar && boblar.length === 0 && !err && <div className="adm-empty">Nazariy darslar tez orada qo‘shiladi.</div>}
          {(boblar || []).map((b) => {
            // Dars nomidagi raqam ("17¹-bob. ...", "1. ...") doirachaga chiqadi — qaror boblari raqami o'zgarmay ko'rinsin
            const raqamli = b.darslar.some((d) => RAQAM.test(d.nom));
            return (
            <section key={b.id} className="dk-bob">
              {/* Bo'lim nomi o'zicha (2026-12-09): avtomatik "N-bob." qarordagi boblar bilan chalkashardi */}
              <h2 className="dk-bob-sarlavha">
                {b.nom}
                <small>{b.darslar.filter((d) => oqilgan.has(d.id)).length}/{b.darslar.length}</small>
              </h2>
              <div className="dk-darslar">
                {b.darslar.map((d, di) => {
                  const bor = oqilgan.has(d.id);
                  const m = RAQAM.exec(d.nom);
                  return (
                    <button key={d.id} type="button" className={'dk-dars-karta' + (bor ? ' oqildi' : '')} onClick={() => nav('/darslik/' + d.id)}>
                      <span className="dk-raqam">
                        {bor ? <Check size={20} strokeWidth={3} /> : m ? m[1] : raqamli ? <BookOpen size={18} /> : di + 1}
                      </span>
                      <span className="dk-dars-matn">
                        <b>{m ? m[2] : d.nom}</b>
                        {d.tavsif && <span>{d.tavsif}</span>}
                      </span>
                      {d.qulf ? <span className="tf-qulf dk-qulf"><Lock size={12} /> {d.tarif}</span> : <ChevronRight size={20} />}
                    </button>
                  );
                })}
              </div>
            </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
