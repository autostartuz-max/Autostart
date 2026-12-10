import { useState, type KeyboardEvent } from 'react';
import { BadgeCheck, IdCard, Lock, Pencil, Rotate3d, Trash2, User } from 'lucide-react';
import PastkiOyna from '../../components/PastkiOyna';
import { api, type GuvohnomaServer } from '../../api';
import { Avatar } from '../avatarlar';
import './guvohnoma.css';

/**
 * Ilova: "Mening sahifam"dagi "Haydovchilik guvohnomam" bo'limi (2026-12-10, @Hisobchi #50 — avvalgi to'rtta
 * ko'rsatkich o'rnida; namuna — MyGov'dagi guvohnoma sahifasi). Karta guvohnomaning o'zidek: oldi tomonida
 * rasm (avatardan), ism, sanalar, JShShIR, raqam va toifalar; bosilsa aylanadi — orqa tomonida toifalar jadvali.
 * Amal qilish muddati berilgan sanadan 10 yil — avtomatik.
 *
 * Serverga faqat berilgan sana va toifalar boradi (hamda "Autostart ilovasidan foydalanib oldim" belgisi —
 * statistika, reytingda ✓). JShShIR, guvohnoma raqami, familiya va tug'ilgan sana — FAQAT shu telefonda
 * (shaxsga doir ma'lumot serverda saqlanmasin); hisobdan chiqilsa o'chadi (api.ts, hisobdanChiqish).
 */

/** Guvohnoma toifalari — orqa tomonidagi jadval tartibida (serverdagi GUVOHNOMA_TOIFALARI bilan bir xil) */
const GV_TOIFALAR = ['A', 'A1', 'B', 'B1', 'C', 'C1', 'D', 'D1', 'BE', 'CE', 'C1E', 'DE', 'D1E', 'Tm', 'Tb'];

/** Faqat telefonda saqlanadigan qism */
interface Qurilmada { familiya?: string; ism?: string; tugilgan?: string; bergan?: string; pinfl?: string; raqam?: string }

export interface GuvohnomaEgasi {
  id: number;
  firstName?: string;
  avatarUrl?: string | null;
  guvohnoma?: GuvohnomaServer | null;
  autostartBilan?: string | null;
}

export const GUVOHNOMA_KALITI = 'yhq_guvohnoma_';
const kalit = (id: number) => GUVOHNOMA_KALITI + id;
function qurilmadanOqi(id: number): Qurilmada {
  try {
    const x = JSON.parse(localStorage.getItem(kalit(id)) || '{}');
    return x && typeof x === 'object' ? x : {};
  } catch {
    return {};
  }
}
function qurilmagaYoz(id: number, d: Qurilmada | null) {
  try {
    if (d) localStorage.setItem(kalit(id), JSON.stringify(d));
    else localStorage.removeItem(kalit(id));
  } catch { /* xotira to'la yoki yopiq — karta server ma'lumoti bilan chiqadi */ }
}

/** "YYYY-MM-DD" → "DD.MM.YYYY" */
const nuqtali = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split('-').reverse().join('.') : '');
/** Amal qilish muddati — berilgan sanadan 10 yil ("YYYY-MM-DD"; 29-fevral → 28-fevral) */
function tugashi(berilgan: string) {
  const [y, m, d] = berilgan.split('-');
  return `${Number(y) + 10}-${m}-${m === '02' && d === '29' ? '28' : d}`;
}
/** Bugungi sana "YYYY-MM-DD" (telefon vaqti bo'yicha) — sana maydonlarining yuqori chegarasi */
function bugun() {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}
/** Profildagi to'liq ism: "Furqat Boltaboyev" → ism "Furqat", familiya "Boltaboyev" */
function ismQismlari(toliq: string) {
  const s = toliq.trim().split(/\s+/).filter(Boolean);
  return s.length > 1 ? { ism: s[0], familiya: s.slice(1).join(' ') } : { ism: s[0] || '', familiya: '' };
}

function Maydon({ n, v, katta }: { n: string; v: string; katta?: boolean }) {
  return (
    <div className={'gv-q' + (katta ? ' katta' : '')}>
      <span className="gv-n">{n}</span>
      <b>{v || '—'}</b>
    </div>
  );
}

/** Guvohnoma kartasi: bosilsa (yoki Enter/bo'sh joy) — aylanadi */
function Karta({ u, gv, q, namuna }: { u: GuvohnomaEgasi; gv: GuvohnomaServer; q: Qurilmada; namuna?: boolean }) {
  const [ag, setAg] = useState(false);
  const def = ismQismlari(u.firstName || '');
  const familiya = q.familiya ?? def.familiya;
  const ism = q.ism ?? def.ism;
  const berilgan = nuqtali(gv.berilgan);
  const tugash = gv.berilgan ? tugashi(gv.berilgan) : '';
  const muddatiOtgan = !!tugash && tugash < bugun();
  // Rasm — avatardan (tayyor yoki o'zi yuklagan); avatar yo'q bo'lsa harf emas, odam belgisi
  const rasmBor = !!u.avatarUrl && (u.avatarUrl.startsWith('preset:') || u.avatarUrl.startsWith('/api/'));
  const aylantir = () => !namuna && setAg((x) => !x);
  const tugma = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); aylantir(); }
  };
  return (
    <div
      className={'gv-karta' + (ag ? ' ag' : '') + (namuna ? ' namuna' : '')}
      {...(namuna
        ? { 'aria-hidden': true }
        : { role: 'button', tabIndex: 0, 'aria-label': ag ? 'Guvohnomaning oldi tomoni' : 'Guvohnomaning orqa tomoni', onClick: aylantir, onKeyDown: tugma })}
    >
      <div className="gv-ichi">
        {/* Oldi tomoni. data-notr — guvohnomadagidek lotinda qoladi (kirill rejimida ham) */}
        <div className="gv-yuz gv-old" data-notr>
          <div className="gv-tepa">
            <span className="gv-bayroq" aria-hidden="true" />
            <div className="gv-sarlavha">
              <b>O‘ZBEKISTON RESPUBLIKASI</b>
              <span>HAYDOVCHILIK GUVOHNOMASI</span>
              <small>DRIVING LICENCE</small>
            </div>
            <span className="gv-uz">UZ</span>
          </div>
          <div className="gv-tana">
            <div className="gv-chap">
              <div className="gv-foto">
                {rasmBor ? <Avatar url={u.avatarUrl} ism={u.firstName} className="gv-foto-ichi" /> : <User aria-hidden="true" />}
              </div>
              <span className="gv-chip" aria-hidden="true" />
            </div>
            <div className="gv-maydonlar">
              <Maydon n="1." v={familiya.toUpperCase()} />
              <Maydon n="2." v={ism.toUpperCase()} />
              <Maydon n="3." v={nuqtali(q.tugilgan)} />
              <div className="gv-juft">
                <Maydon n="4a." v={berilgan} />
                <Maydon n="4b." v={nuqtali(tugash)} />
              </div>
              {q.bergan ? <Maydon n="4c." v={q.bergan.toUpperCase()} /> : null}
              <Maydon n="4d." v={q.pinfl || ''} />
              <Maydon n="5." v={(q.raqam || '').toUpperCase()} katta />
              <Maydon n="9." v={gv.toifalar.join('  ')} katta />
            </div>
          </div>
          {muddatiOtgan && <span className="gv-muddat">Muddati o‘tgan</span>}
          {namuna && <span className="gv-namuna-yozuv">NAMUNA</span>}
        </div>

        {/* Orqa tomoni: toifalar jadvali (9 — toifa, 10 — berilgan, 11 — amal qiladi, 12 — cheklovlar) */}
        <div className="gv-yuz gv-orqa" data-notr>
          <div className={'gv-jadval' + (gv.toifalar.length > 5 ? ' ikki' : '')}>
            <div className="gv-jq gv-jq-bosh">
              <span>9.</span><span>10.</span><span>11.</span><span>12.</span>
            </div>
            {gv.toifalar.map((t) => (
              <div className="gv-jq" key={t}>
                <b>{t}</b><span>{berilgan}</span><span>{nuqtali(tugash)}</span><span />
              </div>
            ))}
          </div>
          <div className="gv-barcha">
            {GV_TOIFALAR.map((t) => <span key={t} className={gv.toifalar.includes(t) ? 'on' : undefined}>{t}</span>)}
          </div>
          <div className="gv-past">
            <span className="gv-shtrix" aria-hidden="true" />
            <span className="gv-raqam-orqa">{(q.raqam || '').toUpperCase()}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Kiritish / tahrirlash oynasi */
function Tahrir({ u, gv, q, onClose, onSaqlandi }: {
  u: GuvohnomaEgasi;
  gv: GuvohnomaServer | null;
  q: Qurilmada;
  onClose: () => void;
  onSaqlandi: (user: any) => void;
}) {
  const def = ismQismlari(u.firstName || '');
  const [familiya, setFamiliya] = useState(q.familiya ?? def.familiya);
  const [ism, setIsm] = useState(q.ism ?? def.ism);
  const [tugilgan, setTugilgan] = useState(q.tugilgan || '');
  const [berilgan, setBerilgan] = useState(gv?.berilgan || '');
  const [bergan, setBergan] = useState(q.bergan || '');
  const [pinfl, setPinfl] = useState(q.pinfl || '');
  const [raqam, setRaqam] = useState(q.raqam || '');
  const [toifalar, setToifalar] = useState<string[]>(gv?.toifalar || []);
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  const [ochirSorov, setOchirSorov] = useState(false);
  const eng = bugun();

  const almashtir = (t: string) => {
    setXato('');
    setToifalar((x) => (x.includes(t) ? x.filter((y) => y !== t) : GV_TOIFALAR.filter((y) => y === t || x.includes(y))));
  };

  const saqla = async () => {
    if (!berilgan) return setXato('Guvohnoma berilgan sanani kiriting (4a)');
    if (berilgan > eng) return setXato('Berilgan sana bugundan keyin bo‘lishi mumkin emas');
    if (!toifalar.length) return setXato('Kamida bitta toifani tanlang (9)');
    if (pinfl && pinfl.length !== 14) return setXato('JShShIR 14 ta raqamdan iborat (4d)');
    setBand(true);
    setXato('');
    try {
      const r = await api.guvohnomaSaqla({ berilgan, toifalar });
      qurilmagaYoz(u.id, {
        familiya: familiya.trim(), ism: ism.trim(), tugilgan, bergan: bergan.trim(), pinfl, raqam: raqam.replace(/\s+/g, ' ').trim().toUpperCase(),
      });
      onSaqlandi(r.user);
    } catch (e: any) {
      setXato(e?.message || 'Saqlab bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.');
      setBand(false);
    }
  };

  const ochir = async () => {
    setBand(true);
    setXato('');
    try {
      const r = await api.guvohnomaSaqla({ guvohnoma: null });
      qurilmagaYoz(u.id, null);
      onSaqlandi(r.user);
    } catch (e: any) {
      setXato(e?.message || 'O‘chirib bo‘lmadi');
      setBand(false);
    }
  };

  return (
    <PastkiOyna title="Haydovchilik guvohnomasi" subtitle="Ma’lumotlarni guvohnomangizdagidek kiriting" onClose={onClose}
      ikonka={<IdCard aria-hidden="true" />} className="gv-oyna">
      <div className="gv-forma">
        <label className="gv-f">
          <span><i>1.</i> Familiya</span>
          <input value={familiya} onChange={(e) => setFamiliya(e.target.value.slice(0, 40))} autoComplete="family-name" />
        </label>
        <label className="gv-f">
          <span><i>2.</i> Ism, otasining ismi</span>
          <input value={ism} onChange={(e) => setIsm(e.target.value.slice(0, 60))} autoComplete="given-name" />
        </label>
        <label className="gv-f">
          <span><i>3.</i> Tug‘ilgan sana</span>
          <input type="date" value={tugilgan} max={eng} min="1930-01-01" onChange={(e) => setTugilgan(e.target.value)} />
        </label>
        <div className="gv-f-juft">
          <label className="gv-f">
            <span><i>4a.</i> Berilgan sana</span>
            <input type="date" value={berilgan} max={eng} min="1960-01-01" onChange={(e) => { setBerilgan(e.target.value); setXato(''); }} />
          </label>
          <div className="gv-f">
            <span><i>4b.</i> Amal qilish muddati</span>
            <output className="gv-f-avto" data-notr>{berilgan ? nuqtali(tugashi(berilgan)) : '—'}</output>
            <small>avtomatik: 10 yil</small>
          </div>
        </div>
        <label className="gv-f">
          <span><i>4c.</i> Kim tomonidan berilgan <small>(ixtiyoriy)</small></span>
          <input value={bergan} onChange={(e) => setBergan(e.target.value.slice(0, 40))} />
        </label>
        <label className="gv-f">
          <span><i>4d.</i> JShShIR (PINFL)</span>
          <input value={pinfl} inputMode="numeric" placeholder="14 ta raqam" autoComplete="off"
            onChange={(e) => { setPinfl(e.target.value.replace(/\D/g, '').slice(0, 14)); setXato(''); }} />
        </label>
        <label className="gv-f">
          <span><i>5.</i> Guvohnoma raqami</span>
          <input value={raqam} placeholder="AA 1234567" autoCapitalize="characters" autoComplete="off"
            onChange={(e) => setRaqam(e.target.value.toUpperCase().slice(0, 14))} />
        </label>
        <div className="gv-f">
          <span><i>9.</i> Toifalar</span>
          <div className="gv-toifalar" data-notr>
            {GV_TOIFALAR.map((t) => (
              <button type="button" key={t} className={toifalar.includes(t) ? 'on' : undefined} aria-pressed={toifalar.includes(t)}
                onClick={() => almashtir(t)}>
                {t}
              </button>
            ))}
          </div>
        </div>

        <p className="gv-maxfiy">
          <Lock aria-hidden="true" />
          <span>
            Familiya, tug‘ilgan sana, JShShIR va guvohnoma raqami faqat shu telefonda saqlanadi — serverga yuborilmaydi
            (hisobdan chiqilsa o‘chadi). Rasm — profilingizdagi avatar.
          </span>
        </p>

        {xato && <div className="gv-xato" role="alert">{xato}</div>}
        <button type="button" className="gv-saqla" disabled={band} onClick={saqla}>
          {band ? 'Saqlanmoqda…' : 'Saqlash'}
        </button>
        {gv && (!ochirSorov ? (
          <button type="button" className="gv-ochir" disabled={band} onClick={() => setOchirSorov(true)}>
            <Trash2 aria-hidden="true" /> Guvohnomani o‘chirish
          </button>
        ) : (
          <div className="gv-ochir-sorov">
            <span>Guvohnoma ma’lumotlari o‘chirilsinmi?</span>
            <button type="button" className="gv-ochir" disabled={band} onClick={ochir}>Ha, o‘chirish</button>
            <button type="button" className="gv-bekor" disabled={band} onClick={() => setOchirSorov(false)}>Bekor qilish</button>
          </div>
        ))}
      </div>
    </PastkiOyna>
  );
}

export default function Guvohnoma({ u, onUser }: { u: GuvohnomaEgasi; onUser: (user: any) => void }) {
  const [oyna, setOyna] = useState(false);
  const [q, setQ] = useState<Qurilmada>(() => qurilmadanOqi(u.id));
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  const gv = u.guvohnoma?.berilgan && Array.isArray(u.guvohnoma.toifalar) ? u.guvohnoma : null;
  const autostart = !!u.autostartBilan;

  const belgila = async (v: boolean) => {
    if (!gv) return;
    setBand(true);
    setXato('');
    try {
      const r = await api.guvohnomaSaqla({ berilgan: gv.berilgan, toifalar: gv.toifalar, autostart: v });
      onUser(r.user);
    } catch (e: any) {
      setXato(e?.message || 'Saqlab bo‘lmadi');
    }
    setBand(false);
  };

  return (
    <section className="gv-bolim">
      <div className="gv-bolim-bosh">
        <h2><IdCard aria-hidden="true" /> Haydovchilik guvohnomam</h2>
        {gv && (
          <button type="button" className="gv-tahrir" onClick={() => setOyna(true)}>
            <Pencil aria-hidden="true" /> Tahrirlash
          </button>
        )}
      </div>

      {!gv ? (
        <div className="gv-bosh">
          <Karta u={u} gv={{ berilgan: '', toifalar: [] }} q={{}} namuna />
          <p>Guvohnomani olgan bo‘lsangiz — ma’lumotlarini kiriting: bu yerda xuddi guvohnomangizdagidek ko‘rinadi.</p>
          <button type="button" className="gv-qosh" onClick={() => setOyna(true)}>
            <IdCard aria-hidden="true" /> Guvohnomani qo‘shish
          </button>
        </div>
      ) : (
        <>
          <Karta u={u} gv={gv} q={q} />
          <div className="gv-izoh"><Rotate3d aria-hidden="true" /> Kartani bosing — orqa tomoni ko‘rinadi</div>
          {autostart ? (
            <div className="gv-autostart on">
              <BadgeCheck aria-hidden="true" />
              <span>Autostart ilovasidan foydalanib oldim</span>
              <button type="button" disabled={band} onClick={() => belgila(false)}>Bekor qilish</button>
            </div>
          ) : (
            <button type="button" className="gv-autostart" disabled={band} onClick={() => belgila(true)}>
              <BadgeCheck aria-hidden="true" /> Autostart ilovasidan foydalanib oldim
            </button>
          )}
          <p className="gv-autostart-izoh">
            {autostart ? 'Rahmat! Reytingda ismingiz yonida ✓ belgisi ko‘rinadi.' : 'Bosing — reytingda ismingiz yonida ✓ belgisi chiqadi.'}
          </p>
          {xato && <div className="gv-xato" role="alert">{xato}</div>}
        </>
      )}

      {oyna && (
        <Tahrir u={u} gv={gv} q={q} onClose={() => setOyna(false)}
          onSaqlandi={(user) => { setQ(qurilmadanOqi(u.id)); onUser(user); setOyna(false); }} />
      )}
    </section>
  );
}
