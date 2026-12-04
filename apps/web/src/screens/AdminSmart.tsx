import { useEffect, useRef, useState } from 'react';
import { Menu, Sparkles, Plus, Save, Trash2, Upload, Play, X, Download, CheckCircle2, Loader2 } from 'lucide-react';
import { useOrqaga } from '../orqaga';
import OrqagaTugma from '../components/OrqagaTugma';
import AppSidebar from '../components/AppSidebar';
import AdminLogin from './AdminLogin';
import { adminApi, canManageQuestions, hasAdmin, clearAdmin, smartVideoUrl, savolRasmUrl, videoFormasi, type AdminSmartDars, type SmartTest } from '../api';
import { faolmi, useYuklashTugadi, useYuklashlar, yuklashQosh } from '../yuklashNavbati';
import { hajm } from '../lessons';
import '../dashboard.css';

/**
 * Smart darslar boshqaruvi (2026-12-03, @Hisobchi: "AI orqali ishlangan eng zarur darslar va testlar — AI video har bir
 * qiziq mavzu bo'yicha, keyin shu mavzu atrofida testlar videodan keyin beriladi", Premium). Dars: sarlavha, tavsif,
 * video va 4–5 ta test. Test qo'lda yoziladi yoki bankdagi savol raqami bilan olinadi (rasmi ham o'sha savolniki).
 * "Qoralama" — faqat admin ko'radi; "E'lon qilingan" — ilova va saytda.
 */
const BOSH_TEST = (): SmartTest => ({ savol: '', variantlar: [{ matn: '', togri: true }, { matn: '', togri: false }], izoh: '' });

export default function AdminSmart() {
  const orqaga = useOrqaga();
  const [open, setOpen] = useState(false);
  const [authed, setAuthed] = useState(() => canManageQuestions() || hasAdmin());
  const [list, setList] = useState<AdminSmartDars[]>([]);
  const [tanlangan, setTanlangan] = useState<AdminSmartDars | null>(null);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [band, setBand] = useState(false);
  const [bankId, setBankId] = useState('');
  const [korish, setKorish] = useState(false);
  const faylRef = useRef<HTMLInputElement>(null);

  const xato = (e: any, matn: string) => {
    if (e?.status === 401) { clearAdmin(); setAuthed(false); setErr('Sessiya tugagan. Qaytadan kiring.'); }
    else setErr(e?.message || matn);
  };
  const load = (tanla?: number) =>
    adminApi.smartlar()
      .then((r) => {
        setList(r.list || []);
        if (tanla) setTanlangan((r.list || []).find((x) => x.id === tanla) || null);
      })
      .catch((e) => xato(e, 'Ro‘yxatni yuklab bo‘lmadi'));
  useEffect(() => { if (authed) load(); }, [authed]); // eslint-disable-line react-hooks/exhaustive-deps

  const yangi = async () => {
    setErr(''); setOk('');
    try {
      const r = await adminApi.smartYarat({ title: 'Yangi Smart dars', status: 'draft', testlar: [] });
      await load(r.dars.id);
      setKorish(false);
    } catch (e) { xato(e, 'Yaratib bo‘lmadi'); }
  };
  const ozgar = (d: Partial<AdminSmartDars>) => setTanlangan((t) => (t ? { ...t, ...d } : t));
  const testOzgar = (i: number, d: Partial<SmartTest>) =>
    ozgar({ testlar: tanlangan!.testlar.map((t, k) => (k === i ? { ...t, ...d } : t)) });

  const saqla = async () => {
    if (!tanlangan) return;
    setErr(''); setOk(''); setBand(true);
    try {
      const { id, title, description, order, status, testlar } = tanlangan;
      const r = await adminApi.smartSaqla(id, { title, description, order, status, testlar });
      setOk(`Saqlandi. Testlar: ${r.dars.testlar.length} ta` + (r.dars.testlar.length < testlar.length ? ' (to‘liq bo‘lmaganlari tashlandi)' : ''));
      await load(id);
    } catch (e) { xato(e, 'Saqlab bo‘lmadi'); } finally { setBand(false); }
  };
  const ochir = async () => {
    if (!tanlangan || !window.confirm(`«${tanlangan.title}» o‘chirilsinmi? Video ham o‘chadi.`)) return;
    await adminApi.smartOchir(tanlangan.id).catch((e) => xato(e, 'O‘chirib bo‘lmadi'));
    setTanlangan(null);
    load();
  };
  // Yuklash navbati sahifaga bog'liq emas — boshqa bo'limga o'tilsa ham davom etadi (yuklashNavbati.ts)
  const yuklashlar = useYuklashlar();
  const bu = tanlangan ? yuklashlar.find((y) => y.kalit === 'smart:' + tanlangan.id && faolmi(y)) : undefined;
  useYuklashTugadi('smart:', (y) => {
    if (y.holat === 'tayyor') { setErr(''); setOk(`${y.nom}: video yuklandi. Ilova uchun siqilgan nusxa bir necha daqiqada tayyor bo‘ladi.`); }
    else setErr(`${y.nom}: ${y.xato}`);
    // Faqat ro'yxat va video maydonlari yangilanadi — ochiq darsdagi saqlanmagan tahrir o'chib ketmasin
    const id = Number(y.kalit.slice('smart:'.length));
    adminApi.smartlar().then((r) => {
      setList(r.list || []);
      const yangi = (r.list || []).find((x) => x.id === id);
      if (yangi) setTanlangan((t) => (t && t.id === id ? { ...t, video: yangi.video, v: yangi.v, tayyor: yangi.tayyor, sizeBytes: yangi.sizeBytes } : t));
    }).catch(() => {});
  });
  const videoYukla = (f?: File) => {
    if (faylRef.current) faylRef.current.value = '';
    if (!f || !tanlangan) return;
    setErr(''); setOk('');
    yuklashQosh({
      kalit: 'smart:' + tanlangan.id, nom: `«${tanlangan.title}»`, sahifa: '/smart/boshqaruv',
      yol: `/admin/darslar/smart/${tanlangan.id}/video`, fd: videoFormasi(f), fayl: f,
    });
  };
  const bankdan = async () => {
    const id = Number(bankId);
    if (!tanlangan || !id) return;
    setErr('');
    try {
      const t = await adminApi.smartBankSavol(id);
      ozgar({ testlar: [...tanlangan.testlar, t] });
      setBankId('');
    } catch (e) { xato(e, 'Savol topilmadi'); }
  };

  return (
    <div className="db">
      <AppSidebar active="/smart/boshqaruv" open={open} onClose={() => setOpen(false)} />
      <div className="db-main">
        <header className="db-top">
          <button className="db-burger" onClick={() => setOpen(true)} aria-label="Menyu"><Menu size={22} /></button>
          <OrqagaTugma className="adm-back" onClick={orqaga} />
        </header>
        <div className="db-content">
          {!authed ? <AdminLogin onLogin={() => setAuthed(true)} /> : (
            <>
              <div className="adm-head">
                <div className="adm-head-l">
                  <span className="am-ic"><Sparkles size={20} /></span>
                  <h1 className="adm-title">Smart darslar ({list.length})</h1>
                </div>
                <div className="adm-head-btns">
                  <button className="adm-btn" onClick={yangi}><Plus size={16} /> Yangi dars</button>
                </div>
              </div>
              <p className="xt-lead">
                Muhim mavzular bo‘yicha video dars va undan keyin 4–5 ta test. <b>Premium</b> tarifida; tarifsiz foydalanuvchi
                videoning 20 soniyasini ko‘radi, testlar yopiq. Test qo‘lda yoziladi yoki bankdagi savol raqami bilan olinadi.
              </p>
              {err && <div className="adm-err">{err}</div>}
              {ok && <div className="adm-ok">{ok}</div>}

              <div className="sm-tuzilma">
                <div className="sm-royxat">
                  {list.length === 0 && <div className="adm-empty">Hali dars yo‘q. «Yangi dars» tugmasini bosing.</div>}
                  {list.map((d) => (
                    <button key={d.id} type="button" className={'sm-qator' + (tanlangan?.id === d.id ? ' on' : '')}
                      onClick={() => { setTanlangan(d); setKorish(false); setErr(''); setOk(''); }}>
                      <b>{d.title}</b>
                      <span>
                        {d.status === 'published' ? 'E’lon qilingan' : 'Qoralama'} · {d.testSoni} ta test · {d.video ? (d.tayyor ? 'video tayyor' : 'video siqilmoqda') : 'video yo‘q'}
                      </span>
                    </button>
                  ))}
                </div>

                {tanlangan && (
                  <div className="sm-tahrir">
                    <label className="sm-maydon">Sarlavha
                      <input className="adm-inp" value={tanlangan.title} maxLength={200} onChange={(e) => ozgar({ title: e.target.value })} />
                    </label>
                    <label className="sm-maydon">Qisqa tavsif
                      <textarea className="adm-inp adm-ta" rows={2} value={tanlangan.description} maxLength={3000} onChange={(e) => ozgar({ description: e.target.value })} />
                    </label>
                    <div className="sm-qator2">
                      <label className="sm-maydon">Tartib
                        <input className="adm-inp" type="number" value={tanlangan.order} onChange={(e) => ozgar({ order: Number(e.target.value) || 0 })} />
                      </label>
                      <label className="sm-maydon">Holati
                        <select className="adm-inp adm-sel" value={tanlangan.status} onChange={(e) => ozgar({ status: e.target.value as any })}>
                          <option value="draft">Qoralama (faqat admin)</option>
                          <option value="published">E’lon qilingan</option>
                        </select>
                      </label>
                    </div>

                    <div className="sm-bolim">Video</div>
                    <input ref={faylRef} type="file" accept="video/*" hidden onChange={(e) => videoYukla(e.target.files?.[0])} />
                    <div className="sm-video-qator">
                      {tanlangan.video ? (
                        <span className={'sv-holat' + (tanlangan.tayyor ? ' ok' : '')}>
                          {tanlangan.tayyor ? <><CheckCircle2 size={14} /> tayyor</> : <><Loader2 size={14} className="sv-aylan" /> siqilmoqda</>}
                          {tanlangan.sizeBytes ? ` · ${hajm(tanlangan.sizeBytes)}` : ''}
                        </span>
                      ) : <span className="sv-holat yoq">video yo‘q</span>}
                      <button type="button" className="adm-btn sec" disabled={!!bu} onClick={() => faylRef.current?.click()}>
                        <Upload size={15} /> {tanlangan.video ? 'Almashtirish' : 'Yuklash'}
                      </button>
                      {tanlangan.video && <button type="button" className="adm-btn sec" onClick={() => setKorish((k) => !k)}><Play size={15} /> Ko‘rish</button>}
                    </div>
                    {bu && (bu.holat === 'navbatda'
                      ? <div className="sv-foiz"><span>Navbatda: {bu.fayl}</span></div>
                      : <div className="sv-foiz"><i style={{ width: bu.foiz + '%' }} /><span>{bu.foiz}%</span></div>)}
                    {korish && tanlangan.video && <video className="sv-video" src={smartVideoUrl(tanlangan.id, tanlangan.v)} controls autoPlay playsInline />}

                    <div className="sm-bolim">Testlar ({tanlangan.testlar.length})</div>
                    {tanlangan.testlar.map((t, i) => (
                      <div key={i} className="sm-test">
                        <div className="sm-test-bosh">
                          <b>{i + 1}-test{t.savolId ? ` · bankdagi №${t.savolId}` : ''}</b>
                          <button type="button" className="adm-btn sec xavf" onClick={() => ozgar({ testlar: tanlangan.testlar.filter((_, k) => k !== i) })} aria-label="Testni o‘chirish"><X size={15} /></button>
                        </div>
                        {t.rasm && <img className="sm-test-rasm" src={savolRasmUrl(t.rasm, { w: 480 })} alt="" />}
                        <textarea className="adm-inp adm-ta" rows={2} placeholder="Savol matni" value={t.savol} onChange={(e) => testOzgar(i, { savol: e.target.value })} />
                        {t.variantlar.map((v, k) => (
                          <div key={k} className="sm-variant">
                            <input type="radio" name={'togri-' + i} checked={v.togri} title="To‘g‘ri javob"
                              onChange={() => testOzgar(i, { variantlar: t.variantlar.map((x, j) => ({ ...x, togri: j === k })) })} />
                            <input className="adm-inp" placeholder={`F${k + 1} variant`} value={v.matn}
                              onChange={(e) => testOzgar(i, { variantlar: t.variantlar.map((x, j) => (j === k ? { ...x, matn: e.target.value } : x)) })} />
                            {t.variantlar.length > 2 && (
                              <button type="button" className="adm-btn sec" aria-label="Variantni olib tashlash"
                                onClick={() => testOzgar(i, { variantlar: t.variantlar.filter((_, j) => j !== k) })}><X size={14} /></button>
                            )}
                          </div>
                        ))}
                        {t.variantlar.length < 6 && (
                          <button type="button" className="adm-btn sec sm-kichik" onClick={() => testOzgar(i, { variantlar: [...t.variantlar, { matn: '', togri: false }] })}>
                            <Plus size={14} /> Variant
                          </button>
                        )}
                        <textarea className="adm-inp adm-ta" rows={2} placeholder="Izoh (javobdan keyin ko‘rinadi, ixtiyoriy)" value={t.izoh || ''} onChange={(e) => testOzgar(i, { izoh: e.target.value })} />
                      </div>
                    ))}
                    <div className="sm-test-qosh">
                      <button type="button" className="adm-btn sec" onClick={() => ozgar({ testlar: [...tanlangan.testlar, BOSH_TEST()] })}><Plus size={15} /> Test yozish</button>
                      <input className="adm-inp" inputMode="numeric" placeholder="Bankdagi savol №" value={bankId} onChange={(e) => setBankId(e.target.value.replace(/\D/g, ''))}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); bankdan(); } }} />
                      <button type="button" className="adm-btn sec" disabled={!bankId} onClick={bankdan}><Download size={15} /> Bankdan olish</button>
                    </div>

                    <div className="sm-saqla">
                      <button type="button" className="adm-btn" disabled={band} onClick={saqla}><Save size={16} /> {band ? 'Saqlanmoqda…' : 'Saqlash'}</button>
                      <button type="button" className="adm-btn sec xavf" onClick={ochir}><Trash2 size={16} /> Darsni o‘chirish</button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
