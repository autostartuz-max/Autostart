import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Menu, GraduationCap, Plus, Save, Trash2, ChevronUp, ChevronDown, Pencil, X, Eye, EyeOff, Heading, AlignLeft,
  ImagePlus, AlertTriangle, List, SignpostBig, Loader2, Upload, ExternalLink,
} from 'lucide-react';
import { useOrqaga } from '../orqaga';
import OrqagaTugma from '../components/OrqagaTugma';
import AppSidebar from '../components/AppSidebar';
import AdminLogin from './AdminLogin';
import {
  adminApi, canManageQuestions, hasAdmin, clearAdmin, darslikRasmUrl, mediaUrl,
  type AdminDarslikBob, type AdminDarslikDarsToliq, type DarslikBelgilar, type DarslikBlok, type DarslikBlokTuri,
} from '../api';
import DarslikBloklar from '../darslik/DarslikBloklar';
import '../dashboard.css';
import '../darslik/darslik.css';

/**
 * Darslik boshqaruvi (2026-12-04, egasi: "darslik oynasiga darsliklarni qo'yadigan oyna kerak"). Ilovadagi
 * "O'rganish → Darslik" nazariy darslari shu yerda yoziladi: boblar → darslar, dars matni bloklardan
 * (sarlavha, matn, rasm, eslatma, ro'yxat, yo'l belgilari). O'ngda — ilovada qanday ko'rinishi (o'sha komponent).
 */

/** Tahrirdagi blok: barcha turlar uchun bitta shakl (ro'yxat bandlari va belgi raqamlari — matn ko'rinishida) */
interface TahrirBlok { k: number; tur: DarslikBlokTuri; matn: string; izoh: string; rasm: number; turi: 'diqqat' | 'eslab'; raqamli: boolean }
interface Tahrir extends Omit<AdminDarslikDarsToliq, 'bloklar'> { bloklar: TahrirBlok[] }

let kalitSanagich = 0;
const yangiK = () => ++kalitSanagich;
const BOSH: Omit<TahrirBlok, 'k' | 'tur'> = { matn: '', izoh: '', rasm: 0, turi: 'diqqat', raqamli: false };

function tahrirga(b: DarslikBlok): TahrirBlok {
  const t: TahrirBlok = { k: yangiK(), tur: b.tur, ...BOSH };
  if (b.tur === 'sarlavha' || b.tur === 'matn') t.matn = b.matn;
  else if (b.tur === 'eslatma') { t.matn = b.matn; t.turi = b.turi; }
  else if (b.tur === 'royxat') { t.matn = b.bandlar.join('\n'); t.raqamli = b.raqamli; }
  else if (b.tur === 'belgilar') t.matn = b.raqamlar.join(', ');
  else if (b.tur === 'rasm') { t.rasm = b.rasm; t.izoh = b.izoh; }
  return t;
}

/** Tahrirdagi blok → saqlanadigan (va ilovada ko'rinadigan) blok; bo'shi — null */
function blokka(t: TahrirBlok): DarslikBlok | null {
  const m = t.matn.trim();
  switch (t.tur) {
    case 'sarlavha': return m ? { tur: 'sarlavha', matn: m.replace(/\s*\n\s*/g, ' ') } : null;
    case 'matn': return m ? { tur: 'matn', matn: m } : null;
    case 'eslatma': return m ? { tur: 'eslatma', turi: t.turi, matn: m } : null;
    case 'royxat': {
      const bandlar = t.matn.split('\n').map((s) => s.trim().replace(/^([-•*–]|\d{1,3}[.)])\s+/, '')).filter(Boolean);
      return bandlar.length ? { tur: 'royxat', raqamli: t.raqamli, bandlar } : null;
    }
    case 'belgilar': {
      const raqamlar = [...new Set(t.matn.split(/[\s,;]+/).map((s) => s.trim().replace(/\.$/, '')).filter(Boolean))];
      return raqamlar.length ? { tur: 'belgilar', raqamlar } : null;
    }
    case 'rasm': return t.rasm ? { tur: 'rasm', rasm: t.rasm, izoh: t.izoh.trim() } : null;
    default: return null;
  }
}
const bloklarga = (bl: TahrirBlok[]) => bl.map(blokka).filter((b): b is DarslikBlok => !!b);

/** Saqlanmagan o'zgarish bormi — shu imzo bilan solishtiriladi */
const imzo = (t: Tahrir | null) =>
  t ? JSON.stringify([t.nom, t.tavsif, t.bobId, t.status, t.daraja, t.mavzuId, t.bloklar.map(({ k: _k, ...r }) => r)]) : '';

const TUR_NOMI: Record<DarslikBlokTuri, string> = {
  sarlavha: 'Sarlavha', matn: 'Matn', rasm: 'Rasm', eslatma: 'Eslatma', royxat: 'Ro‘yxat', belgilar: 'Yo‘l belgilari',
};
const TUR_IKONKA: Record<DarslikBlokTuri, typeof Heading> = {
  sarlavha: Heading, matn: AlignLeft, rasm: ImagePlus, eslatma: AlertTriangle, royxat: List, belgilar: SignpostBig,
};
const DARAJA_NOMI = ['Hammaga (bepul)', 'Standart va yuqori', 'Silver va yuqori', 'Faqat Premium'];
const DARAJA_QISQA = ['', 'Standart', 'Silver', 'Premium'];

export default function AdminDarslik() {
  const orqaga = useOrqaga();
  const [open, setOpen] = useState(false);
  const [authed, setAuthed] = useState(() => canManageQuestions() || hasAdmin());
  const [boblar, setBoblar] = useState<AdminDarslikBob[] | null>(null);
  const [mavzular, setMavzular] = useState<{ id: number; nom: string }[]>([]);
  const [t, setT] = useState<Tahrir | null>(null);
  const [asl, setAsl] = useState('');
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [band, setBand] = useState(false);
  const [yuklanmoqda, setYuklanmoqda] = useState('');
  // Keng ekranda ilovadagi ko'rinish yonma-yon turadi; tor ekranda (noutbuk) — tugma bilan o'ngda ochiladi
  const [korinish, setKorinish] = useState(() => typeof window === 'undefined' || window.matchMedia('(min-width: 1500px)').matches);
  const [yangiBob, setYangiBob] = useState('');
  const [qoshJoy, setQoshJoy] = useState<number | null>(null);
  const [belgiKesh, setBelgiKesh] = useState<Record<string, DarslikBelgilar[string] | null>>({});
  const rasmInput = useRef<HTMLInputElement>(null);
  // Dars ochilganda tahrir joyi ko'rinsin (2026-12-10, egasi: "bobni tanlab ko'rmoqchi bo'lsam tepaga chiqishga to'g'ri
  // kelyapti") — ro'yxat uzun, tanlangan dars esa sahifa tepasida ochiladi
  const tahrirJoyi = useRef<HTMLDivElement>(null);
  const tahrirgaOt = useRef(false);
  const rasmMaqsad = useRef<{ joy: number | null; almashtir: number | null }>({ joy: null, almashtir: null });

  const ozgargan = !!t && imzo(t) !== asl;

  const xato = (e: any, matn: string) => {
    if (e?.status === 401) { clearAdmin(); setAuthed(false); setErr('Sessiya tugagan. Qaytadan kiring.'); }
    else setErr(e?.message || matn);
  };
  const yukla = () =>
    adminApi.darslik()
      .then((r) => { setBoblar(r.boblar || []); setMavzular(r.mavzular || []); })
      .catch((e) => { xato(e, 'Darslikni yuklab bo‘lmadi'); setBoblar((b) => b || []); });
  useEffect(() => { if (authed) yukla(); }, [authed]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Serverdan kelgan darsni tahrirga ochish */
  const tahrirgaOch = (d: AdminDarslikDarsToliq, belgilar: DarslikBelgilar) => {
    const yangi: Tahrir = { ...d, bloklar: d.bloklar.map(tahrirga) };
    setT(yangi);
    setAsl(imzo(yangi));
    setQoshJoy(null);
    setBelgiKesh((k) => {
      const n = { ...k };
      for (const b of d.bloklar) if (b.tur === 'belgilar') for (const r of b.raqamlar) n[r] = belgilar[r] ?? null;
      return n;
    });
  };
  const tashlabKetsinmi = () => !ozgargan || window.confirm('Saqlanmagan o‘zgarishlar bor. Ular yo‘qolsinmi?');
  const darsniOch = async (id: number) => {
    if (t?.id === id || !tashlabKetsinmi()) return;
    setErr(''); setOk('');
    try {
      const r = await adminApi.darslikDars(id);
      tahrirgaOt.current = true;
      tahrirgaOch(r.dars, r.belgilar);
    } catch (e) { xato(e, 'Darsni ochib bo‘lmadi'); }
  };

  /* ---------- Boblar va tartib ---------- */
  const tartibniSaqla = async (yangi: AdminDarslikBob[]) => {
    setBoblar(yangi);
    try {
      await adminApi.darslikTartib(yangi.map((b) => ({ id: b.id, darslar: b.darslar.map((d) => d.id) })));
    } catch (e) { xato(e, 'Tartibni saqlab bo‘lmadi'); yukla(); }
  };
  const bobniSiljit = (i: number, qadam: -1 | 1) => {
    if (!boblar) return;
    const j = i + qadam;
    if (j < 0 || j >= boblar.length) return;
    const yangi = [...boblar];
    [yangi[i], yangi[j]] = [yangi[j], yangi[i]];
    tartibniSaqla(yangi);
  };
  const darsniSiljit = (bi: number, di: number, qadam: -1 | 1) => {
    if (!boblar) return;
    const darslar = [...boblar[bi].darslar];
    const j = di + qadam;
    if (j < 0 || j >= darslar.length) return;
    [darslar[di], darslar[j]] = [darslar[j], darslar[di]];
    tartibniSaqla(boblar.map((b, k) => (k === bi ? { ...b, darslar } : b)));
  };
  const bobQosh = async () => {
    const nom = yangiBob.trim();
    if (!nom) return;
    setErr(''); setOk('');
    try {
      await adminApi.darslikBobYarat(nom);
      setYangiBob('');
      await yukla();
    } catch (e) { xato(e, 'Bob qo‘shib bo‘lmadi'); }
  };
  const bobNomi = async (b: AdminDarslikBob) => {
    const nom = window.prompt('Bob nomi', b.nom)?.trim();
    if (!nom || nom === b.nom) return;
    try { await adminApi.darslikBobSaqla(b.id, nom); await yukla(); } catch (e) { xato(e, 'Nomini o‘zgartirib bo‘lmadi'); }
  };
  const bobOchir = async (b: AdminDarslikBob) => {
    if (!window.confirm(`«${b.nom}» bobi o‘chirilsinmi?`)) return;
    try { await adminApi.darslikBobOchir(b.id); await yukla(); } catch (e) { xato(e, 'Bobni o‘chirib bo‘lmadi'); }
  };
  const darsQosh = async (bobId: number) => {
    if (!tashlabKetsinmi()) return;
    setErr(''); setOk('');
    try {
      const r = await adminApi.darslikDarsYarat(bobId, 'Yangi dars');
      await yukla();
      tahrirgaOt.current = true;
      tahrirgaOch(r.dars, {});
    } catch (e) { xato(e, 'Dars qo‘shib bo‘lmadi'); }
  };

  /* ---------- Dars tahriri ---------- */
  const ozgar = (d: Partial<Tahrir>) => setT((x) => (x ? { ...x, ...d } : x));
  const blokOzgar = (k: number, d: Partial<TahrirBlok>) =>
    setT((x) => (x ? { ...x, bloklar: x.bloklar.map((b) => (b.k === k ? { ...b, ...d } : b)) } : x));
  const blokSiljit = (i: number, qadam: -1 | 1) =>
    setT((x) => {
      if (!x) return x;
      const j = i + qadam;
      if (j < 0 || j >= x.bloklar.length) return x;
      const bl = [...x.bloklar];
      [bl[i], bl[j]] = [bl[j], bl[i]];
      return { ...x, bloklar: bl };
    });
  const blokOchir = (k: number) => setT((x) => (x ? { ...x, bloklar: x.bloklar.filter((b) => b.k !== k) } : x));
  /** Yangi blok(lar): qoshJoy tanlangan bo'lsa — o'sha blokdan keyin, aks holda oxiriga */
  const qosh = (yangi: TahrirBlok[], joy: number | null = qoshJoy) => {
    setT((x) => {
      if (!x) return x;
      const bl = [...x.bloklar];
      bl.splice(joy === null ? bl.length : Math.min(joy + 1, bl.length), 0, ...yangi);
      return { ...x, bloklar: bl };
    });
    setQoshJoy(null);
  };
  const turQosh = (tur: DarslikBlokTuri) => {
    if (tur === 'rasm') {
      rasmMaqsad.current = { joy: qoshJoy, almashtir: null };
      rasmInput.current?.click();
      return;
    }
    qosh([{ k: yangiK(), tur, ...BOSH, turi: 'diqqat' }]);
  };

  /** Rasm(lar) yuklash: yangi blok sifatida yoki mavjud rasm blokini almashtirish */
  const rasmlarTanlandi = async (fayllar: File[]) => {
    if (rasmInput.current) rasmInput.current.value = '';
    if (!t || !fayllar.length) return;
    const { joy, almashtir } = rasmMaqsad.current;
    setErr('');
    const yangi: TahrirBlok[] = [];
    try {
      for (let i = 0; i < fayllar.length; i++) {
        setYuklanmoqda(fayllar.length > 1 ? `Rasm yuklanmoqda… (${i + 1}/${fayllar.length})` : 'Rasm yuklanmoqda…');
        const r = await adminApi.darslikRasmYukla(t.id, fayllar[i]);
        if (almashtir !== null) { blokOzgar(almashtir, { rasm: r.rasm }); break; }
        yangi.push({ k: yangiK(), tur: 'rasm', ...BOSH, rasm: r.rasm });
      }
    } catch (e) { xato(e, 'Rasmni yuklab bo‘lmadi'); } finally {
      if (yangi.length) qosh(yangi, joy);
      setYuklanmoqda('');
    }
  };

  // "Yo'l belgilari" bloklaridagi yangi raqamlar — katalogdan (oldindan ko'rish va tekshiruv uchun)
  const korinadigan = useMemo(() => (t ? bloklarga(t.bloklar) : []), [t]);
  useEffect(() => {
    const raqamlar = [...new Set(korinadigan.flatMap((b) => (b.tur === 'belgilar' ? b.raqamlar : [])))];
    const yangi = raqamlar.filter((r) => !(r in belgiKesh)).slice(0, 40);
    if (!yangi.length) return;
    const tm = setTimeout(() => {
      adminApi.darslikBelgilar(yangi)
        .then((r) => setBelgiKesh((k) => ({ ...k, ...Object.fromEntries(yangi.map((x) => [x, r.belgilar[x] ?? null])) })))
        .catch(() => {});
    }, 600);
    return () => clearTimeout(tm);
  }, [korinadigan, belgiKesh]);
  const belgilar = useMemo(
    () => Object.fromEntries(Object.entries(belgiKesh).filter(([, v]) => v)) as DarslikBelgilar,
    [belgiKesh],
  );

  useEffect(() => {
    if (!tahrirgaOt.current || !t) return;
    tahrirgaOt.current = false;
    const el = tahrirJoyi.current;
    const q = el?.closest('.db-content');
    if (!el || !q) return;
    const tepa = el.getBoundingClientRect().top - q.getBoundingClientRect().top;
    // Tahrirning boshi ko'rinib tursa — sahifa joyidan qimirlamaydi
    if (tepa < 0 || tepa > q.clientHeight * 0.5) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [t?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const saqla = async () => {
    if (!t || band) return;
    const bloklar = bloklarga(t.bloklar);
    if (!t.nom.trim()) { setErr('Dars nomini yozing'); return; }
    if (t.status === 'published' && !bloklar.length && !window.confirm('Darsda hali matn yo‘q. Baribir e’lon qilinsinmi?')) return;
    setErr(''); setOk(''); setBand(true);
    try {
      const { id, nom, tavsif, bobId, status, daraja, mavzuId, v } = t;
      const r = await adminApi.darslikDarsSaqla(id, { nom, tavsif, bobId, status, daraja, mavzuId, bloklar, v });
      tahrirgaOch(r.dars, r.belgilar);
      setOk(r.dars.status === 'published' ? 'Saqlandi — ilovada ko‘rinadi.' : 'Saqlandi (qoralama — ilovada hali ko‘rinmaydi).');
      yukla();
    } catch (e) { xato(e, 'Saqlab bo‘lmadi'); } finally { setBand(false); }
  };
  const darsOchir = async () => {
    if (!t || !window.confirm(`«${t.nom}» darsi o‘chirilsinmi? Rasmlari ham o‘chadi.`)) return;
    try {
      await adminApi.darslikDarsOchir(t.id);
      setT(null); setAsl('');
      setOk('Dars o‘chirildi.');
      yukla();
    } catch (e) { xato(e, 'O‘chirib bo‘lmadi'); }
  };

  // Ctrl+S — saqlash; saqlanmagan o'zgarish bilan sahifa yopilsa — brauzer ogohlantiradi
  const saqlaRef = useRef(saqla);
  saqlaRef.current = saqla;
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saqlaRef.current(); }
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);
  useEffect(() => {
    if (!ozgargan) return;
    const f = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, [ozgargan]);

  const darsSoni = (boblar || []).reduce((s, b) => s + b.darslar.length, 0);
  // Saqlangan holati "E'lon qilingan" bo'lsa — saytdagi o'qish sahifasiga havola (2026-12-10)
  const elonQilingan = !!t && (boblar || []).some((b) => b.darslar.some((d) => d.id === t.id && d.status === 'published'));
  const bobNom = t ? boblar?.find((b) => b.id === t.bobId)?.nom || '' : '';

  const qoshPaneli = (joy: number | null) => (
    <div className="dk-adm-qosh">
      <div className="dk-adm-qosh-yorliq">
        {joy === null ? 'Blok qo‘shish (oxiriga)' : `Blok qo‘shish (${joy + 1}-blokdan keyin)`}
      </div>
      {(Object.keys(TUR_NOMI) as DarslikBlokTuri[]).map((tur) => {
        const Ik = TUR_IKONKA[tur];
        return (
          <button key={tur} type="button" className="adm-btn sec" disabled={tur === 'rasm' && !!yuklanmoqda} onClick={() => turQosh(tur)}>
            <Ik size={15} /> {TUR_NOMI[tur]}
          </button>
        );
      })}
      {joy !== null && <button type="button" className="adm-btn sec" onClick={() => setQoshJoy(null)}><X size={15} /> Bekor</button>}
    </div>
  );

  return (
    <div className="db">
      <AppSidebar active="/darslik/boshqaruv" open={open} onClose={() => setOpen(false)} />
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
                  <span className="am-ic"><GraduationCap size={20} /></span>
                  <h1 className="adm-title">Darslik qo‘shish ({darsSoni} dars)</h1>
                </div>
              </div>
              <p className="xt-lead">
                Ilova va saytdagi <b>O‘rganish → Darslik</b> bo‘limi. Darslar boblarga bo‘linadi, dars matni bloklardan tuziladi:
                sarlavha, matn, rasm, eslatma, ro‘yxat va yo‘l belgilari (raqami yoziladi — rasmi «Yo‘l belgilari»
                katalogidan olinadi). <b>Qoralama</b> darsni faqat admin ko‘radi. Matn lotinda yoziladi — kirill yozuviga
                ilova o‘zi o‘giradi.
              </p>
              {err && <div className="adm-err">{err}</div>}
              {ok && <div className="adm-ok">{ok}</div>}

              <div className="sm-tuzilma dk-tuzilma">
                {/* ---------- Boblar va darslar ---------- */}
                <div className="sm-royxat">
                  <div className="sm-test-qosh">
                    <input className="adm-inp" style={{ flex: '1 1 0', minWidth: 0, width: 'auto' }} placeholder="Yangi bob nomi" value={yangiBob} maxLength={200}
                      onChange={(e) => setYangiBob(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); bobQosh(); } }} />
                    <button type="button" className="adm-btn sec" disabled={!yangiBob.trim()} onClick={bobQosh}><Plus size={15} /> Bob</button>
                  </div>
                  {boblar === null && <div className="adm-empty">Yuklanmoqda…</div>}
                  {boblar && boblar.length === 0 && (
                    <div className="adm-empty">Hali bob yo‘q. Avval bob qo‘shing, masalan: «Umumiy qoidalar».</div>
                  )}
                  {(boblar || []).map((b, bi) => (
                    <div key={b.id} className="dk-adm-bob">
                      <div className="dk-adm-bob-bosh">
                        <b>{bi + 1}. {b.nom}</b>
                        <button type="button" className="dk-adm-kichik" title="Yuqoriga" disabled={bi === 0} onClick={() => bobniSiljit(bi, -1)}><ChevronUp size={15} /></button>
                        <button type="button" className="dk-adm-kichik" title="Pastga" disabled={bi === boblar!.length - 1} onClick={() => bobniSiljit(bi, 1)}><ChevronDown size={15} /></button>
                        <button type="button" className="dk-adm-kichik" title="Nomini o‘zgartirish" onClick={() => bobNomi(b)}><Pencil size={14} /></button>
                        {b.darslar.length === 0 && (
                          <button type="button" className="dk-adm-kichik xavf" title="Bobni o‘chirish" onClick={() => bobOchir(b)}><Trash2 size={14} /></button>
                        )}
                      </div>
                      {b.darslar.length === 0 && <div className="dk-adm-bosh-dars">Bu bobda hali dars yo‘q</div>}
                      {b.darslar.map((d, di) => (
                        <div key={d.id} className="dk-adm-dars">
                          <button type="button" className={'sm-qator' + (t?.id === d.id ? ' on' : '')} onClick={() => darsniOch(d.id)}>
                            <b>{di + 1}. {d.nom}</b>
                            <span>
                              <i className={'dk-holat ' + (d.status === 'published' ? 'e' : 'q')}>{d.status === 'published' ? 'E’lon qilingan' : 'Qoralama'}</i>
                              {' '}{d.blokSoni ?? 0} blok{d.daraja > 0 ? ` · ${DARAJA_QISQA[d.daraja]}` : ''}
                            </span>
                          </button>
                          <div className="dk-adm-dars-tugma">
                            <button type="button" className="dk-adm-kichik" title="Yuqoriga" disabled={di === 0} onClick={() => darsniSiljit(bi, di, -1)}><ChevronUp size={14} /></button>
                            <button type="button" className="dk-adm-kichik" title="Pastga" disabled={di === b.darslar.length - 1} onClick={() => darsniSiljit(bi, di, 1)}><ChevronDown size={14} /></button>
                          </div>
                        </div>
                      ))}
                      <button type="button" className="adm-btn sec dk-adm-yangi-dars" onClick={() => darsQosh(b.id)}><Plus size={14} /> Dars qo‘shish</button>
                    </div>
                  ))}
                </div>

                {/* ---------- Dars tahriri ---------- */}
                {!t ? (
                  <div className="adm-empty">Chapdan darsni tanlang yoki bobga yangi dars qo‘shing.</div>
                ) : (
                  <div ref={tahrirJoyi} className={'dk-adm-joy' + (korinish ? '' : ' yolgiz')}>
                    <div className="sm-tahrir">
                      <label className="sm-maydon">Dars nomi
                        <input className="adm-inp" value={t.nom} maxLength={200} onChange={(e) => ozgar({ nom: e.target.value })} />
                      </label>
                      <label className="sm-maydon">Qisqa tavsif (ro‘yxatda nom ostida ko‘rinadi)
                        <input className="adm-inp" value={t.tavsif} maxLength={500} onChange={(e) => ozgar({ tavsif: e.target.value })} />
                      </label>
                      <div className="dk-adm-qator3">
                        <label className="sm-maydon">Bob
                          <select className="adm-inp adm-sel" value={t.bobId} onChange={(e) => ozgar({ bobId: Number(e.target.value) })}>
                            {(boblar || []).map((b, i) => <option key={b.id} value={b.id}>{i + 1}. {b.nom}</option>)}
                          </select>
                        </label>
                        <label className="sm-maydon">Holati
                          <select className="adm-inp adm-sel" value={t.status} onChange={(e) => ozgar({ status: e.target.value as Tahrir['status'] })}>
                            <option value="draft">Qoralama (faqat admin)</option>
                            <option value="published">E’lon qilingan</option>
                          </select>
                        </label>
                        <label className="sm-maydon">Kimga ochiq
                          <select className="adm-inp adm-sel" value={t.daraja} onChange={(e) => ozgar({ daraja: Number(e.target.value) })}>
                            {DARAJA_NOMI.map((n, i) => <option key={i} value={i}>{n}</option>)}
                          </select>
                        </label>
                      </div>
                      <label className="sm-maydon">Dars oxiridagi test (savollar bankidagi mavzu)
                        <select className="adm-inp adm-sel" value={t.mavzuId ?? ''} onChange={(e) => ozgar({ mavzuId: e.target.value ? Number(e.target.value) : null })}>
                          <option value="">— Test yo‘q —</option>
                          {mavzular.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
                        </select>
                      </label>
                      {t.daraja > 0 && (
                        <div className="dk-adm-izoh">Tarifi yetmagan foydalanuvchi darsning dastlabki 2 blokini ko‘radi, so‘ng tarif taklifi chiqadi.</div>
                      )}

                      <div className="sm-bolim">Dars matni ({t.bloklar.length} blok)</div>
                      <input ref={rasmInput} type="file" accept="image/*" multiple hidden
                        onChange={(e) => rasmlarTanlandi(Array.from(e.target.files || []))} />
                      {t.bloklar.length === 0 && <div className="dk-adm-izoh">Pastdagi tugmalar bilan blok qo‘shing: avval sarlavha yoki matn.</div>}
                      {t.bloklar.map((b, i) => {
                        const Ik = TUR_IKONKA[b.tur];
                        const raqamlar = b.tur === 'belgilar'
                          ? [...new Set(b.matn.split(/[\s,;]+/).map((s) => s.trim().replace(/\.$/, '')).filter(Boolean))]
                          : [];
                        return (
                          <div key={b.k}>
                            <div className="dk-adm-blok">
                              <div className="dk-adm-blok-bosh">
                                <span className="dk-tur"><Ik size={15} /> {i + 1}. {TUR_NOMI[b.tur]}</span>
                                <button type="button" className="dk-adm-kichik" title="Shu blokdan keyin yangi blok" onClick={() => setQoshJoy(qoshJoy === i ? null : i)}><Plus size={14} /></button>
                                <button type="button" className="dk-adm-kichik" title="Yuqoriga" disabled={i === 0} onClick={() => blokSiljit(i, -1)}><ChevronUp size={15} /></button>
                                <button type="button" className="dk-adm-kichik" title="Pastga" disabled={i === t.bloklar.length - 1} onClick={() => blokSiljit(i, 1)}><ChevronDown size={15} /></button>
                                <button type="button" className="dk-adm-kichik xavf" title="Blokni o‘chirish" onClick={() => blokOchir(b.k)}><X size={15} /></button>
                              </div>

                              {b.tur === 'sarlavha' && (
                                <input className="adm-inp" placeholder="Sarlavha, masalan: Chorrahada kim birinchi o‘tadi" value={b.matn} maxLength={300}
                                  onChange={(e) => blokOzgar(b.k, { matn: e.target.value })} />
                              )}
                              {(b.tur === 'matn' || b.tur === 'eslatma') && (
                                <>
                                  {b.tur === 'eslatma' && (
                                    <select className="adm-inp adm-sel" value={b.turi} onChange={(e) => blokOzgar(b.k, { turi: e.target.value as TahrirBlok['turi'] })}>
                                      <option value="diqqat">Diqqat! (qizil — xavfli holat)</option>
                                      <option value="eslab">Eslab qoling (yashil — qoida, maslahat)</option>
                                    </select>
                                  )}
                                  <textarea className="adm-inp adm-ta" value={b.matn} maxLength={b.tur === 'matn' ? 20000 : 5000}
                                    rows={Math.min(18, Math.max(3, b.matn.split('\n').length + 1))}
                                    placeholder={b.tur === 'matn' ? 'Matn. **qalin** — qalin yozuv; bo‘sh qator — yangi xatboshi' : 'Eslatma matni'}
                                    onChange={(e) => blokOzgar(b.k, { matn: e.target.value })} />
                                </>
                              )}
                              {b.tur === 'royxat' && (
                                <>
                                  <label className="dk-adm-checkbox">
                                    <input type="checkbox" checked={b.raqamli} onChange={(e) => blokOzgar(b.k, { raqamli: e.target.checked })} />
                                    Raqamlangan (1, 2, 3…)
                                  </label>
                                  <textarea className="adm-inp adm-ta" value={b.matn} rows={Math.min(14, Math.max(3, b.matn.split('\n').length + 1))}
                                    placeholder={'Har band yangi qatorda:\nbirinchi band\nikkinchi band'} onChange={(e) => blokOzgar(b.k, { matn: e.target.value })} />
                                </>
                              )}
                              {b.tur === 'belgilar' && (
                                <>
                                  <input className="adm-inp" placeholder="Belgi raqamlari: 2.1, 2.4, 3.1" value={b.matn}
                                    onChange={(e) => blokOzgar(b.k, { matn: e.target.value })} />
                                  {/* Rasm va nom shu yerda doim ko'rinadi — "Ilovada qanday ko'rinadi" oynasini ochish shart emas
                                      (2026-12-10: tor ekranda oyna yopiq turadi, admin belgilarni ko'rmay qolardi) */}
                                  {raqamlar.length > 0 && (
                                    <div className="dk-adm-belgi-qator">
                                      {raqamlar.map((r) => {
                                        const s = belgiKesh[r];
                                        return (
                                          <div key={r} className={'dk-adm-belgi' + (s === null ? ' yoq' : s === undefined ? ' kut' : '')}>
                                            <span className="dk-adm-belgi-rasm">
                                              {s?.rasm ? <img src={mediaUrl(s.rasm)} alt="" loading="lazy" decoding="async" /> : <span>{s === null ? '?' : '…'}</span>}
                                            </span>
                                            <span className="dk-adm-belgi-matn">
                                              <b>{r}</b>
                                              <small>{s ? s.nom : s === null ? 'Katalogda topilmadi — ilovada ko‘rinmaydi' : 'Tekshirilmoqda…'}</small>
                                            </span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                  <div className="dk-adm-izoh">Rasm va nomi «Yo‘l belgilari» katalogidan olinadi. Katalogda yo‘q raqam ilovada ko‘rinmaydi.</div>
                                </>
                              )}
                              {b.tur === 'rasm' && (
                                <div className="dk-adm-blok-rasm">
                                  {b.rasm ? <img src={darslikRasmUrl(b.rasm)} alt="" /> : null}
                                  <div>
                                    <input className="adm-inp" placeholder="Rasm ostidagi izoh (ixtiyoriy)" value={b.izoh} maxLength={500}
                                      onChange={(e) => blokOzgar(b.k, { izoh: e.target.value })} />
                                    <button type="button" className="adm-btn sec" style={{ justifySelf: 'start' }} disabled={!!yuklanmoqda}
                                      onClick={() => { rasmMaqsad.current = { joy: null, almashtir: b.k }; rasmInput.current?.click(); }}>
                                      <Upload size={15} /> Almashtirish
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                            {qoshJoy === i && <div style={{ marginTop: 8 }}>{qoshPaneli(i)}</div>}
                          </div>
                        );
                      })}
                      {qoshJoy === null && qoshPaneli(null)}
                      {yuklanmoqda && <div className="dk-adm-izoh"><Loader2 size={13} className="sv-aylan" /> {yuklanmoqda}</div>}

                      <div className="sm-saqla">
                        <button type="button" className="adm-btn primary" disabled={band} onClick={saqla} title="Ctrl+S">
                          <Save size={16} /> {band ? 'Saqlanmoqda…' : 'Saqlash'}
                        </button>
                        <button type="button" className="adm-btn sec" onClick={() => setKorinish((k) => !k)}>
                          {korinish ? <><EyeOff size={16} /> Ko‘rinishni yashirish</> : <><Eye size={16} /> Ilovada qanday ko‘rinadi</>}
                        </button>
                        {elonQilingan && (
                          <a className="adm-btn sec" href={'/darslik/' + t.id} target="_blank" rel="noopener noreferrer"
                            title="Saytdagi Darslik sahifasida yangi oynada ochiladi (saqlangan holati)">
                            <ExternalLink size={16} /> Saytda ko‘rish
                          </a>
                        )}
                        <button type="button" className="adm-btn sec xavf" onClick={darsOchir}><Trash2 size={16} /> Darsni o‘chirish</button>
                        {ozgargan && <span className="dk-adm-saqlanmagan">Saqlanmagan o‘zgarishlar bor</span>}
                      </div>
                    </div>

                    {korinish && (
                      <div className="dk-telefon">
                        <div className="dk-telefon-yorliq">
                          <span>Ilovada shunday ko‘rinadi</span>
                          <button type="button" onClick={() => setKorinish(false)} aria-label="Ko‘rinishni yopish" title="Yopish"><X size={16} /></button>
                        </div>
                        <article className="dk-dars">
                          {bobNom && <div className="dk-bob-nom">{bobNom}</div>}
                          <h1 className="dk-nom">{t.nom || 'Dars nomi'}</h1>
                          {t.tavsif && <p className="dk-tavsif">{t.tavsif}</p>}
                          {korinadigan.length === 0
                            ? <div className="adm-empty" style={{ padding: 24 }}>Dars matni hali yo‘q</div>
                            : <DarslikBloklar bloklar={korinadigan} belgilar={belgilar} admin />}
                        </article>
                      </div>
                    )}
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
