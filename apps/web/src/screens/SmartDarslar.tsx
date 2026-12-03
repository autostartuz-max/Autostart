import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu, Sparkles, Play, Lock, ListChecks } from 'lucide-react';
import { useOrqaga } from '../orqaga';
import OrqagaTugma from '../components/OrqagaTugma';
import AppSidebar from '../components/AppSidebar';
import { api, smartPosterUrl, tarifniYangila, type SmartDarsQisqa } from '../api';
import { ruxsat } from '../tarif/holat';
import '../dashboard.css';
import '../tarif/tarif.css';

/**
 * Smart darslar (2026-12-03, @Hisobchi: "AI orqali ishlangan eng zarur darslar va testlar to'plami — AI video har bir
 * qiziq mavzu bo'yicha, keyin shu mavzu atrofida testlar videodan keyin beriladi"; nomini bizga qoldirgan — egasi
 * "Smart darslar"ni tanladi). Premium: tarifsiz foydalanuvchi videoning 20 soniyasini ko'radi, testlar yopiq.
 */
export default function SmartDarslar() {
  const nav = useNavigate();
  const orqaga = useOrqaga();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<SmartDarsQisqa[] | null>(null);
  const [err, setErr] = useState('');
  const premium = ruxsat('mavzu');

  useEffect(() => {
    tarifniYangila();
    api.smartRoyxat().then((r) => setList(r.list || [])).catch((e: any) => { setErr(e?.message || 'Yuklab bo‘lmadi'); setList([]); });
  }, []);

  return (
    <div className="db">
      <AppSidebar active="/smart" open={open} onClose={() => setOpen(false)} />
      <div className="db-main">
        <header className="db-top">
          <button className="db-burger" onClick={() => setOpen(true)} aria-label="Menyu"><Menu size={22} /></button>
          <OrqagaTugma className="adm-back" onClick={orqaga} />
        </header>
        <div className="db-content">
          <div className="adm-head">
            <div className="adm-head-l">
              <span className="am-ic sd-ic"><Sparkles size={20} /></span>
              <h1 className="adm-title">Smart darslar</h1>
            </div>
          </div>
          <p className="xt-lead">
            Eng muhim mavzular bo‘yicha qisqa video darslar va har biridan keyin mavzuga oid testlar.
            {!premium && <> <b>Premium</b> tarifida to‘liq ochiladi — hozir har videoning 20 soniyasini ko‘rishingiz mumkin.</>}
          </p>
          {err && <div className="adm-err">{err}</div>}
          {list === null && <div className="adm-empty">Yuklanmoqda…</div>}
          {list && list.length === 0 && !err && <div className="adm-empty">Smart darslar tez orada qo‘shiladi.</div>}
          <div className="sd-tor">
            {(list || []).map((d) => (
              <button key={d.id} type="button" className="sd-karta" onClick={() => nav('/smart/' + d.id)}>
                <span className="sd-muqova">
                  {d.video && (
                    <img src={smartPosterUrl(d.id, d.v)} alt="" loading="lazy" decoding="async"
                      onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden'; }} />
                  )}
                  <span className="sd-play"><Play size={22} fill="currentColor" /></span>
                  {!premium && <span className="tf-qulf sd-qulf"><Lock size={12} /> Premium</span>}
                </span>
                <span className="sd-matn">
                  <b>{d.title}</b>
                  {d.description && <span>{d.description}</span>}
                  {d.testSoni > 0 && <small><ListChecks size={14} /> {d.testSoni} ta test</small>}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
