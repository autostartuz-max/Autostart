import type { ReactNode } from 'react';
import { mediaUrl } from '../api';
import './avatar.css';

/**
 * Tayyor avatarlar (2026-12-03, @Hisobchi: "Avatar tanlashni yoki shaxsiy 3x4 fotosini qo'yishni o'ylab... mashhur
 * avatarlar, qizlarga o'ziga moslardan"). Haqiqiy odamlar rasmi ishlatilmaydi (mualliflik va shaxsiy tasvir huquqi) —
 * hammasi o'zimiz chizgan obrazlar: poygachi, agent, haydovchi va h.k. Kalitlar server bilan bir xil
 * (apps/api/src/routes/darslar.ts → AVATAR_KALITLAR). Bazada "preset:<kalit>", o'z rasmi — "/api/avatar/<id>?v=…".
 */
const TERI = ['#f2c7a5', '#e0a77f', '#c98d63'];

/** Umumiy qolip: rangli doira foni, yelka (kiyim), bo'yin va bosh; ustidan sochi/aksessuarlari */
function Qolip({ fon, kiyim, teri = TERI[0], children, ost }: { fon: string; kiyim: string; teri?: string; children?: ReactNode; ost?: ReactNode }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="32" fill={fon} />
      <clipPath id="av-doira"><circle cx="32" cy="32" r="32" /></clipPath>
      <g clipPath="url(#av-doira)">
        {ost}
        <path d="M8 66c0-12.7 10.7-21 24-21s24 8.3 24 21z" fill={kiyim} />
        <rect x="27" y="36" width="10" height="10" rx="4" fill={teri} />
        <ellipse cx="32" cy="28" rx="11.5" ry="13" fill={teri} />
        {children}
      </g>
    </svg>
  );
}
const Kozlar = ({ y = 29 }: { y?: number }) => (
  <>
    <circle cx="27.6" cy={y} r="1.5" fill="#2b2523" />
    <circle cx="36.4" cy={y} r="1.5" fill="#2b2523" />
    <path d={`M28.5 ${y + 6.2}q3.5 2.6 7 0`} stroke="#9a4d3a" strokeWidth="1.5" fill="none" strokeLinecap="round" />
  </>
);
const KoraKozoynak = ({ y = 28.5 }: { y?: number }) => (
  <>
    <rect x="21.5" y={y - 3} width="9" height="6" rx="2.5" fill="#15181d" />
    <rect x="33.5" y={y - 3} width="9" height="6" rx="2.5" fill="#15181d" />
    <path d={`M30.5 ${y - 1}h3`} stroke="#15181d" strokeWidth="1.6" />
    <path d={`M28.8 ${y + 6.5}q3.2 1.6 6.4 0`} stroke="#9a4d3a" strokeWidth="1.5" fill="none" strokeLinecap="round" />
  </>
);

export const AVATARLAR: { kalit: string; nom: string; rasm: ReactNode }[] = [
  {
    kalit: 'poygachi', nom: 'Poygachi',
    rasm: (
      <Qolip fon="#ffd8d3" kiyim="#e03131">
        <path d="M18 31c0-10 6.3-17 14-17s14 7 14 17v3H18z" fill="#e03131" />
        <rect x="20" y="24" width="24" height="9" rx="4.5" fill="#1d2333" />
        <rect x="22" y="25.5" width="9" height="2.2" rx="1.1" fill="#ffffff" opacity=".45" />
        <path d="M24 16h16" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" opacity=".8" />
        <path d="M20 52h24" stroke="#ffffff" strokeWidth="3" />
      </Qolip>
    ),
  },
  {
    kalit: 'agent', nom: 'Agent',
    rasm: (
      <Qolip fon="#d7dde8" kiyim="#1c2230">
        <path d="M20.5 25c0-8 5-12.5 11.5-12.5S43.5 17 43.5 25c-3-3.4-7.3-5-11.5-5s-8.5 1.6-11.5 5z" fill="#2f2622" />
        <KoraKozoynak />
        <path d="M26 46l6 7 6-7" fill="#ffffff" />
        <path d="M31 47.5h2l1 9h-4z" fill="#111" />
      </Qolip>
    ),
  },
  {
    kalit: 'haydovchi', nom: 'Haydovchi',
    rasm: (
      <Qolip fon="#cfe9ff" kiyim="#2b2f3a" teri={TERI[1]}>
        <path d="M21 23c1-7 5.5-10.5 11-10.5S42 16 43 23c-3.5-2-7-2.6-11-2.6S24.5 21 21 23z" fill="#3a2a22" opacity=".25" />
        <KoraKozoynak />
        <path d="M27 46l5 6 5-6" fill="#e9ecef" />
      </Qolip>
    ),
  },
  {
    kalit: 'taksist', nom: 'Taksist',
    rasm: (
      <Qolip fon="#fff3bf" kiyim="#f2b705" teri={TERI[1]}>
        <path d="M19 23c0-6.6 5.8-11 13-11s13 4.4 13 11z" fill="#212529" />
        <path d="M17 23.5h30" stroke="#212529" strokeWidth="3" strokeLinecap="round" />
        {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={21 + i * 4.6} y="16" width="2.3" height="2.3" fill={i % 2 ? '#fcc419' : '#ffffff'} />)}
        <Kozlar y={30} />
      </Qolip>
    ),
  },
  {
    kalit: 'motochi', nom: 'Motochi',
    rasm: (
      <Qolip fon="#d3f9d8" kiyim="#2b8a3e">
        <path d="M17 34c0-12 6.7-21 15-21s15 9 15 21v4H17z" fill="#212529" />
        <path d="M21 27c2-6 6-9 11-9s9 3 11 9z" fill="#495057" />
        <rect x="21" y="26" width="22" height="9" rx="3" fill="#74c0fc" opacity=".85" />
        <path d="M23 28h7" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" opacity=".8" />
      </Qolip>
    ),
  },
  {
    kalit: 'yukchi', nom: 'Yuk mashinasi haydovchisi',
    rasm: (
      <Qolip fon="#ffe8cc" kiyim="#1971c2" teri={TERI[2]}>
        <path d="M20 22c0-6 5.4-10 12-10s12 4 12 10z" fill="#e8590c" />
        <path d="M30 21.5h17" stroke="#e8590c" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M21.5 33c1.5 6 5.5 9 10.5 9s9-3 10.5-9c-2 2-5 3-10.5 3s-8.5-1-10.5-3z" fill="#3b2a20" />
        <circle cx="27.6" cy="28.5" r="1.5" fill="#2b2523" />
        <circle cx="36.4" cy="28.5" r="1.5" fill="#2b2523" />
        <path d="M20 50l6-4M44 50l-6-4" stroke="#a5d8ff" strokeWidth="2.4" />
      </Qolip>
    ),
  },
  {
    kalit: 'talaba', nom: 'Talaba',
    rasm: (
      <Qolip fon="#e5dbff" kiyim="#7048e8">
        <path d="M20.5 24c0-7.5 5-12 11.5-12s11.5 4.5 11.5 12c-2.5-2.6-7-4-11.5-4s-9 1.4-11.5 4z" fill="#3b2a20" />
        <path d="M19 18.5 32 13l13 5.5L32 24z" fill="#212529" />
        <path d="M41 20v6" stroke="#fcc419" strokeWidth="1.6" />
        <Kozlar />
      </Qolip>
    ),
  },
  {
    kalit: 'futbolchi', nom: 'Futbolchi',
    rasm: (
      <Qolip fon="#c5f6fa" kiyim="#1098ad" teri={TERI[1]}>
        <path d="M20.5 24c0-7.5 5-12 11.5-12s11.5 4.5 11.5 12c-3-2-7-3-11.5-3s-8.5 1-11.5 3z" fill="#1f1a17" />
        <Kozlar />
        <text x="32" y="60" textAnchor="middle" fontSize="11" fontWeight="900" fill="#ffffff" fontFamily="Arial, sans-serif">10</text>
      </Qolip>
    ),
  },
  {
    kalit: 'ustoz', nom: 'Ustoz',
    rasm: (
      <Qolip fon="#e9ecef" kiyim="#495057">
        <path d="M21 22c1.5-6 5.6-9.5 11-9.5s9.5 3.5 11 9.5c-2-1-4-1.5-5.5-1.5-1.8-1.8-3.6-2.5-5.5-2.5s-3.7.7-5.5 2.5c-1.5 0-3.5.5-5.5 1.5z" fill="#adb5bd" />
        <circle cx="27.6" cy="29" r="3.6" fill="none" stroke="#343a40" strokeWidth="1.4" />
        <circle cx="36.4" cy="29" r="3.6" fill="none" stroke="#343a40" strokeWidth="1.4" />
        <path d="M31.2 29h1.6" stroke="#343a40" strokeWidth="1.4" />
        <circle cx="27.6" cy="29" r="1.2" fill="#2b2523" />
        <circle cx="36.4" cy="29" r="1.2" fill="#2b2523" />
        <path d="M27 36.5q5 2.4 10 0" stroke="#868e96" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M27 46l5 6 5-6" fill="#ffffff" />
      </Qolip>
    ),
  },
  {
    kalit: 'qiz-haydovchi', nom: 'Haydovchi qiz',
    rasm: (
      <Qolip fon="#ffdeeb" kiyim="#d6336c"
        ost={<path d="M17 48c-2-14 2-30 15-31s17 17 15 31z" fill="#4a2c20" />}>
        <path d="M20.5 26c0-8.5 5-13.5 11.5-13.5S43.5 17.5 43.5 26c-4-5-9-6-11.5-6-3 0-8 1.5-11.5 6z" fill="#4a2c20" />
        <KoraKozoynak />
        <circle cx="24" cy="34" r="1.6" fill="#ff8787" opacity=".6" />
      </Qolip>
    ),
  },
  {
    kalit: 'qiz-poygachi', nom: 'Poygachi qiz',
    rasm: (
      <Qolip fon="#f3d9fa" kiyim="#ae3ec9"
        ost={<path d="M38 30c6 2 9 8 8 18l-6-2c1-6-1-10-4-12z" fill="#e8590c" />}>
        <path d="M18 31c0-10 6.3-17 14-17s14 7 14 17v3H18z" fill="#f783ac" />
        <rect x="20" y="24" width="24" height="9" rx="4.5" fill="#1d2333" />
        <rect x="22" y="25.5" width="9" height="2.2" rx="1.1" fill="#ffffff" opacity=".45" />
        <circle cx="32" cy="18" r="2.4" fill="#ffffff" />
      </Qolip>
    ),
  },
  {
    kalit: 'qiz-talaba', nom: 'Talaba qiz',
    rasm: (
      <Qolip fon="#d0ebff" kiyim="#1c7ed6"
        ost={<path d="M18 46c-1-13 3-28 14-28s15 15 14 28z" fill="#2b1d16" />}>
        <path d="M20.5 26c0-8.5 5-13.5 11.5-13.5S43.5 17.5 43.5 26c-2.5-4-7-6.5-11.5-6.5S23 22 20.5 26z" fill="#2b1d16" />
        <circle cx="42" cy="17" r="3.4" fill="#fa5252" />
        <Kozlar />
        <circle cx="24.5" cy="33.5" r="1.6" fill="#ff8787" opacity=".55" />
        <circle cx="39.5" cy="33.5" r="1.6" fill="#ff8787" opacity=".55" />
      </Qolip>
    ),
  },
  {
    kalit: 'qiz-romol', nom: 'Ro‘molli qiz',
    rasm: (
      <Qolip fon="#d3f9d8" kiyim="#37b24d"
        ost={<path d="M16 58c0-26 7-42 16-42s16 16 16 42z" fill="#0ca678" />}>
        <path d="M19 30c0-11 5.8-17.5 13-17.5S45 19 45 30c0 4-1 7-2.5 9.5L32 43l-10.5-3.5C20 37 19 34 19 30zm4.5 1c0 6 3.8 10 8.5 10s8.5-4 8.5-10-3.8-10.5-8.5-10.5-8.5 4.5-8.5 10.5z" fill="#0ca678" />
        <Kozlar y={30} />
      </Qolip>
    ),
  },
  {
    kalit: 'qiz-ustoz', nom: 'Ustoz ayol',
    rasm: (
      <Qolip fon="#fff0f6" kiyim="#a61e4d" teri={TERI[1]}>
        <path d="M20.5 26c0-8.5 5-13.5 11.5-13.5S43.5 17.5 43.5 26c-1-3-3-5.5-5.5-6.5 1 2.5 0 3.5-6 3.5s-7-1-6-3.5c-2.5 1-4.5 3.5-5.5 6.5z" fill="#5c3b2e" />
        <circle cx="32" cy="12.5" r="4.4" fill="#5c3b2e" />
        <circle cx="27.6" cy="29" r="3.4" fill="none" stroke="#a61e4d" strokeWidth="1.3" />
        <circle cx="36.4" cy="29" r="3.4" fill="none" stroke="#a61e4d" strokeWidth="1.3" />
        <path d="M31 29h2" stroke="#a61e4d" strokeWidth="1.3" />
        <circle cx="27.6" cy="29" r="1.2" fill="#2b2523" />
        <circle cx="36.4" cy="29" r="1.2" fill="#2b2523" />
        <path d="M28.6 35.6q3.4 2.4 6.8 0" stroke="#c2255c" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      </Qolip>
    ),
  },
];
const PRESET = new Map(AVATARLAR.map((a) => [a.kalit, a]));

/**
 * Avatar: tayyor obraz (preset:…), yuklangan rasm (/api/avatar/…) yoki ismning bosh harfi (avatar tanlanmagan).
 * className — o'lcham va doira shakli tashqaridan beriladi.
 */
export function Avatar({ url, ism, className }: { url?: string | null; ism?: string; className?: string }) {
  const kl = 'avatar' + (className ? ' ' + className : '');
  if (url?.startsWith('preset:')) {
    const a = PRESET.get(url.slice(7));
    if (a) return <span className={kl + ' avatar-preset'}>{a.rasm}</span>;
  }
  if (url && url.startsWith('/api/')) {
    return <span className={kl + ' avatar-rasm'}><img src={mediaUrl(url)} alt="" loading="lazy" decoding="async" /></span>;
  }
  const harf = (Array.from((ism || '').trim())[0] || '?').toUpperCase();
  return <span className={kl + ' avatar-harf'}>{harf}</span>;
}
