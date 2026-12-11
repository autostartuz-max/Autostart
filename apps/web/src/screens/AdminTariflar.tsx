import { useEffect, useMemo, useState } from 'react';
import { Menu, BadgeCheck, Plus, Trash2, Save, RotateCcw, Search, Users, X, GraduationCap, Copy } from 'lucide-react';
import {
  adminApi, hasAdmin, canManageQuestions, ensureAdminAuto, clearAdmin,
  type IlovaMatnlar, type ObunaQator, type TarifSorovQator, type KutilayotganQator, type UstozQator, type UstozArizaQator,
  type TolovQator, type TolovSozlamaHolati,
} from '../api';
import AppSidebar from '../components/AppSidebar';
import AdminLogin from './AdminLogin';
import {
  TARIFLAR_ZAXIRA, TARIF_NOMI, narxMatn, sanaMatn, tarifToldir, variantNarx, variantNomi, type Tarif, type TarifKod,
} from '../tarif/holat';
import { TarifLogo, TaqiqBelgisi } from '../tarif/Logolar';
import '../dashboard.css';
import './adminTarif.css';

type Bolim = 'sorovlar' | 'tolovlar' | 'yoqish' | 'obunalar' | 'ustozlar' | 'xabarnoma' | 'matnlar';
const BOLIMLAR: { id: Bolim; nom: string }[] = [
  { id: 'sorovlar', nom: 'So‘rovlar' },
  { id: 'tolovlar', nom: 'Onlayn to‘lovlar' },
  { id: 'yoqish', nom: 'Tarif yoqish' },
  { id: 'obunalar', nom: 'Obunalar' },
  { id: 'ustozlar', nom: 'Ustozlar (bepul Premium)' },
  { id: 'xabarnoma', nom: 'Xabarnoma (push)' },
  { id: 'matnlar', nom: 'Ilova matnlari' },
];
/** Xabarnoma andozalari (2026-11-30, @Hisobchi: chegirmalar va yangi testlar) — admin tahrirlab yuboradi */
const ANDOZALAR = [
  { nom: 'Chegirma', sarlavha: 'Tariflarga chegirma!', matn: 'Bugun Premium tarifiga maxsus chegirma — imkoniyatni boy bermang.', link: '/tariflar' },
  { nom: 'Yangi testlar', sarlavha: 'Yangi testlar qo‘shildi', matn: 'Ilovaga yangi savollar qo‘shildi — hoziroq yechib ko‘ring!', link: '/shablon' },
];
const LINKLAR = [
  { link: '', nom: 'Bosh sahifa' },
  { link: '/tariflar', nom: 'Tariflar' },
  { link: '/shablon', nom: 'Shablon testlar' },
  { link: '/oktagon', nom: 'Bellashuv' },
];
const raqamKorinish = (p: string) => p.replace(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/, '+998 $1 $2 $3 $4');
const HOLAT_NOMI: Record<string, string> = { yangi: 'Yangi', bajarildi: 'Yoqildi', bekor: 'Bekor qilindi' };
/* Onlayn to'lov (Payme / Click, 2026-12-11): buyurtma va tranzaksiya holatlari */
const TIZIM_NOMI: Record<string, string> = { payme: 'Payme', click: 'Click' };
const TR_HOLAT: Record<number, string> = { 1: 'jarayonda', 2: 'o‘tkazildi', [-1]: 'o‘tmadi', [-2]: 'pul qaytarildi' };
function tolovHolati(t: TolovQator): { nom: string; cls: string } {
  if (t.holat === 'tolandi') return { nom: 'To‘landi', cls: 'bajarildi' };
  if (t.holat === 'qaytarildi') return { nom: 'Qaytarildi', cls: 'bekor' };
  if (t.holat === 'bekor') return { nom: 'Bekor', cls: 'bekor' };
  const oxirgi = t.tranzaksiyalar[t.tranzaksiyalar.length - 1];
  return oxirgi?.holat === 1 ? { nom: 'To‘lanmoqda', cls: '' } : { nom: 'To‘lanmagan', cls: 'bekor' };
}
const vaqt = (s: string) => new Date(s).toLocaleString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const shaxs = (u: { firstName: string; phone: string | null; email: string | null } | null, id: number) =>
  u ? <><b>{u.firstName || 'Nomsiz'}</b><small>ID {id}{u.phone ? ' · ' + u.phone : ''}{u.email ? ' · ' + u.email : ''}</small></> : <><b>O‘chirilgan</b><small>ID {id}</small></>;

type Tanlov = { id: number; nom: string };

/** To'lov kabinetiga yoziladigan manzil — nusxalash tugmasi bilan */
function Manzil({ url }: { url: string }) {
  const [ok, setOk] = useState(false);
  const nusxa = () => navigator.clipboard?.writeText(url).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); }).catch(() => { /* bufer ishlamadi */ });
  return (
    <div className="atf-manzil">
      <code>{url}</code>
      <button type="button" className="adm-mini" onClick={nusxa} aria-label="Nusxalash"><Copy size={13} /> {ok ? 'Nusxalandi' : 'Nusxa'}</button>
    </div>
  );
}

/** Foydalanuvchi qidiruvi (ism, telefon, pochta) — tanlanganda onTanla */
function FoydalanuvchiQidiruv({ onTanla, placeholder, chiqarib }: { onTanla: (u: Tanlov) => void; placeholder: string; chiqarib?: number[] }) {
  const [q, setQ] = useState('');
  const [natija, setNatija] = useState<{ id: number; firstName: string; phone: string | null; email: string | null }[]>([]);
  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) { setNatija([]); return; }
    // Tarif bo'limining o'z qidiruvi — Admin ham ishlata oladi (avval /admin/users edi, u faqat Owner'ga ochiq)
    const t = setTimeout(() => {
      adminApi.tarifFoydalanuvchilar(s).then((r) => setNatija(r.users || [])).catch(() => setNatija([]));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const korin = natija.filter((u) => !chiqarib?.includes(u.id));
  return (
    <>
      <div className="atf-qidiruv">
        <Search size={16} />
        <input className="adm-inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} />
      </div>
      {korin.length > 0 && (
        <div className="atf-topilgan">
          {korin.map((u) => (
            <button key={u.id} onClick={() => { onTanla({ id: u.id, nom: u.firstName || 'ID ' + u.id }); setQ(''); setNatija([]); }}>
              <b>{u.firstName || 'Nomsiz'}</b>
              <small>ID {u.id}{u.phone ? ' · ' + u.phone : ''}{u.email ? ' · ' + u.email : ''}</small>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/**
 * Tariflar boshqaruvi (Owner va Admin; faqat saytda). To'lov qo'lda: foydalanuvchi ilova/saytda
 * "Sotib olish"ni bosadi → so'rov shu yerga tushadi (va Telegramga xabar) → call-markaz to'lovni
 * qabul qiladi → admin "Yoqish"ni bosadi. Ilova matnlari: bayram tabriklari, xavfsizlik eslatmalari,
 * tarif reklamasi va "kun o'tkazib yubordingiz" xabari.
 */
export default function AdminTariflar() {
  const [open, setOpen] = useState(false);
  const [authed, setAuthed] = useState(() => canManageQuestions() || hasAdmin());
  const [bolim, setBolim] = useState<Bolim>('sorovlar');
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [tariflar, setTariflar] = useState<Tarif[]>(TARIFLAR_ZAXIRA);
  const [sorovlar, setSorovlar] = useState<TarifSorovQator[]>([]);
  const [obunalar, setObunalar] = useState<ObunaQator[]>([]);
  const [faol, setFaol] = useState<Record<string, number>>({});
  const [band, setBand] = useState(false);
  const [faqatYangi, setFaqatYangi] = useState(true);
  // Do'st hali ro'yxatdan o'tmagan — kutilayotgan obunalar; ustozlar (bepul doimiy Premium)
  const [kutilayotgan, setKutilayotgan] = useState<KutilayotganQator[]>([]);
  // Onlayn to'lovlar va sozlama holati (kalitlarning o'zi kelmaydi)
  const [tolovlar, setTolovlar] = useState<TolovQator[]>([]);
  const [tolovSozlama, setTolovSozlama] = useState<TolovSozlamaHolati | null>(null);
  const [ustozlar, setUstozlar] = useState<UstozQator[]>([]);
  // "Ustozlar sahifasi" (2026-12-10 gacha "Ustoz bo'lish") arizalari — ilovadan (2026-12-04, Avtomaktab)
  const [arizalar, setArizalar] = useState<UstozArizaQator[]>([]);
  const kutilayotganAriza = arizalar.filter((a) => a.holat === 'kutilmoqda').length;
  const [ustozRaqam, setUstozRaqam] = useState('');
  const [ustozIsm, setUstozIsm] = useState('');
  // Push-xabarnoma
  const [push, setPush] = useState<{ sozlangan: boolean; qurilmalar: number; odamlar: number } | null>(null);
  const [xSarlavha, setXSarlavha] = useState('');
  const [xMatn, setXMatn] = useState('');
  const [xLink, setXLink] = useState('');
  const [xKimga, setXKimga] = useState<'hamma' | 'tarifsiz' | 'tarifli'>('hamma');

  // Tarif yoqish formasi
  const [tanlangan, setTanlangan] = useState<Tanlov | null>(null);
  const [tarifKod, setTarifKod] = useState<TarifKod>('standart');
  const [oy, setOy] = useState(1);
  const [narx, setNarx] = useState(59000);
  const [izoh, setIzoh] = useState('');
  // Do'stlar tarifi (Premium): to'lovchidan tashqari do'stlar; so'rovdan ochilgan bo'lsa — uning id si
  const [dostlar, setDostlar] = useState(false);
  const [dostRoyxat, setDostRoyxat] = useState<Tanlov[]>([]);
  const [formSorovId, setFormSorovId] = useState<number | null>(null);

  // Ilova matnlari
  const [matnlar, setMatnlar] = useState<IlovaMatnlar | null>(null);
  const [aslMatn, setAslMatn] = useState('');
  const [standart, setStandart] = useState<IlovaMatnlar | null>(null);

  const xato = (e: any, nom: string) => {
    if (e?.status === 401) { clearAdmin(); setAuthed(false); setErr('Sessiya tugagan. Qaytadan kiring.'); }
    else if (e?.status === 403) setErr('Bu bo‘lim faqat Admin va Owner uchun.');
    else setErr(e?.message || nom);
  };
  const xabar = (m: string) => { setOk(m); setTimeout(() => setOk(''), 3500); };

  const yukla = () => {
    adminApi.tarif()
      .then((r) => {
        setTariflar((r.tariflar?.length ? r.tariflar : TARIFLAR_ZAXIRA).map(tarifToldir)); setSorovlar(r.sorovlar || []);
        setObunalar(r.obunalar || []); setFaol(r.faol || {}); setKutilayotgan(r.kutilayotgan || []);
        setTolovlar(r.tolovlar || []); setTolovSozlama(r.tolovSozlama || null);
      })
      .catch((e) => xato(e, 'Ma’lumotni yuklab bo‘lmadi'));
    adminApi.ustozlar().then((r) => setUstozlar(r.ustozlar || [])).catch(() => { /* eski server */ });
    adminApi.ustozArizalar().then((r) => setArizalar(r.list || [])).catch(() => { /* eski server */ });
    adminApi.xabarnomaHolat().then(setPush).catch(() => { /* eski server */ });
  };
  const xabarnomaYubor = async () => {
    const kimgaNom = xKimga === 'hamma' ? 'hammaga' : xKimga === 'tarifsiz' ? 'tarifsizlarga' : 'tarifi borlarga';
    if (!window.confirm(`Xabarnoma ${kimgaNom} yuborilsinmi?\n\n${xSarlavha}\n${xMatn}`)) return;
    setBand(true); setErr('');
    try {
      const r = await adminApi.xabarnomaYubor({ sarlavha: xSarlavha, matn: xMatn, link: xLink || undefined, kimga: xKimga });
      xabar(`Yuborildi: ${r.yuborildi} ta qurilma` + (r.xato ? `, xato: ${r.xato}` : '') + (r.ochirildi ? `, eskirgan token o‘chirildi: ${r.ochirildi}` : ''));
      yukla();
    } catch (e) { xato(e, 'Yuborib bo‘lmadi'); }
    setBand(false);
  };
  const ustozQosh = async () => {
    if (!ustozRaqam.trim()) return;
    setBand(true); setErr('');
    try {
      await adminApi.ustozQosh(ustozRaqam, ustozIsm);
      setUstozRaqam(''); setUstozIsm('');
      xabar('Ustoz qo‘shildi — shu raqamli foydalanuvchiga Premium bepul va muddatsiz ochildi');
      yukla();
    } catch (e) { xato(e, 'Qo‘shib bo‘lmadi'); }
    setBand(false);
  };
  const arizaHal = async (a: UstozArizaQator, holat: 'tasdiqlandi' | 'rad') => {
    const savol = holat === 'tasdiqlandi'
      ? `${a.ism} (${a.maktab}) ustoz sifatida tasdiqlansinmi?

Raqami ustozlar ro‘yxatiga qo‘shiladi: guruh ochadi va Premium bepul ochiladi.`
      : a.holat === 'tasdiqlandi'
        ? `${a.ism} — tasdiqlangan ustoz. Rad etilsinmi? U o‘quvchilar qidiruvidan chiqadi.`
        : `${a.ism} arizasi rad etilsinmi?`;
    if (!window.confirm(savol)) return;
    setBand(true); setErr('');
    try {
      await adminApi.ustozArizaHolat(a.id, holat);
      xabar(holat === 'tasdiqlandi' ? 'Tasdiqlandi — ustozga xabar yuborildi' : 'Ariza rad etildi');
      yukla();
    } catch (e) { xato(e, 'Bajarib bo‘lmadi'); }
    setBand(false);
  };
  const ustozOchir = async (u: UstozQator) => {
    if (!window.confirm(`${u.ism || raqamKorinish(u.phone)} — bepul Premium olib tashlansinmi?`)) return;
    try { await adminApi.ustozOchir(u.id); yukla(); } catch (e) { xato(e, 'O‘chirib bo‘lmadi'); }
  };
  const kutilayotganOchir = async (k: KutilayotganQator) => {
    if (!window.confirm(`${raqamKorinish(k.phone)} uchun kutilayotgan ${TARIF_NOMI[k.tarif] || k.tarif} obunasi bekor qilinsinmi?`)) return;
    try { await adminApi.kutilayotganOchir(k.id); yukla(); } catch (e) { xato(e, 'Bekor qilib bo‘lmadi'); }
  };
  const matnYukla = () => {
    adminApi.ilovaMatnlar()
      .then((r) => { setMatnlar(r.matnlar); setAslMatn(JSON.stringify(r.matnlar)); setStandart(r.standart); })
      .catch((e) => xato(e, 'Matnlarni yuklab bo‘lmadi'));
  };
  useEffect(() => {
    if (!authed) ensureAdminAuto().then((r) => r && setAuthed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (authed) { yukla(); matnYukla(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

  const formTarif = tariflar.find((x) => x.kod === tarifKod);
  const formDost = dostlar && !!formTarif?.dostlar;
  // Tarif, muddat yoki do'stlar o'zgarganda — standart summa (1 oy, 3 oy chegirmali, do'stlar)
  useEffect(() => {
    if (formTarif) setNarx(variantNarx(formTarif, oy, formDost));
  }, [formTarif, oy, formDost]);
  // Do'stlar tarifi bo'lmagan tarifga o'tilsa — do'stlar ro'yxati tozalanadi
  useEffect(() => { if (!formTarif?.dostlar) { setDostlar(false); setDostRoyxat([]); } }, [formTarif]);

  const yoq = async (d: Parameters<typeof adminApi.tarifYoq>[0], nom: string) => {
    if (band) return;
    setBand(true); setErr('');
    try {
      const ob = await adminApi.tarifYoq(d);
      xabar(`${nom}: ${TARIF_NOMI[d.tarif]} tarifi yoqildi — ${sanaMatn(ob.tugaydi)} gacha` + (ob.dostlarSoni ? ` (+${ob.dostlarSoni} do‘st)` : '')
        + (ob.kutilmoqda?.length ? `; ${ob.kutilmoqda.length} ta do‘st ro‘yxatdan o‘tganda yoqiladi` : ''));
      yukla();
      return true;
    } catch (e) { xato(e, 'Tarifni yoqib bo‘lmadi'); return false; }
    finally { setBand(false); }
  };

  const sorovniYoq = (s: TarifSorovQator) => {
    const t = tariflar.find((x) => x.kod === s.tarif);
    const nom = s.user?.firstName || 'ID ' + s.userId;
    // Do'stlar tarifi, raqamlar ilovada yozilgan (2026-11-30): server so'rovdagi raqamlarni o'zi ishlatadi —
    // ro'yxatdan o'tganlarga darhol, o'tmaganlarga kirganda yoqiladi. Tasdiqlash yetarli.
    if (s.dostlar && t?.dostlar && s.dostlar2?.length) {
      const oyS = s.oy || 1;
      const kimlar = s.dostlar2.map((d) => `${raqamKorinish(d.phone)} — ${d.user ? d.user.firstName + ' (ID ' + d.user.id + ')' : 'ro‘yxatdan o‘tmagan, kirganda yoqiladi'}`).join('\n');
      if (!window.confirm(`${nom} uchun ${variantNomi(t, oyS, true)} yoqilsinmi?\nTo‘lov (${narxMatn(variantNarx(t, oyS, true))}) qabul qilinganiga ishonch hosil qiling.\n\nDo‘stlar:\n${kimlar}`)) return;
      yoq({ userId: s.userId, tarif: s.tarif, oy: oyS, sorovId: s.id, dostlar: true }, nom);
      return;
    }
    // Do'stlar tarifi, raqam yozilmagan: avval do'stlarni qo'shish kerak — forma shu so'rov bilan to'ldirib ochiladi
    if (s.dostlar && t?.dostlar) {
      setTanlangan({ id: s.userId, nom });
      setTarifKod(s.tarif);
      setOy(s.oy || 1);
      setDostlar(true);
      setDostRoyxat([]);
      setFormSorovId(s.id);
      setBolim('yoqish');
      return;
    }
    const oySorov = s.oy || 1;
    const summa = t ? variantNarx(t, oySorov) : 0;
    if (!window.confirm(`${nom} uchun ${t ? variantNomi(t, oySorov) : TARIF_NOMI[s.tarif]} tarifi yoqilsinmi?\nTo‘lov (${narxMatn(summa)}) qabul qilinganiga ishonch hosil qiling.`)) return;
    yoq({ userId: s.userId, tarif: s.tarif, oy: oySorov, sorovId: s.id }, nom);
  };
  const sorovHolat = async (s: TarifSorovQator, holat: 'yangi' | 'bekor') => {
    try { await adminApi.sorovHolat(s.id, holat); yukla(); } catch (e) { xato(e, 'Holatni o‘zgartirib bo‘lmadi'); }
  };
  const obunaBekor = async (o: ObunaQator) => {
    if (!window.confirm(`${o.user?.firstName || 'ID ' + o.userId}: ${TARIF_NOMI[o.tarif]} obunasi hoziroq to‘xtatilsinmi?`)) return;
    try { await adminApi.obunaBekor(o.id); xabar('Obuna to‘xtatildi'); yukla(); } catch (e) { xato(e, 'To‘xtatib bo‘lmadi'); }
  };
  const qolda = async () => {
    if (!tanlangan) return setErr('Avval foydalanuvchini tanlang');
    const kimlar = formDost && dostRoyxat.length ? `\nDo‘stlar: ${dostRoyxat.map((d) => d.nom).join(', ')}` : '';
    const nomi = formTarif ? variantNomi(formTarif, oy, formDost) : TARIF_NOMI[tarifKod] + `, ${oy} oy`;
    if (!window.confirm(`${tanlangan.nom} uchun ${nomi} yoqilsinmi?\nSumma: ${narxMatn(narx)}${kimlar}`)) return;
    const r = await yoq({
      userId: tanlangan.id, tarif: tarifKod, oy, narx, izoh,
      ...(formSorovId ? { sorovId: formSorovId } : {}),
      ...(formDost ? { dostlar: true, dostlarId: dostRoyxat.map((d) => d.id) } : {}),
    }, tanlangan.nom);
    if (r) { setTanlangan(null); setIzoh(''); setDostlar(false); setDostRoyxat([]); setFormSorovId(null); }
  };

  const korinadiganSorov = useMemo(() => (faqatYangi ? sorovlar.filter((s) => s.holat === 'yangi') : sorovlar), [sorovlar, faqatYangi]);
  const yangiSoni = sorovlar.filter((s) => s.holat === 'yangi').length;
  const hozir = Date.now();

  // Matnlar tahriri
  const ozgardi = !!matnlar && JSON.stringify(matnlar) !== aslMatn;
  const m = (o: Partial<IlovaMatnlar>) => matnlar && setMatnlar({ ...matnlar, ...o });
  const matnSaqla = async () => {
    if (!matnlar) return;
    setBand(true); setErr('');
    try {
      const r = await adminApi.ilovaMatnlarSaqla(matnlar);
      setMatnlar(r.matnlar); setAslMatn(JSON.stringify(r.matnlar));
      xabar('Saqlandi. Ilova va saytda bir daqiqa ichida yangilanadi.');
    } catch (e) { xato(e, 'Saqlab bo‘lmadi'); }
    setBand(false);
  };

  return (
    <div className="db">
      <AppSidebar active="/tariflar/boshqaruv" open={open} onClose={() => setOpen(false)} />
      <div className="db-main">
        <header className="db-top">
          <button className="db-burger" onClick={() => setOpen(true)}><Menu size={22} /></button>
        </header>
        <div className="db-content">
          {err && <div className="adm-err">{err}</div>}
          {ok && <div className="am-ok">{ok}</div>}
          {!authed ? (
            <AdminLogin onLogin={() => setAuthed(true)} />
          ) : (
            <>
              <div className="adm-head">
                <div className="adm-head-l">
                  <span className="am-ic"><BadgeCheck size={20} /></span>
                  <h1 className="adm-title">Tariflar</h1>
                  {yangiSoni > 0 && <span className="adm-badge owner">{yangiSoni} ta yangi so‘rov</span>}
                </div>
              </div>
              <p className="atf-izoh">
                Onlayn to‘lovda (Payme / Click — “Onlayn to‘lovlar” bo‘limi) tarif to‘lov tasdiqlanishi bilan avtomatik yoqiladi.
                Call-markaz orqali: foydalanuvchi so‘rov qoldiradi, call-markaz to‘lovni qabul qiladi, siz bu yerda tarifni yoqasiz.
                Faol tarif bo‘lsa, yangi muddat uning oxiridan qo‘shiladi.
              </p>

              <div className="atf-statlar">
                {tariflar.map((t) => (
                  <div key={t.kod} className="atf-stat">
                    <TarifLogo kod={t.kod} size={38} />
                    <div><b>{faol[t.kod] || 0}</b><span>{t.nom} — faol</span></div>
                  </div>
                ))}
              </div>

              <div className="atf-tablar">
                {BOLIMLAR.map((b) => (
                  <button key={b.id} className={bolim === b.id ? 'faol' : ''} onClick={() => setBolim(b.id)}>
                    {b.nom}{b.id === 'sorovlar' && yangiSoni > 0 ? ` (${yangiSoni})` : ''}
                    {b.id === 'ustozlar' && kutilayotganAriza > 0 ? ` (${kutilayotganAriza} ariza)` : ''}
                  </button>
                ))}
              </div>

              {bolim === 'sorovlar' && (
                <div className="atf-karta">
                  <label className="atf-filtr">
                    <input type="checkbox" checked={faqatYangi} onChange={(e) => setFaqatYangi(e.target.checked)} /> Faqat yangilari
                  </label>
                  {korinadiganSorov.length === 0 ? (
                    <div className="adm-empty">{faqatYangi ? 'Yangi so‘rov yo‘q' : 'So‘rovlar hali yo‘q'}</div>
                  ) : (
                    <div className="atf-jadval-joy">
                      <table className="atf-jadval">
                        <thead><tr><th>Foydalanuvchi</th><th>Tarif</th><th>Sana</th><th>Holat</th><th /></tr></thead>
                        <tbody>
                          {korinadiganSorov.map((s) => {
                            const st = tariflar.find((x) => x.kod === s.tarif);
                            return (
                            <tr key={s.id}>
                              <td className="atf-kim">{shaxs(s.user, s.userId)}</td>
                              <td>
                                <span className="atf-tarif"><TarifLogo kod={s.tarif} size={22} />{TARIF_NOMI[s.tarif] || s.tarif}</span>
                                {/* Variant: muddat, do'stlar va narx (eski so'rovlarda muddat yo'q) */}
                                {st && s.oy && (
                                  <small className="atf-variant">
                                    {s.dostlar && <><Users size={12} /> Do‘stlar ({st.dostlar?.odam} kishi) · </>}
                                    {s.oy} oy · {narxMatn(variantNarx(st, s.oy, !!s.dostlar))}
                                  </small>
                                )}
                                {/* Do'stlar raqamlari (ilovada yozilgan): ro'yxatdan o'tganmi */}
                                {s.dostlar2?.map((d) => (
                                  <small key={d.phone} className="atf-variant">
                                    {raqamKorinish(d.phone)} — {d.user ? <b>{d.user.firstName} (ID {d.user.id})</b> : 'ro‘yxatdan o‘tmagan'}
                                  </small>
                                ))}
                              </td>
                              <td>{vaqt(s.createdAt)}</td>
                              <td><span className={'atf-holat ' + s.holat}>{HOLAT_NOMI[s.holat] || s.holat}</span></td>
                              <td className="atf-amal">
                                {s.holat === 'yangi' ? (
                                  <>
                                    <button className="adm-btn primary" disabled={band} onClick={() => sorovniYoq(s)}>
                                      {s.dostlar && !s.dostlar2?.length ? 'Do‘stlarni qo‘shib yoqish' : 'Yoqish'}
                                    </button>
                                    <button className="adm-mini danger" onClick={() => sorovHolat(s, 'bekor')}>Bekor</button>
                                  </>
                                ) : s.holat === 'bekor' ? (
                                  <button className="adm-mini" onClick={() => sorovHolat(s, 'yangi')}>Qaytarish</button>
                                ) : null}
                              </td>
                            </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {bolim === 'tolovlar' && (
                <div className="atf-karta">
                  <h3 className="atf-kichik-sarlavha">Sozlama</h3>
                  {!tolovSozlama ? (
                    <div className="adm-empty">Server bu bo‘limni hali bilmaydi — API yangilanishi kerak</div>
                  ) : (
                    <div className="atf-tizimlar">
                      <div className="atf-tizim">
                        <div className="atf-tizim-bosh">
                          <b>Payme</b>
                          <span className={'atf-holat ' + (tolovSozlama.payme.yoqilgan ? 'bajarildi' : 'bekor')}>
                            {tolovSozlama.payme.yoqilgan ? (tolovSozlama.payme.test ? 'Yoqilgan — sinov rejimi' : 'Yoqilgan') : 'O‘chiq'}
                          </span>
                        </div>
                        <small>Kabinetdagi manzil (Endpoint URL):</small>
                        <Manzil url={tolovSozlama.payme.manzil} />
                        <small>Hisob (account) maydoni: <code>{tolovSozlama.payme.hisob}</code></small>
                      </div>
                      <div className="atf-tizim">
                        <div className="atf-tizim-bosh">
                          <b>Click</b>
                          <span className={'atf-holat ' + (tolovSozlama.click.yoqilgan ? 'bajarildi' : 'bekor')}>
                            {tolovSozlama.click.yoqilgan ? (tolovSozlama.click.test ? 'Yoqilgan — sinov rejimi' : 'Yoqilgan') : 'O‘chiq'}
                          </span>
                        </div>
                        <small>Prepare URL:</small>
                        <Manzil url={tolovSozlama.click.prepare} />
                        <small>Complete URL:</small>
                        <Manzil url={tolovSozlama.click.complete} />
                      </div>
                      <div className="atf-tizim">
                        <div className="atf-tizim-bosh">
                          <b>Fiskal chek</b>
                          <span className={'atf-holat ' + (tolovSozlama.fiskal ? 'bajarildi' : 'bekor')}>{tolovSozlama.fiskal ? 'Sozlangan' : 'Sozlanmagan'}</span>
                        </div>
                        {tolovSozlama.fiskal ? (
                          <small>
                            MXIK <code>{tolovSozlama.mxik}</code> · qadoq <code>{tolovSozlama.qadoq}</code> · QQS {tolovSozlama.qqs}%
                            {!tolovSozlama.click.fiskal && ' · Click cheki uchun CLICK_MERCHANT_USER_ID ham kerak'}
                          </small>
                        ) : (
                          <small>Xizmatning MXIK (IKPU) va qadoq kodi kerak — tasnif.soliq.uz, buxgalter beradi</small>
                        )}
                      </div>
                    </div>
                  )}
                  <p className="atf-izoh">
                    Kalitlar serverdagi apps/api/.env faylida: PAYME_MERCHANT_ID, PAYME_KEY (sinov: PAYME_TEST_KEY va PAYME_TEST=1),
                    CLICK_SERVICE_ID, CLICK_MERCHANT_ID, CLICK_SECRET_KEY, CLICK_MERCHANT_USER_ID (sinov: CLICK_TEST=1); fiskal chek —
                    TOLOV_MXIK, TOLOV_QADOQ, TOLOV_QQS. Kaliti qo‘yilmagan tizim foydalanuvchiga ko‘rinmaydi, sinov rejimidagisi — faqat
                    adminlarga. Pulni qaytarish: Payme kabinetidan qaytarilsa — shu
                    to‘lov yoqqan obunalar avtomatik to‘xtaydi; Click kabinetidan qaytarilsa — “Obunalar”da obunani o‘zingiz to‘xtating.
                  </p>

                  <h3 className="atf-kichik-sarlavha">To‘lovlar</h3>
                  {tolovlar.length === 0 ? (
                    <div className="adm-empty">Onlayn to‘lovlar hali yo‘q</div>
                  ) : (
                    <div className="atf-jadval-joy">
                      <table className="atf-jadval">
                        <thead><tr><th>№</th><th>Foydalanuvchi</th><th>Tarif</th><th>Summa</th><th>Sana</th><th>Holat</th></tr></thead>
                        <tbody>
                          {tolovlar.map((t) => {
                            const h = tolovHolati(t);
                            return (
                              <tr key={t.id}>
                                <td>{t.id}</td>
                                <td className="atf-kim">
                                  {t.user ? shaxs(t.user, t.user.id) : <b>O‘chirilgan foydalanuvchi</b>}
                                  {t.dostTelefonlar.length > 0 && <small>Do‘stlar: {t.dostTelefonlar.map(raqamKorinish).join(', ')}</small>}
                                </td>
                                <td><span className="atf-tarif"><TarifLogo kod={t.tarif} size={22} />{t.nom}</span></td>
                                <td>{narxMatn(t.summa)}<small className="atf-variant">{TIZIM_NOMI[t.tizim] || t.tizim} · {t.manba === 'ilova' ? 'ilova' : 'sayt'}</small></td>
                                <td>{vaqt(t.createdAt)}{t.tolandi && <small className="atf-variant">to‘landi: {vaqt(t.tolandi)}</small>}</td>
                                <td>
                                  <span className={'atf-holat ' + h.cls}>{h.nom}</span>
                                  {t.tranzaksiyalar.slice(-3).map((tr) => (
                                    <small key={tr.id} className="atf-variant atf-tr" title={TIZIM_NOMI[t.tizim] + ' tranzaksiyasi: ' + tr.tashqiId}>
                                      {tr.tashqiId.length > 14 ? '…' + tr.tashqiId.slice(-12) : tr.tashqiId} — {TR_HOLAT[tr.holat] || tr.holat}
                                      {tr.sabab != null && tr.holat < 0 ? ` (sabab ${tr.sabab})` : ''}
                                    </small>
                                  ))}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {bolim === 'yoqish' && (
                <div className="atf-karta atf-forma">
                  {formSorovId && (
                    <p className="atf-izoh atf-sorovdan">
                      So‘rov bo‘yicha: {formTarif ? variantNomi(formTarif, oy, formDost) : ''}. Do‘stlarni qo‘shing va “Tarifni yoqish”ni bosing.
                      <button className="adm-mini" onClick={() => { setFormSorovId(null); setDostlar(false); setDostRoyxat([]); setTanlangan(null); }}>Bekor qilish</button>
                    </p>
                  )}
                  <div className="atf-maydon">
                    <span>{formDost ? 'To‘lovchi' : 'Foydalanuvchi'}</span>
                    {tanlangan ? (
                      <div className="atf-tanlangan">
                        <b>{tanlangan.nom}</b><small>ID {tanlangan.id}</small>
                        <button className="adm-mini" onClick={() => setTanlangan(null)}>O‘zgartirish</button>
                      </div>
                    ) : (
                      <FoydalanuvchiQidiruv placeholder="Ism, telefon yoki pochta" onTanla={setTanlangan} chiqarib={dostRoyxat.map((d) => d.id)} />
                    )}
                  </div>
                  <div className="atf-maydon">
                    <span>Tarif</span>
                    <div className="atf-tariflar">
                      {tariflar.map((t) => (
                        <button key={t.kod} className={tarifKod === t.kod ? 'faol' : ''} onClick={() => setTarifKod(t.kod)}>
                          <TarifLogo kod={t.kod} size={26} /> {t.nom}
                        </button>
                      ))}
                    </div>
                  </div>
                  {formTarif?.dostlar && (
                    <div className="atf-maydon">
                      <label className="atf-filtr atf-dost-tanlov">
                        <input type="checkbox" checked={dostlar} onChange={(e) => { setDostlar(e.target.checked); if (!e.target.checked) setDostRoyxat([]); }} />
                        <Users size={16} /> Do‘stlar tarifi — {formTarif.dostlar.odam} kishigacha ({narxMatn(formTarif.dostlar.narx)} / oy, 3 oy — {narxMatn(formTarif.dostlar.narx3)})
                      </label>
                      {dostlar && (
                        <div className="atf-dostlar">
                          {dostRoyxat.map((d) => (
                            <div key={d.id} className="atf-tanlangan">
                              <b>{d.nom}</b><small>ID {d.id}</small>
                              <button className="adm-mini" onClick={() => setDostRoyxat((r) => r.filter((x) => x.id !== d.id))} aria-label="Olib tashlash"><X size={14} /></button>
                            </div>
                          ))}
                          {dostRoyxat.length < formTarif.dostlar.odam - 1 && (
                            <FoydalanuvchiQidiruv
                              placeholder={`Do‘st ${dostRoyxat.length + 1}: ism, telefon yoki pochta`}
                              chiqarib={[...(tanlangan ? [tanlangan.id] : []), ...dostRoyxat.map((d) => d.id)]}
                              onTanla={(u) => setDostRoyxat((r) => (r.some((x) => x.id === u.id) ? r : [...r, u]))}
                            />
                          )}
                          <small className="atf-izoh">Har bir do‘stga ham shu muddatga Premium yoqiladi (summa to‘lovchida, do‘stlarda 0).</small>
                        </div>
                      )}
                    </div>
                  )}
                  <div className="atf-qator">
                    <div className="atf-maydon"><span>Muddat</span>
                      <div className="atf-muddat">
                        {[1, 3].map((n) => (
                          <button key={n} className={oy === n ? 'faol' : ''} onClick={() => setOy(n)}>{n} oy</button>
                        ))}
                        <input className="adm-inp" type="number" min={1} max={24} value={oy} aria-label="Boshqa muddat (oy)"
                          onChange={(e) => setOy(Math.max(1, Math.min(24, Number(e.target.value) || 1)))} />
                      </div>
                    </div>
                    <label className="atf-maydon"><span>To‘langan summa (so‘m)</span>
                      <input className="adm-inp" type="number" min={0} step={1000} value={narx} onChange={(e) => setNarx(Math.max(0, Number(e.target.value) || 0))} />
                    </label>
                  </div>
                  <label className="atf-maydon"><span>Izoh (ixtiyoriy)</span>
                    <input className="adm-inp" value={izoh} maxLength={300} onChange={(e) => setIzoh(e.target.value)} placeholder="Masalan: Click orqali to‘landi" />
                  </label>
                  <button className="adm-btn primary" disabled={band || !tanlangan} onClick={qolda}>
                    <BadgeCheck size={16} /> Tarifni yoqish
                  </button>
                </div>
              )}

              {bolim === 'ustozlar' && arizalar.length > 0 && (
                <div className="atf-karta atf-forma">
                  <h3>Ustozlar sahifasi — arizalar</h3>
                  <p className="atf-izoh">
                    Ilovada Profil → Avtomaktab → «Ustozlar sahifasi» orqali yuboriladi. Tasdiqlansa hisob raqami pastdagi ustozlar ro‘yxatiga
                    qo‘shiladi: foydalanuvchi guruh ochib, o‘quvchilarining tayyorligini kuzatadi va Premium bepul ochiladi.
                    O‘quvchilar ustozni «Ustoz raqami» yoki ismi bo‘yicha topib, guruhiga qo‘shiladi.
                  </p>
                  <div className="atf-jadval-joy">
                    <table className="atf-jadval">
                      <thead><tr><th>Ism</th><th>Avtomaktab</th><th>Ustoz raqami</th><th>Hisob</th><th>Sana</th><th>Holat</th><th /></tr></thead>
                      <tbody>
                        {arizalar.map((a) => (
                          <tr key={a.id}>
                            <td>{a.ism}</td>
                            <td>{a.maktab}</td>
                            <td>{a.telefon ? raqamKorinish(a.telefon) : '—'}</td>
                            <td className="atf-kim"><b>{a.user.firstName}</b><small>ID {a.user.id}{a.user.phone ? ' · ' + raqamKorinish(a.user.phone) : ''}</small></td>
                            <td>{vaqt(a.createdAt)}</td>
                            <td>{a.holat === 'kutilmoqda' ? 'Kutilmoqda' : a.holat === 'tasdiqlandi' ? 'Tasdiqlangan' : 'Rad etilgan'}</td>
                            <td className="atf-amal">
                              {a.holat !== 'tasdiqlandi' && (
                                <button className="adm-mini" disabled={band} onClick={() => arizaHal(a, 'tasdiqlandi')}>Tasdiqlash</button>
                              )}
                              {/* Tasdiqlangan ustozni ham rad etsa bo'ladi — qidiruvdan chiqadi (2026-12-10: boshqaning ismi yoki raqami
                                  bilan saqlab olgan bo'lsa) */}
                              {a.holat !== 'rad' && (
                                <button className="adm-mini danger" disabled={band} onClick={() => arizaHal(a, 'rad')}>Rad etish</button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {bolim === 'ustozlar' && (
                <div className="atf-karta atf-forma">
                  <p className="atf-izoh">
                    Shu raqamli foydalanuvchi (hozir yoki keyin shu raqam bilan ro‘yxatdan o‘tsa) <b>Premium</b> imkoniyatlaridan bepul va
                    muddatsiz foydalanadi — darslarida ishlatish uchun. Ro‘yxatdan olib tashlansa, Premium yopiladi.
                  </p>
                  <div className="atf-qator">
                    <label className="atf-maydon"><span>Telefon raqami</span>
                      <input className="adm-inp" type="tel" value={ustozRaqam} onChange={(e) => setUstozRaqam(e.target.value)} placeholder="+998 90 123 45 67" />
                    </label>
                    <label className="atf-maydon"><span>Ism (ixtiyoriy)</span>
                      <input className="adm-inp" value={ustozIsm} maxLength={80} onChange={(e) => setUstozIsm(e.target.value)} placeholder="Masalan: Alisher ustoz" />
                    </label>
                  </div>
                  <button className="adm-btn primary" disabled={band || !ustozRaqam.trim()} onClick={ustozQosh}>
                    <GraduationCap size={16} /> Ustozni qo‘shish
                  </button>
                  {ustozlar.length === 0 ? (
                    <div className="adm-empty">Ro‘yxat bo‘sh</div>
                  ) : (
                    <div className="atf-jadval-joy">
                      <table className="atf-jadval">
                        <thead><tr><th>Raqam</th><th>Ism</th><th>Hisob</th><th>Qo‘shilgan</th><th /></tr></thead>
                        <tbody>
                          {ustozlar.map((u) => (
                            <tr key={u.id}>
                              <td>{raqamKorinish(u.phone)}</td>
                              <td>{u.ism || '—'}</td>
                              <td className="atf-kim">{u.user ? <><b>{u.user.firstName}</b><small>ID {u.user.id}</small></> : <small>hali ro‘yxatdan o‘tmagan</small>}</td>
                              <td>{vaqt(u.createdAt)}</td>
                              <td className="atf-amal"><button className="adm-mini danger" onClick={() => ustozOchir(u)}>Olib tashlash</button></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {bolim === 'xabarnoma' && (
                <div className="atf-karta atf-forma">
                  {push && !push.sozlangan && (
                    <div className="adm-err">
                      Push hali sozlanmagan: Firebase loyihasi ochilib, serverga service account kaliti va ilovaga
                      google-services.json qo‘yilishi kerak. Shundan keyin yangi APK bilan xabarnomalar ishlaydi.
                    </div>
                  )}
                  <p className="atf-izoh">
                    Ilovasi o‘rnatilgan va xabarnomaga ruxsat bergan foydalanuvchilar telefoniga keladi
                    {push ? ` — hozir ${push.qurilmalar} ta qurilma (${push.odamlar} kishi)` : ''}. Bosilsa, tanlangan sahifa ochiladi.
                  </p>
                  <div className="atf-matn-tugmalar">
                    {ANDOZALAR.map((a) => (
                      <button key={a.nom} className="adm-mini" onClick={() => { setXSarlavha(a.sarlavha); setXMatn(a.matn); setXLink(a.link); }}>
                        Andoza: {a.nom}
                      </button>
                    ))}
                  </div>
                  <label className="atf-maydon"><span>Sarlavha</span>
                    <input className="adm-inp" value={xSarlavha} maxLength={80} onChange={(e) => setXSarlavha(e.target.value)} placeholder="Masalan: Tariflarga chegirma!" />
                  </label>
                  <label className="atf-maydon"><span>Matn</span>
                    <textarea className="adm-ta" rows={3} value={xMatn} maxLength={300} onChange={(e) => setXMatn(e.target.value)} />
                  </label>
                  <div className="atf-qator">
                    <label className="atf-maydon"><span>Bosilganda ochiladi</span>
                      <select className="adm-inp" value={xLink} onChange={(e) => setXLink(e.target.value)}>
                        {LINKLAR.map((l) => <option key={l.link} value={l.link}>{l.nom}</option>)}
                      </select>
                    </label>
                    <label className="atf-maydon"><span>Kimga</span>
                      <select className="adm-inp" value={xKimga} onChange={(e) => setXKimga(e.target.value as typeof xKimga)}>
                        <option value="hamma">Hammaga</option>
                        <option value="tarifsiz">Tarifi yo‘qlarga</option>
                        <option value="tarifli">Tarifi borlarga</option>
                      </select>
                    </label>
                  </div>
                  <button className="adm-btn primary" disabled={band || !push?.sozlangan || !xSarlavha.trim() || !xMatn.trim()} onClick={xabarnomaYubor}>
                    Xabarnomani yuborish
                  </button>
                </div>
              )}

              {bolim === 'obunalar' && kutilayotgan.length > 0 && (
                <div className="atf-karta">
                  <h3 className="atf-kichik-sarlavha">Kutilayotgan (do‘st hali ro‘yxatdan o‘tmagan — shu raqam bilan kirganda yoqiladi)</h3>
                  <div className="atf-jadval-joy">
                    <table className="atf-jadval">
                      <thead><tr><th>Raqam</th><th>Tarif</th><th>Izoh</th><th>Sana</th><th /></tr></thead>
                      <tbody>
                        {kutilayotgan.map((k) => (
                          <tr key={k.id}>
                            <td>{raqamKorinish(k.phone)}</td>
                            <td><span className="atf-tarif"><TarifLogo kod={k.tarif} size={22} />{TARIF_NOMI[k.tarif] || k.tarif}, {k.oy} oy</span></td>
                            <td className="atf-kim"><small>{k.izoh}</small></td>
                            <td>{vaqt(k.createdAt)}</td>
                            <td className="atf-amal"><button className="adm-mini danger" onClick={() => kutilayotganOchir(k)}>Bekor</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {bolim === 'obunalar' && (
                <div className="atf-karta">
                  {obunalar.length === 0 ? (
                    <div className="adm-empty">Obunalar hali yo‘q</div>
                  ) : (
                    <div className="atf-jadval-joy">
                      <table className="atf-jadval">
                        <thead><tr><th>Foydalanuvchi</th><th>Tarif</th><th>Muddat</th><th>Summa</th><th>Holat</th><th /></tr></thead>
                        <tbody>
                          {obunalar.map((o) => {
                            const faolmi = new Date(o.tugaydi).getTime() > hozir;
                            return (
                              <tr key={o.id}>
                                <td className="atf-kim">{shaxs(o.user, o.userId)}{o.izoh && <small>{o.izoh}</small>}</td>
                                <td><span className="atf-tarif"><TarifLogo kod={o.tarif} size={22} />{TARIF_NOMI[o.tarif]}</span></td>
                                <td>{sanaMatn(o.boshlandi)} — {sanaMatn(o.tugaydi)}</td>
                                <td>{narxMatn(o.narx)}</td>
                                <td><span className={'atf-holat ' + (faolmi ? 'bajarildi' : 'bekor')}>{faolmi ? 'Faol' : 'Tugagan'}</span></td>
                                <td className="atf-amal">{faolmi && <button className="adm-mini danger" onClick={() => obunaBekor(o)}>To‘xtatish</button>}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {bolim === 'matnlar' && matnlar && (
                <div className="atf-karta atf-matnlar">
                  <div className="atf-matn-tugmalar">
                    <button className="adm-btn sec" disabled={!ozgardi || band} onClick={() => setMatnlar(JSON.parse(aslMatn))}><RotateCcw size={16} /> Bekor qilish</button>
                    {standart && <button className="adm-btn sec" disabled={band} onClick={() => window.confirm('Hamma matnlar standart holatga qaytarilsinmi? (Saqlash bosilgandan keyin kuchga kiradi)') && setMatnlar(standart)}>Standartga qaytarish</button>}
                    <button className="adm-btn primary" disabled={!ozgardi || band} onClick={matnSaqla}><Save size={16} /> {band ? 'Saqlanmoqda…' : 'Saqlash'}</button>
                  </div>

                  <h3>“Kun o‘tkazib yubordingiz” xabari</h3>
                  <p className="atf-izoh">
                    {'{kun}'} — “bir”, “ikki” … “o‘n” (10 dan ko‘p bo‘lsa raqam). Foydalanuvchi bir kun yoki ko‘proq test yechmasa,
                    ilova ochilganda chiqadi. Shu matn soat 19:00 da push-xabarnoma bo‘lib ham boradi — 1, 2, 4, 6, 13 va 29 kun
                    o‘tkazib yuborganda (kecha shug‘ullanib bugun yechmaganlarga esa “seriyangiz xavf ostida” xabari).
                  </p>
                  <textarea className="adm-ta" rows={2} value={matnlar.otkazish} onChange={(e) => m({ otkazish: e.target.value })} />

                  <h3>Tarif reklamasi (tarifsiz foydalanuvchilarga, kuniga bir marta)</h3>
                  <p className="atf-izoh">{'{tarif}'} — har kuni almashadi: Standart, Silver, Premium. Tarif sotib olgandan keyin chiqmaydi.</p>
                  <textarea className="adm-ta" rows={3} value={matnlar.reklama} onChange={(e) => m({ reklama: e.target.value })} />

                  <h3>Bayram tabriklari</h3>
                  <p className="atf-izoh">Sana: OO-KK (har yili, masalan 03-21) yoki YYYY-OO-KK (hayitlar — sanasi har yili o‘zgaradi). O‘sha kuni ilova ochilganda tabrik chiqadi.</p>
                  {matnlar.bayramlar.map((b, i) => (
                    <div key={i} className="atf-bayram">
                      <input className="adm-inp atf-sana" value={b.sana} placeholder="03-21" onChange={(e) => m({ bayramlar: matnlar.bayramlar.map((x, j) => (j === i ? { ...x, sana: e.target.value.trim() } : x)) })} />
                      <input className="adm-inp" value={b.nom} placeholder="Bayram nomi" onChange={(e) => m({ bayramlar: matnlar.bayramlar.map((x, j) => (j === i ? { ...x, nom: e.target.value } : x)) })} />
                      <textarea className="adm-ta" rows={2} value={b.matn} onChange={(e) => m({ bayramlar: matnlar.bayramlar.map((x, j) => (j === i ? { ...x, matn: e.target.value } : x)) })} />
                      <button className="adm-mini danger" onClick={() => m({ bayramlar: matnlar.bayramlar.filter((_, j) => j !== i) })} aria-label="O‘chirish"><Trash2 size={14} /></button>
                    </div>
                  ))}
                  <button className="adm-mini" onClick={() => m({ bayramlar: [...matnlar.bayramlar, { sana: '', nom: '', matn: '' }] })}><Plus size={14} /> Bayram qo‘shish</button>

                  <h3>Xavfsizlik eslatmalari (bosh sahifada, har kuni bittasi)</h3>
                  {matnlar.eslatmalar.map((e, i) => (
                    <div key={i} className="atf-eslatma">
                      <label className="atf-taqiq" title="Taqiq belgisi bilan">
                        <input type="checkbox" checked={!!e.taqiq} onChange={(ev) => m({ eslatmalar: matnlar.eslatmalar.map((x, j) => (j === i ? { ...x, taqiq: ev.target.checked } : x)) })} />
                        <TaqiqBelgisi size={22} />
                      </label>
                      <textarea className="adm-ta" rows={2} value={e.matn} onChange={(ev) => m({ eslatmalar: matnlar.eslatmalar.map((x, j) => (j === i ? { ...x, matn: ev.target.value } : x)) })} />
                      <button className="adm-mini danger" onClick={() => m({ eslatmalar: matnlar.eslatmalar.filter((_, j) => j !== i) })} aria-label="O‘chirish"><Trash2 size={14} /></button>
                    </div>
                  ))}
                  <button className="adm-mini" onClick={() => m({ eslatmalar: [...matnlar.eslatmalar, { matn: '' }] })}><Plus size={14} /> Eslatma qo‘shish</button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
