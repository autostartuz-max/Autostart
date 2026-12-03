import { useEffect, useRef, useState } from 'react';
import { Menu, Clapperboard, Upload, Trash2, Play, Loader2, CheckCircle2 } from 'lucide-react';
import { useOrqaga } from '../orqaga';
import OrqagaTugma from '../components/OrqagaTugma';
import AppSidebar from '../components/AppSidebar';
import AdminLogin from './AdminLogin';
import { adminApi, canManageQuestions, hasAdmin, clearAdmin, shablonVideoUrl, type AdminShablonVideo as SV } from '../api';
import { hajm } from '../lessons';
import '../dashboard.css';

/**
 * Shablon video darslari (2026-12-03, @Hisobchi: "har 20 ta testga o'ziga moslab raqamlangan videolar bo'ladi —
 * shularni tavsiya qilsa"). Har shablonga bitta video: test oynasidagi "Video" savolning o'z videosi bo'lmasa shu
 * videoni ochadi, shablon natijasida "N-shablon video darsini ko'rish" tugmasi chiqadi. Tarifsizga (1-shablondan
 * boshqasida) 20 soniyalik namuna, keyin Silver taklifi. Yuklangandan keyin server ilova uchun 720p nusxa yasaydi.
 */
export default function AdminShablonVideo() {
  const orqaga = useOrqaga();
  const [open, setOpen] = useState(false);
  const [authed, setAuthed] = useState(() => canManageQuestions() || hasAdmin());
  const [list, setList] = useState<SV[]>([]);
  const [soni, setSoni] = useState(0);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [yuklanmoqda, setYuklanmoqda] = useState<{ n: number; foiz: number } | null>(null);
  const [korish, setKorish] = useState<number | null>(null);
  const faylRef = useRef<HTMLInputElement>(null);
  const tanlangan = useRef(0);

  const load = () => {
    adminApi.shablonVideolar()
      .then((r) => { setList(r.list || []); setSoni(Math.max(r.shablonSoni || 0, ...(r.list || []).map((x) => x.shablon))); })
      .catch((e: any) => {
        if (e?.status === 401) { clearAdmin(); setAuthed(false); setErr('Sessiya tugagan. Qaytadan kiring.'); }
        else setErr(e?.message || 'Ro‘yxatni yuklab bo‘lmadi');
      });
  };
  useEffect(() => { if (authed) load(); }, [authed]); // eslint-disable-line react-hooks/exhaustive-deps
  // Siqilayotgan videolar bo'lsa — holat yarim daqiqada yangilanadi
  useEffect(() => {
    if (!list.some((x) => !x.tayyor)) return;
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [list]); // eslint-disable-line react-hooks/exhaustive-deps

  const tanla = (n: number) => { tanlangan.current = n; faylRef.current?.click(); };
  const yukla = async (f: File | undefined) => {
    const n = tanlangan.current;
    if (!f || !n) return;
    setErr(''); setOk('');
    setYuklanmoqda({ n, foiz: 0 });
    try {
      await adminApi.videoYukla('/admin/darslar/shablon-video/' + n, f, (foiz) => setYuklanmoqda({ n, foiz }));
      setOk(`${n}-shablon videosi yuklandi. Ilova uchun siqilgan nusxa bir necha daqiqada tayyor bo‘ladi.`);
      load();
    } catch (e: any) {
      setErr(e?.message || 'Videoni yuklab bo‘lmadi');
    } finally {
      setYuklanmoqda(null);
      if (faylRef.current) faylRef.current.value = '';
    }
  };
  const ochir = async (n: number) => {
    if (!window.confirm(`${n}-shablon videosi o‘chirilsinmi?`)) return;
    await adminApi.shablonVideoOchir(n).catch((e: any) => setErr(e?.message || 'O‘chirib bo‘lmadi'));
    load();
  };

  const bor = new Map(list.map((x) => [x.shablon, x]));
  const raqamlar = Array.from({ length: Math.max(soni, 1) }, (_, i) => i + 1);

  return (
    <div className="db">
      <AppSidebar active="/shablon-video/boshqaruv" open={open} onClose={() => setOpen(false)} />
      <div className="db-main">
        <header className="db-top">
          <button className="db-burger" onClick={() => setOpen(true)} aria-label="Menyu"><Menu size={22} /></button>
          <OrqagaTugma className="adm-back" onClick={orqaga} />
        </header>
        <div className="db-content">
          {!authed ? (
            <AdminLogin onLogin={() => setAuthed(true)} />
          ) : (
            <>
              <div className="adm-head">
                <div className="adm-head-l">
                  <span className="am-ic"><Clapperboard size={20} /></span>
                  <h1 className="adm-title">Shablon videolari ({list.length} / {soni})</h1>
                </div>
              </div>
              <p className="xt-lead">
                Har shablonga (20 talik biletga) bitta video dars. Ilovada test oynasidagi <b>«Video»</b> savolning o‘z
                videosi bo‘lmasa shu videoni ochadi, shablon tugagach esa <b>«N-shablon video darsini ko‘rish»</b> tugmasi
                chiqadi. Silver tarifi bo‘lmaganlar 20 soniyalik namunani ko‘radi (1-shablon hammaga ochiq).
              </p>
              {err && <div className="adm-err">{err}</div>}
              {ok && <div className="adm-ok">{ok}</div>}
              <input ref={faylRef} type="file" accept="video/*" hidden onChange={(e) => yukla(e.target.files?.[0])} />
              <div className="sv-tor">
                {raqamlar.map((n) => {
                  const v = bor.get(n);
                  const bu = yuklanmoqda?.n === n;
                  return (
                    <div key={n} className={'sv-karta' + (v ? ' bor' : '')}>
                      <div className="sv-bosh">
                        <b>{n}-shablon</b>
                        {v ? (
                          v.tayyor
                            ? <span className="sv-holat ok"><CheckCircle2 size={14} /> tayyor</span>
                            : <span className="sv-holat"><Loader2 size={14} className="sv-aylan" /> siqilmoqda</span>
                        ) : <span className="sv-holat yoq">video yo‘q</span>}
                      </div>
                      {v && <div className="sv-hajm">{hajm(v.sizeBytes)} · {new Date(v.updatedAt).toLocaleDateString('uz-UZ')}</div>}
                      {bu && <div className="sv-foiz"><i style={{ width: yuklanmoqda!.foiz + '%' }} /><span>{yuklanmoqda!.foiz}%</span></div>}
                      <div className="sv-tugmalar">
                        <button type="button" className="adm-btn sec" disabled={!!yuklanmoqda} onClick={() => tanla(n)}>
                          <Upload size={15} /> {v ? 'Almashtirish' : 'Yuklash'}
                        </button>
                        {v && (
                          <>
                            <button type="button" className="adm-btn sec" onClick={() => setKorish(korish === n ? null : n)} aria-label="Ko‘rish"><Play size={15} /></button>
                            <button type="button" className="adm-btn sec xavf" disabled={!!yuklanmoqda} onClick={() => ochir(n)} aria-label="O‘chirish"><Trash2 size={15} /></button>
                          </>
                        )}
                      </div>
                      {korish === n && v && (
                        <video className="sv-video" src={shablonVideoUrl(n, new Date(v.updatedAt).getTime())} controls autoPlay playsInline />
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
