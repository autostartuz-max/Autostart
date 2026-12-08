import { useId } from 'react';
import './test2.css';

/*
 * Simulyator kartochkasi ikonkasi (2026-12-08): avtomobil ruli — kumush halqa, tepasida sariq belgi, o'rtasida qizil gupchak.
 * Boshqa ikonkalar kabi o'ng-past burchakda, 3D (qalinligi pastki qirrada). Rul chapga-o'ngga buriladi
 * (ilv-ani — faqat karta ekranda bo'lsa).
 */
export default function Rul() {
  const id = useId();
  const u = (n: string) => 'url(#' + id + n + ')';
  return (
    <span className="ilv-joy ilv-joy-rul" aria-hidden="true">
      <svg className="ilv-ikonka" viewBox="0 0 100 100" width="100%" height="100%">
        <defs>
          <linearGradient id={id + 'h'} x1="0" y1="0" x2="0.5" y2="1">
            <stop offset="0" stopColor="#f3f6fb" />
            <stop offset="0.5" stopColor="#b9c3d3" />
            <stop offset="1" stopColor="#7f8ba0" />
          </linearGradient>
          <linearGradient id={id + 'k'} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e6ebf3" />
            <stop offset="1" stopColor="#8d99ad" />
          </linearGradient>
          <radialGradient id={id + 'g'} cx="0.38" cy="0.32" r="0.8">
            <stop offset="0" stopColor="#ff8a7d" />
            <stop offset="0.55" stopColor="#e5483f" />
            <stop offset="1" stopColor="#b91f26" />
          </radialGradient>
        </defs>

        {/* Qalinligi (aylanmaydi): halqaning pastga siljigan to'q nusxasi */}
        <circle cx="50" cy="53.5" r="38" fill="none" stroke="#4a5567" strokeWidth="13" />

        <g className="ilv-ani ilv-rul-bur">
          {/* Uchta kegay */}
          <path d="M16 46Q34 43 50 43T84 46L82 57Q66 54 60 60L55.5 86H44.5L40 60Q34 54 18 57Z" fill={u('k')} />
          <path d="M16.6 49.5Q34 46.4 50 46.4T83.4 49.5" fill="none" stroke="#ffffff" strokeOpacity=".7" strokeWidth="1.8" strokeLinecap="round" />
          {/* Halqa, yaltirashi va tepasidagi sariq belgi */}
          <circle cx="50" cy="50" r="38" fill="none" stroke={u('h')} strokeWidth="13" />
          <path d="M17.5 41A34.5 34.5 0 0 1 41 17.5" fill="none" stroke="#ffffff" strokeOpacity=".85" strokeWidth="3" strokeLinecap="round" />
          <path d="M42.7 12.7A38 38 0 0 1 57.3 12.7" fill="none" stroke="#ffd60a" strokeWidth="13" />
          <path d="M40.6 13.1A38 38 0 0 1 42.9 12.7M57.1 12.7A38 38 0 0 1 59.4 13.1" fill="none" stroke="#c98f00" strokeWidth="13" />
          {/* Gupchak */}
          <circle cx="50" cy="51.5" r="14" fill="#7d1219" />
          <circle cx="50" cy="50" r="14" fill={u('g')} />
          <path d="M42.5 45.5A9 9 0 0 1 49 41.4" fill="none" stroke="#ffffff" strokeOpacity=".75" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      </svg>
    </span>
  );
}
