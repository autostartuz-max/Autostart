import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Menu, GraduationCap, Lock, Check, ChevronRight, BookOpen, Search, X, Bookmark } from 'lucide-react';
import { useOrqaga } from '../../orqaga';
import OrqagaTugma from '../../components/OrqagaTugma';
import AppSidebar from '../../components/AppSidebar';
import { api, tarifniYangila, type DarslikBobQisqa, type DarslikDarsQisqa, type DarslikQidiruv, type DarslikTopilgan } from '../../api';
import { useOqilgan, useSaralangan } from '../../darslik/oqilgan';
import { belgila, topilganNaqsh } from '../../darslik/DarslikBloklar';
import '../../dashboard.css';
import '../../tarif/tarif.css';
import '../../darslik/darslik.css';

/**
 * Darslik — nazariy darslar ro'yxati (2026-12-04, ilova: O'rganish → Darslik). Boblar ketma-ket, har bobda darslar;
 * o'qilgani ✓ bilan, tarifi yetmagani qulf bilan. Darslarni admin saytda yozadi (/darslik/boshqaruv).
 * 2026-12-09: 172-son qaror (Yo'l harakati qoidalari va ilovalari) yuklandi — apps/api/scripts/darslik-yukla.ts.
 * 2026-12-10 (@Hisobchi): atama/so'z bo'yicha qidiruv (topilgan jumlalar, bosilsa — darsning o'sha joyi) va
 * "Saralangan" bo'limi (dars sahifasida ☆ bilan saralangan darslar). Qidiruv va bo'lim manzilda (?q=, ?b=) —
 * darsdan "Orqaga" qaytilganda joyida turadi.
 * 2026-12-10: saytda ham ochiladi (/darslik, menyuda O'rganish → Darslik) — sayt mavzusiga moslash darslik.css oxirida.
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
  const saralangan = useSaralangan();
  const [sp, setSp] = useSearchParams();
  const bolim = sp.get('b') === 'saralangan' ? 'saralangan' : 'hammasi';
  const [yozuv, setYozuv] = useState(() => sp.get('q') || '');
  const q = yozuv.trim();
  const [natija, setNatija] = useState<DarslikQidiruv | null>(null);
  const [izlanmoqda, setIzlanmoqda] = useState(false);

  const manzil = (yangiQ: string, yangiBolim: string) => {
    const p: Record<string, string> = {};
    if (yangiQ) p.q = yangiQ;
    if (yangiBolim === 'saralangan') p.b = 'saralangan';
    setSp(p, { replace: true });
  };

  // Qidiruv: 2 harfdan, yozib bo'lgach (0,35 s) — serverdan
  useEffect(() => {
    manzil(q, bolim);
    if (q.length < 2) { setNatija(null); setIzlanmoqda(false); return; }
    setIzlanmoqda(true);
    let bekor = false;
    const t = setTimeout(() => {
      api.darslikQidir(q)
        .then((r) => { if (!bekor) setNatija(r); })
        .catch(() => { if (!bekor) setNatija({ sozlar: [], natijalar: [], jami: 0 }); })
        .finally(() => { if (!bekor) setIzlanmoqda(false); });
    }, 350);
    return () => { bekor = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- faqat yozuv o'zgarganda
  }, [q]);

  const naqsh = useMemo(() => topilganNaqsh(natija?.sozlar), [natija]);
  // Natijalar dars bo'yicha guruhlangan (server darslar tartibida beradi)
  const guruhlar = useMemo(() => {
    const gg: { bosh: DarslikTopilgan; qatorlar: DarslikTopilgan[]; yopiq: number }[] = [];
    for (const x of natija?.natijalar || []) {
      let g = gg[gg.length - 1];
      if (!g || g.bosh.darsId !== x.darsId) gg.push((g = { bosh: x, qatorlar: [], yopiq: 0 }));
      if (x.matn) g.qatorlar.push(x);
      else if (x.blok === -2) g.yopiq++;
    }
    return gg;
  }, [natija]);
  // Dars sahifasida ham shu so'zlar belgilanadi (kirillcha yozilgan bo'lsa — serverning lotincha ko'rinishi)
  const darsniOch = (id: number, blok: number) => {
    const sozlar = natija?.sozlar.join(' ') || q;
    nav(`/darslik/${id}?q=${encodeURIComponent(sozlar)}${blok >= 0 ? '&blok=' + blok : ''}`);
  };

  useEffect(() => {
    tarifniYangila();
    api.darslik()
      .then((r) => setBoblar(r.boblar || []))
      .catch((e: any) => { setErr(e?.message || 'Yuklab bo‘lmadi'); setBoblar([]); });
  }, []);

  // Dars kartasi — ro'yxatda ham, "Saralangan"da ham bir xil
  const darsKarta = (d: DarslikDarsQisqa, di: number, raqamli: boolean) => {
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
  };
  // Saralangan darslar — ro'yxatdagi tartibda
  const saralanganlar = (boblar || []).flatMap((b) => {
    const raqamli = b.darslar.some((d) => RAQAM.test(d.nom));
    return b.darslar.map((d, di) => ({ d, di, raqamli })).filter(({ d }) => saralangan.has(d.id));
  });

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
          <label className="dk-qidiruv">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              value={yozuv}
              onChange={(e) => setYozuv(e.target.value)}
              placeholder="Atama yoki so‘z bo‘yicha qidirish"
              aria-label="Darslikdan qidirish"
              enterKeyHint="search"
            />
            {yozuv && (
              <button type="button" onClick={() => setYozuv('')} aria-label="Qidiruvni tozalash"><X size={18} /></button>
            )}
          </label>

          {err && <div className="adm-err">{err}</div>}
          {q.length >= 2 ? (
            <div className="dk-natijalar">
              {izlanmoqda && !natija && <div className="adm-empty">Qidirilmoqda…</div>}
              {natija && (
                <div className="dk-natija-son">
                  {natija.jami ? `${natija.jami} ta joyda topildi` : 'Hech narsa topilmadi — boshqa so‘z bilan urinib ko‘ring'}
                </div>
              )}
              {guruhlar.map(({ bosh, qatorlar, yopiq }) => (
                <section key={bosh.darsId} className="dk-natija-dars">
                  <button type="button" className="dk-natija-bosh" onClick={() => darsniOch(bosh.darsId, -1)}>
                    <span>
                      <small>{bosh.bobNom}</small>
                      <b>{belgila(bosh.darsNom, naqsh)}</b>
                    </span>
                    {bosh.qulf ? <span className="tf-qulf dk-qulf"><Lock size={12} /> {bosh.tarif}</span> : <ChevronRight size={18} />}
                  </button>
                  {qatorlar.map((x, i) => (
                    <button key={i} type="button" className="dk-natija-jumla" onClick={() => darsniOch(x.darsId, x.blok)}>
                      {belgila(x.matn || '', naqsh)}
                    </button>
                  ))}
                  {yopiq > 0 && (
                    <div className="dk-natija-yopiq"><Lock size={13} /> Yana {yopiq} ta joyda — {bosh.tarif} tarifida</div>
                  )}
                </section>
              ))}
            </div>
          ) : (
            <>
              <div className="dk-tablar" role="tablist">
                <button type="button" role="tab" aria-selected={bolim === 'hammasi'} className={bolim === 'hammasi' ? 'on' : ''}
                  onClick={() => manzil(q, 'hammasi')}>
                  Barcha darslar
                </button>
                <button type="button" role="tab" aria-selected={bolim === 'saralangan'} className={bolim === 'saralangan' ? 'on' : ''}
                  onClick={() => manzil(q, 'saralangan')}>
                  <Bookmark size={15} aria-hidden="true" /> Saralangan{saralangan.size ? ` · ${saralangan.size}` : ''}
                </button>
              </div>
              {bolim === 'hammasi' && jami > 0 && (
                <div className="dk-jarayon">
                  <div className="dk-jarayon-bar"><i style={{ width: Math.round((oqildi / jami) * 100) + '%' }} /></div>
                  <span>{oqildi}/{jami} dars o‘qildi</span>
                </div>
              )}
              {boblar === null && <div className="adm-empty">Yuklanmoqda…</div>}
              {boblar && boblar.length === 0 && !err && <div className="adm-empty">Nazariy darslar tez orada qo‘shiladi.</div>}
              {bolim === 'saralangan' && boblar && boblar.length > 0 && !saralanganlar.length && (
                <div className="adm-empty dk-saralangan-bosh">
                  <Bookmark size={26} aria-hidden="true" />
                  Saralangan darslar yo‘q. Qiziq darsni ochib, tepadagi «Saralash» tugmasini bosing — u shu yerda turadi.
                </div>
              )}
              {bolim === 'saralangan' && saralanganlar.length > 0 && (
                <div className="dk-darslar">{saralanganlar.map(({ d, di, raqamli }) => darsKarta(d, di, raqamli))}</div>
              )}
              {bolim === 'hammasi' && (boblar || []).map((b) => {
                // Dars nomidagi raqam ("17¹-bob. ...", "1. ...") doirachaga chiqadi — qaror boblari raqami o'zgarmay ko'rinsin
                const raqamli = b.darslar.some((d) => RAQAM.test(d.nom));
                return (
                <section key={b.id} className="dk-bob">
                  {/* Bo'lim nomi o'zicha (2026-12-09): avtomatik "N-bob." qarordagi boblar bilan chalkashardi */}
                  <h2 className="dk-bob-sarlavha">
                    {b.nom}
                    <small>{b.darslar.filter((d) => oqilgan.has(d.id)).length}/{b.darslar.length}</small>
                  </h2>
                  <div className="dk-darslar">{b.darslar.map((d, di) => darsKarta(d, di, raqamli))}</div>
                </section>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
