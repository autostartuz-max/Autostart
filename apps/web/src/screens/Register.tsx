import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { api, setToken } from '../api';
import { mobilIlova } from '../native';
import RozilikOynasi, { type HujjatKod } from '../components/RozilikOynasi';
import '../auth.css';

/** keyin — ro'yxatdan o'tgach ochiladigan sahifa (saytning bosh sahifasida tarif tanlangan bo'lsa — /tariflar) */
export default function Register({ onAuthed, onHome, keyin = '/' }: { onAuthed: () => void; onHome?: () => void; keyin?: string }) {
  const nav = useNavigate();
  // Promokod maydoni faqat ilovada — saytdagi forma avvalgidek qoladi
  const mobil = mobilIlova();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+998');
  const [password, setPassword] = useState('');
  const [promo, setPromo] = useState('');
  const [err, setErr] = useState('');
  const [bad, setBad] = useState(''); // qaysi qator xato — o'sha ajratib ko'rsatiladi
  const [rozi, setRozi] = useState(false);
  // Ilova: hujjatlar shu ekranning o'zida ochiladi (havola formadan chiqarib yubormasin) —
  // maxfiylik siyosati o'qilib, "Tanishdim va roziman" bosilgandagina rozilik belgilanadi
  const [hujjat, setHujjat] = useState<HujjatKod | null>(null);
  const hujjatniOch = (k: HujjatKod) => (e: React.MouseEvent) => {
    if (!mobil) return; // saytda havola yangi oynada ochiladi (avvalgidek)
    e.preventDefault();
    setHujjat(k);
  };
  const [busy, setBusy] = useState(false);
  const inpClass = (f: string) => 'auth-inp' + (bad === f ? ' bad' : '');

  // Telefon: 9 ta raqam (90XXXXXXX) yoki 998 bilan 12 ta — serverdagi normPhone bilan bir xil
  const telefonToOgri = (p: string) => {
    const d = p.replace(/\D/g, '');
    return d.length === 9 || (d.length === 12 && d.startsWith('998'));
  };

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErr('');
    setBad('');

    if (!name.trim()) { setBad('name'); return setErr('Ismingizni kiriting'); }
    if (!telefonToOgri(phone)) {
      setBad('phone');
      return setErr('Telefon raqami noto‘g‘ri. +998 va 9 ta raqam kiriting');
    }
    if (!password) { setBad('password'); return setErr('Parol kiriting'); }
    if (password.length < 4) { setBad('password'); return setErr('Parol kamida 4 ta belgidan iborat bo‘lsin'); }
    if (!rozi) {
      if (mobil) setHujjat('maxfiylik');
      return setErr('Davom etish uchun shartlarga rozilik bildiring');
    }

    setBusy(true);
    try {
      // Bo'sh promokod yuborilmaydi (api.register) — saytdagi so'rov o'zgarmaydi
      const r = await api.register(name, phone, password, '', mobil ? promo.trim() : '');
      setToken(r.token);
      onAuthed();
      nav(keyin, { replace: true });
    } catch (e: any) {
      // Server kodni topmasa (400) — xato aynan promokod qatorida ko'rsatiladi
      if (mobil && /promokod/i.test(e?.message || '')) setBad('promo');
      setErr(e.message || 'Ro‘yxatdan o‘tishda xato');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={submit}>
        {onHome && (
          <button type="button" className="auth-back" onClick={onHome}>
            <ChevronLeft size={17} /> Bosh sahifa
          </button>
        )}

        <h1 className="auth-title">Ro‘yxatdan o‘tish</h1>

        <label className="auth-lab">Ism <span className="auth-req">*</span></label>
        <input className={inpClass('name')} name="name" autoComplete="name" required placeholder="Ismingizni kiriting"
          value={name} onChange={(e) => { setName(e.target.value); setBad(''); }} />

        <label className="auth-lab">Telefon <span className="auth-req">*</span></label>
        <input className={inpClass('phone')} type="tel" name="phone" autoComplete="tel" inputMode="tel" required
          placeholder="+998 90 123 45 67" value={phone} onChange={(e) => { setPhone(e.target.value); setBad(''); }} />

        <label className="auth-lab">Parol <span className="auth-req">*</span></label>
        <input className={inpClass('password')} type="password" name="new-password" autoComplete="new-password" required
          placeholder="Kamida 4 ta belgi" value={password} onChange={(e) => { setPassword(e.target.value); setBad(''); }} />

        {/* Do'stining promokodi bilan kelgan Autostart maktabida chegirma oladi, kod egasi — ball.
            Katta harfga server o'zi o'giradi: yozish paytida o'zgartirilsa Android klaviaturasi adashadi */}
        {mobil && (
          <>
            <label className="auth-lab" htmlFor="royxat-promo">Promokod (ixtiyoriy)</label>
            <input id="royxat-promo" className={inpClass('promo')} name="promo" autoComplete="off"
              autoCapitalize="characters" autoCorrect="off" spellCheck={false} maxLength={20}
              placeholder="Do‘stingiz bergan kod"
              value={promo} onChange={(e) => { setPromo(e.target.value); setBad(''); }} />
            <div className="auth-hint">Kod bilan Autostart maktabiga yozilsangiz — chegirma olasiz</div>
          </>
        )}

        {/* Rozilik: ma'lumot reklama/xabarnoma uchun ham ishlatilgani sababli majburiy */}
        <label className="auth-rozi">
          <input
            type="checkbox"
            checked={rozi}
            onChange={(e) => {
              // Ilovada belgilash — avval maxfiylik siyosatini o'qib tasdiqlash
              if (mobil && e.target.checked) { setHujjat('maxfiylik'); return; }
              setRozi(e.target.checked);
              setBad('');
            }}
          />
          <span>
            Men <a href="/hujjat/maxfiylik" target="_blank" rel="noopener noreferrer" onClick={hujjatniOch('maxfiylik')}>maxfiylik siyosati</a>,{' '}
            <a href="/hujjat/shartlar" target="_blank" rel="noopener noreferrer" onClick={hujjatniOch('shartlar')}>foydalanish shartlari</a> va{' '}
            <a href="/hujjat/oferta" target="_blank" rel="noopener noreferrer" onClick={hujjatniOch('oferta')}>ommaviy oferta</a> bilan
            tanishdim va rozilik bildiraman. Xizmat yangiliklari va takliflari haqida xabar
            yuborilishiga roziman.
          </span>
        </label>

        {err && <div className="auth-err">{err}</div>}

        <button className="auth-btn" type="submit" disabled={busy}>
          {busy ? 'Yuborilmoqda…' : 'Ro‘yxatdan o‘tish'}
        </button>

        <div className="auth-alt">
          Akkountingiz bormi?{' '}
          <span className="auth-link" onClick={() => nav('/kirish')}>Kirish</span>
        </div>
      </form>
      {hujjat && (
        <RozilikOynasi
          boshlangich={hujjat}
          onClose={() => setHujjat(null)}
          onRozi={() => { setRozi(true); setErr(''); }}
        />
      )}
    </div>
  );
}
