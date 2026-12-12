import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useOrqaga } from '../../orqaga';
import { BookOpen, HandFist, Radio, Trophy, Users, ClipboardList, Zap, Target, X, UserRound, Share2, KeyRound, Play } from 'lucide-react';
import OrqagaTugma from '../../components/OrqagaTugma';
import kurashRasm from '../../ilova/rasmlar/oktagon.webp';
import kurashKadr from '../../ilova/rasmlar/oktagon-kadr.webp';

const KAM_HARAKAT = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
import { oktagon, type OktagonDaraja } from '../../api';
import PastkiOyna from '../../components/PastkiOyna';
import { mobilIlova } from '../../native';
import { MEDAL } from './umumiy';
import SaytQobiq, { eslanganJang, jangniEsla, useEscOrqaga } from './SaytQobiq';
import '../../ilova-ekran.css';
import '../../oktagon.css';

/**
 * Oktagon — asosiy ekran (ilovada; 2026-12-12 dan saytda ham — SaytQobiq ichida). Ketma-ketlik namunadagidek:
 * "Qidirishni boshlash" → qoidalar (4 soniya) → raqib qidirish (radar) →
 * jang sahifasi (/oktagon/jang/:id: "vs", savollar, natija).
 */

/** Qoidalar oynasi. kutish > 0 — tugma shuncha soniyadan keyin ochiladi */
function Qoidalar({ kutish, tugma, onDavom, onClose }: { kutish: number; tugma: string; onDavom: () => void; onClose: () => void }) {
  const [qoldi, setQoldi] = useState(kutish);
  useEffect(() => {
    if (qoldi <= 0) return;
    const t = setTimeout(() => setQoldi((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [qoldi]);

  return (
    <PastkiOyna title="Bellashuv qoidalari" onClose={onClose}>
      <div style={{ height: 18 }} />
      <div className="ok-rule yashil">
        <span className="ok-rule-ic"><HandFist size={20} /></span>
        <span>Onlayn o‘yinchi qidiriladi va u bilan bellashasiz. 15 soniyada topilmasa — bot bilan o‘ynaysiz. Savollar ikki tomonga ham bir xil bo‘ladi.</span>
      </div>
      <div className="ok-rule sariq">
        <span className="ok-rule-ic"><Zap size={20} /></span>
        <span>Ko‘proq to‘g‘ri javob bersangiz, ball olasiz: g‘alaba +3, durang +1. Yutqazsangiz −1. O‘yinni tugatmasdan chiqsangiz −2.</span>
      </div>
      <div className="ok-rule olov">
        <span className="ok-rule-ic"><Target size={20} /></span>
        <span>Ballar darajangizni oshiradi: Kumush, Oltin va Brilliant. Reytingda sizni tepaga olib chiqadi.</span>
      </div>
      <div className="ok-hr" />
      <button className={'ok-btn ' + (qoldi > 0 ? 'kut' : 'yashil')} disabled={qoldi > 0} onClick={onDavom}>
        {qoldi > 0 ? `${qoldi} soniya kuting` : tugma}
      </button>
    </PastkiOyna>
  );
}

/** Raqib qidirish — radar. Server har soniyada so'raladi; topilsa jang sahifasiga o'tadi */
function Qidiruv({ onTopildi, onClose }: { onTopildi: (jangId: number) => void; onClose: () => void }) {
  const [soniya, setSoniya] = useState(0);
  const [xato, setXato] = useState('');
  // Bekor qilindi yoki raqib topildi — so'rovlar to'xtaydi
  const toxtadi = useRef(false);
  // Ota har renderda yangi funksiya beradi — effekt qayta ishga tushib qidiruvni
  // uzib qo'ymasligi uchun ref orqali o'qiladi
  const topildiRef = useRef(onTopildi);
  topildiRef.current = onTopildi;

  useEffect(() => {
    // Har ishga tushishning o'z bayrog'i: dev'dagi StrictMode effektni ikki marta
    // ishga tushiradi — birinchisining so'rov zanjiri shu bilan to'xtaydi
    let faol = true;
    let t: number | undefined;
    const davom = () => faol && !toxtadi.current;
    const natija = (r: Awaited<ReturnType<typeof oktagon.qidiruv>>) => {
      if (!davom()) return;
      if (r.holat === 'topildi') {
        toxtadi.current = true;
        topildiRef.current(r.jangId);
        return;
      }
      if (r.holat === 'kutmoqda') setSoniya(r.soniya);
      // 'yoq' — server qayta ishga tushgan va navbat bo'shagan: qaytadan navbatga turamiz
      t = window.setTimeout(() => davom() && (r.holat === 'yoq' ? oktagon.qidir() : oktagon.qidiruv()).then(natija, xatoda), 1000);
    };
    const xatoda = () => {
      if (!davom()) return;
      setXato('Aloqa yo‘q. Qayta urinilmoqda…');
      t = window.setTimeout(() => davom() && oktagon.qidiruv().then((r) => { setXato(''); natija(r); }, xatoda), 2000);
    };
    oktagon.qidir().then(natija, xatoda);
    return () => {
      faol = false;
      clearTimeout(t);
    };
  }, []);

  const bekor = async () => {
    toxtadi.current = true;
    try {
      // Shu soniyada raqib topilgan bo'lsa — jangga kiramiz (raqib kutib qolmasin)
      const r = await oktagon.bekor();
      if (r.jangId) return onTopildi(r.jangId);
    } catch { /* aloqa yo'q — baribir yopamiz */ }
    onClose();
  };

  return (
    <PastkiOyna title="Raqib qidirilmoqda…" subtitle="Iltimos, kuting…" onClose={bekor}>
      <div className="ok-radar">
        <div className="ok-sweep" />
        <div className="ok-radar-men"><UserRound size={26} /></div>
      </div>
      <div className="ok-izoh">
        {xato || (soniya >= 8 ? 'Raqib topilmasa, bot bilan o‘ynaysiz' : ' ')}
      </div>
      <button className="ok-btn yashil" onClick={bekor}><X size={22} strokeWidth={3} /> Bekor qilish</button>
    </PastkiOyna>
  );
}

/** Do'stni jangga chaqirish: 6 xonali kod yaratish yoki do'stning kodi bilan qo'shilish */
function DostOyna({ onJang, onClose }: { onJang: (jangId: number) => void; onClose: () => void }) {
  const [rejim, setRejim] = useState<'tanlash' | 'yarat' | 'qoshil'>('tanlash');
  const [kod, setKod] = useState('');
  const [urinish, setUrinish] = useState(0); // "Yangi kod" — kod eskirganda qayta yaratish
  const [kiritilgan, setKiritilgan] = useState('');
  const [xabar, setXabar] = useState('');
  const [band, setBand] = useState(false);
  const toxtadi = useRef(false);
  const jangRef = useRef(onJang);
  jangRef.current = onJang;

  // Kod yaratilgach — do'st qo'shilguncha holat so'raladi
  useEffect(() => {
    if (rejim !== 'yarat') return;
    let faol = true;
    let t: number | undefined;
    const davom = () => faol && !toxtadi.current;
    const sora = () =>
      oktagon.taklifHolat().then(
        (r) => {
          if (!davom()) return;
          if (r.holat === 'topildi') {
            toxtadi.current = true;
            jangRef.current(r.jangId);
            return;
          }
          if (r.holat === 'yoq') {
            setKod('');
            setXabar('Kod eskirdi — yangisini yarating');
            return;
          }
          t = window.setTimeout(sora, 1500);
        },
        () => { if (davom()) t = window.setTimeout(sora, 3000); }
      );
    oktagon.taklif().then(
      (r) => {
        if (!davom()) return;
        setKod(r.kod);
        setXabar('');
        t = window.setTimeout(sora, 1500);
      },
      (e) => davom() && setXabar(e?.message || 'Aloqa yo‘q')
    );
    return () => {
      faol = false;
      clearTimeout(t);
    };
  }, [rejim, urinish]);

  const yop = async () => {
    toxtadi.current = true;
    if (rejim === 'yarat') {
      try {
        // Shu soniyada do'st qo'shilgan bo'lsa — jangga kiramiz (do'st kutib qolmasin)
        const r = await oktagon.taklifBekor();
        if (r.jangId) return onJang(r.jangId);
      } catch { /* aloqa yo'q — kod baribir eskiradi */ }
    }
    onClose();
  };

  const ulash = async () => {
    const matn = mobilIlova()
      ? `Autostart ilovasida men bilan bellash! ⚔️\nKod: ${kod}\n(Bellashuv → Do‘stni jangga chaqirish → Kod bilan qo‘shilish)`
      : `Autostart’da men bilan bellash! ⚔️\nKod: ${kod}\n${window.location.origin}/oktagon → Do‘stni jangga chaqirish → Kod bilan qo‘shilish`;
    try {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title: 'Bellashuv', text: matn, dialogTitle: 'Do‘stingizga yuboring' });
    } catch (e: any) {
      if (/cancel/i.test(String(e?.message || ''))) return; // foydalanuvchi o'zi yopdi
      try {
        await navigator.clipboard.writeText(matn);
        setXabar('Matn nusxalandi — do‘stingizga yuboring');
      } catch {
        setXabar('Kodni do‘stingizga ayting: ' + kod);
      }
    }
  };

  const qoshil = async () => {
    const k = kiritilgan.replace(/\D/g, '');
    if (k.length !== 6) return setXabar('Kod 6 ta raqamdan iborat');
    setBand(true);
    setXabar('');
    try {
      const r = await oktagon.qoshil(k);
      toxtadi.current = true;
      onJang(r.jangId);
    } catch (e: any) {
      setXabar(e?.message || 'Aloqa yo‘q');
      setBand(false);
    }
  };

  if (rejim === 'yarat')
    return (
      <PastkiOyna title="Do‘stingizni chaqiring" onClose={yop}>
        <div className="ok-kod">{kod ? `${kod.slice(0, 3)} ${kod.slice(3)}` : '— — —'}</div>
        <div className="ok-izoh" style={{ margin: '0 0 16px' }}>
          Kodni do‘stingizga yuboring. U Bellashuv → “Do‘stni jangga chaqirish” → “Kod bilan qo‘shilish” orqali kiradi.
        </div>
        {kod && <div className="ok-kutish"><span className="ok-nuqta" /> Do‘stingiz kutilmoqda…</div>}
        {xabar && <div className="ok-izoh" style={{ margin: '0 0 14px' }}>{xabar}</div>}
        {kod ? (
          <button className="ok-btn yashil" onClick={ulash}><Share2 size={20} /> Ulashish</button>
        ) : (
          <button className="ok-btn yashil" onClick={() => setUrinish((x) => x + 1)}>Yangi kod</button>
        )}
      </PastkiOyna>
    );

  if (rejim === 'qoshil')
    return (
      <PastkiOyna title="Kod bilan qo‘shilish" subtitle="Do‘stingiz yuborgan 6 xonali kod" onClose={yop}>
        <input
          className="ok-kod-input"
          inputMode="numeric"
          autoFocus
          maxLength={7}
          placeholder="000 000"
          value={kiritilgan}
          onChange={(e) => { setKiritilgan(e.target.value); setXabar(''); }}
          onKeyDown={(e) => e.key === 'Enter' && qoshil()}
        />
        {xabar && <div className="ok-izoh" style={{ margin: '0 0 14px', color: 'var(--ok-xato, #ff8a84)' }}>{xabar}</div>}
        <button className="ok-btn yashil" disabled={band} onClick={qoshil}><HandFist size={20} /> Qo‘shilish</button>
      </PastkiOyna>
    );

  return (
    <PastkiOyna title="Do‘stni jangga chaqirish" subtitle="Do‘stingiz bilan to‘g‘ridan-to‘g‘ri bellashing" onClose={yop}>
      <div style={{ display: 'grid', gap: 12 }}>
        <button className="ok-btn yashil" onClick={() => setRejim('yarat')}><Users size={20} /> Kod yaratish</button>
        <button className="ok-btn kulrang" onClick={() => setRejim('qoshil')}><KeyRound size={20} /> Kod bilan qo‘shilish</button>
      </div>
    </PastkiOyna>
  );
}

/** Jang natijasidagi "Yangi jang": Bellashuv ekrani tarixda bevosita oldinda bo'lsa, unga orqaga qaytiladi
 *  (tarixda ikkita Bellashuv yozilib, "orqaga" ishlamay qolmasin) va qidiruv shu belgi bilan ochiladi */
export const QIDIRUV_BELGISI = 'ok_qidir';

export default function Oktagon() {
  const nav = useNavigate();
  const orqaga = useOrqaga();
  const loc = useLocation();
  const [men, setMen] = useState<{ ball: number; daraja: OktagonDaraja; janglar: number; onlayn: number } | null>(null);
  // Natija sahifasidagi "Yangi jang" — qoidalarsiz to'g'ri qidirishga
  const [oyna, setOyna] = useState<null | 'qoidalar' | 'qoidalar-info' | 'qidiruv' | 'dost'>(() => {
    let belgi = false;
    try { belgi = sessionStorage.getItem(QIDIRUV_BELGISI) === '1'; } catch { /* yo'q */ }
    return (loc.state as any)?.qidir || belgi ? 'qidiruv' : null;
  });
  // Sayt: brauzer tugmasi bilan tugamagan jangdan chiqib qolgan bo'lsa — qaytish tugmasi
  const [davomi, setDavomi] = useState<number | null>(null);
  useEscOrqaga();

  useEffect(() => {
    oktagon.men().then(setMen).catch(() => {});
    try { sessionStorage.removeItem(QIDIRUV_BELGISI); } catch { /* yo'q */ }
    // Holat bir marta ishlatiladi — keyin orqaga/oldinga qaytilganda qidiruv o'z-o'zidan ochilmasin
    if ((loc.state as any)?.qidir) nav(loc.pathname, { replace: true, state: null });
    const eski = eslanganJang();
    if (eski)
      oktagon.jang(eski).then(
        (j) => (j.holat === 'jang' ? setDavomi(eski) : jangniEsla(null)),
        () => jangniEsla(null)
      );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ball = men?.ball ?? 0;
  const daraja = men?.daraja ?? 'Bronza';
  const boshla = () => setOyna('qoidalar');
  // Jangga o'tish: "oktagondan" — jang sahifasi orqaga/yangi jangda shu ekranga tarix bo'yicha qaytadi
  const jangga = (id: number) => nav(`/oktagon/jang/${id}`, { state: { oktagondan: true } });

  const ichi = (
    <>
      {/* Bosh sahifadagi Bellashuv kartasidagi kabi — kuch sinashayotgan qo'llar ("harakatni kamaytirish"da — harakatsiz) */}
      <section className="ok-hero">
        <div className="ok-emblem"><img src={KAM_HARAKAT ? kurashKadr : kurashRasm} alt="" /></div>
        <div className="ok-hero-t">
          <h1 className="ok-name">Bellashuv</h1>
          <p className="ok-sub">Bilimingizni boshqa o‘quvchilar bilan sinang</p>
        </div>
      </section>

      {davomi && (
        <button type="button" className="ok-davom" onClick={() => jangga(davomi)}>
          <Play size={18} aria-hidden="true" /> Jangingiz tugamagan — davom ettirish
        </button>
      )}

      <div className="ok-stats">
        <div className="ok-stat">
          <span className="ok-medal">{MEDAL[daraja]}</span>
          <small>{daraja}</small>
        </div>
        <div className="ok-stat">
          <b className={ball < 0 ? 'manfiy' : 'musbat'}>{ball}</b>
          <small>ball</small>
        </div>
        <div className="ok-stat">
          <b>{men?.janglar ?? 0}</b>
          <small>Janglar</small>
        </div>
      </div>

      <div className="ok-tiles">
        {/* Yozuv va belgi yonma-yon (ok-tile-t | ok-tile-ic): yozuv hech qachon belgi ustiga chiqmaydi */}
        <button className="ok-tile" onClick={boshla}>
          <span className="ok-tile-t">Onlayn o‘yinchilar</span>
          <span className="ok-tile-ic"><Radio size={22} /></span>
          {men && <span className="ok-online">{men.onlayn}</span>}
        </button>
        <button className="ok-tile gold" onClick={() => nav('/oktagon/reyting')}>
          <span className="ok-tile-t">
            Eng zo‘rlari
            <small>Reytingni ko‘ring</small>
          </span>
          <span className="ok-tile-ic"><Trophy size={22} /></span>
        </button>
        <button className="ok-tile" onClick={() => setOyna('dost')}>
          <span className="ok-tile-t">Do‘stni jangga chaqirish</span>
          <span className="ok-tile-ic"><Users size={22} /></span>
        </button>
        <button className="ok-tile" onClick={() => nav('/oktagon/janglarim')}>
          <span className="ok-tile-t">Mening janglarim</span>
          <span className="ok-tile-ic"><ClipboardList size={22} /></span>
        </button>
      </div>

      <div className="ok-foot">
        <button className="ok-btn yashil" onClick={boshla}><HandFist size={24} /> Qidirishni boshlash</button>
      </div>

      {oyna === 'qoidalar' && (
        <Qoidalar kutish={4} tugma="Tushundim" onDavom={() => setOyna('qidiruv')} onClose={() => setOyna(null)} />
      )}
      {oyna === 'qoidalar-info' && (
        <Qoidalar kutish={0} tugma="Yopish" onDavom={() => setOyna(null)} onClose={() => setOyna(null)} />
      )}
      {oyna === 'qidiruv' && (
        <Qidiruv onTopildi={jangga} onClose={() => setOyna(null)} />
      )}
      {oyna === 'dost' && <DostOyna onJang={jangga} onClose={() => setOyna(null)} />}
    </>
  );

  if (!mobilIlova())
    return (
      <SaytQobiq
        orqaga={orqaga}
        ong={<button type="button" className="adm-back" onClick={() => setOyna('qoidalar-info')}><BookOpen size={16} aria-hidden="true" /> Qoidalar</button>}
      >
        {ichi}
      </SaytQobiq>
    );

  return (
    <div className="ie ok-ekran ok-asosiy">
      {/* 2026-11-30: yagona "‹ Orqaga" tugmasi; qoidalar — yozuvli tugma (avval tishli g'ildirak edi) */}
      <div className="ok-top">
        <OrqagaTugma onClick={orqaga} />
        <button type="button" className="ok-qoida" onClick={() => setOyna('qoidalar-info')}><BookOpen aria-hidden="true" /> Qoidalar</button>
      </div>
      {ichi}
    </div>
  );
}
