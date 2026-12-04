import { useId } from 'react';
import './test2.css';

/*
 * Testlarga video izohlar kartochkasi ikonkasi (2026-12-05): biroz qiyshaygan test varag'i (to'g'ri ✓, xato ✕
 * javoblar) va uning ustida to'q sariq "play" pufakcha — savollarning video izohi. Karta sarlavhasi 3 qatorli,
 * shuning uchun varaq chapdan va tepadan bo'sh joy qoldiradi. Pufakcha vaqti-vaqti bilan "nafas oladi" (ilv-ani).
 */
export default function TestVideo() {
  const id = useId();
  const u = (n: string) => 'url(#' + id + n + ')';
  return (
    <span className="ilv-joy ilv-joy-test-video" aria-hidden="true">
      <svg className="ilv-ikonka" viewBox="0 0 100 96" width="100%" height="100%">
        <defs>
          <linearGradient id={id + 'q'} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#e8eef6" />
          </linearGradient>
          <linearGradient id={id + 'b'} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#5cb2ff" />
            <stop offset="1" stopColor="#2a76de" />
          </linearGradient>
          <linearGradient id={id + 'p'} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ff9a52" />
            <stop offset="1" stopColor="#e9481f" />
          </linearGradient>
          <clipPath id={id + 'v'}><rect x="14" y="14" width="54" height="70" rx="7" /></clipPath>
        </defs>

        {/* Test varag'i: qalinligi, old yuzasi, ko'k sarlavha qismi va javob qatorlari */}
        <g transform="rotate(-7 40 50)">
          <rect x="17" y="18" width="54" height="70" rx="7" fill="#b9c6d8" />
          <rect x="14" y="14" width="54" height="70" rx="7" fill={u('q')} />
          <g clipPath={u('v')}>
            <rect x="14" y="14" width="54" height="14" fill={u('b')} />
          </g>
          <rect x="21" y="19.3" width="24" height="3.6" rx="1.8" fill="#ffffff" opacity=".88" />

          <circle cx="24" cy="40" r="5.2" fill="#2fbf71" />
          <path d="M21.4 40.2 23.3 42.1 26.8 38.4" fill="none" stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="33" y="38" width="27" height="4.2" rx="2.1" fill="#c9d3e0" />

          <circle cx="24" cy="54" r="5.2" fill="#ff5a4e" />
          <path d="M21.9 51.9 26.1 56.1M26.1 51.9 21.9 56.1" fill="none" stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" />
          <rect x="33" y="52" width="22" height="4.2" rx="2.1" fill="#c9d3e0" />

          <circle cx="24" cy="68" r="4.4" fill="none" stroke="#c9d3e0" strokeWidth="2" />
          <rect x="33" y="66" width="18" height="4.2" rx="2.1" fill="#c9d3e0" />
        </g>

        {/* Video izoh pufakchasi: qalinligi va old yuzasi, ichida oq "play" */}
        <g className="ilv-ani ilv-tv-pufak">
          <path d="M61 53h28a11 11 0 0 1 11 11v14a11 11 0 0 1-11 11H72l-10 7 2-7h-3a11 11 0 0 1-11-11V64a11 11 0 0 1 11-11Z" fill="#b8361a" />
          <path d="M61 49h28a11 11 0 0 1 11 11v14a11 11 0 0 1-11 11H72l-10 7 2-7h-3a11 11 0 0 1-11-11V60a11 11 0 0 1 11-11Z" fill={u('p')} />
          <rect x="56" y="53" width="38" height="5" rx="2.5" fill="#ffffff" opacity=".2" />
          <path d="M70 59.5 82.5 67 70 74.5Z" fill="#ffffff" stroke="#ffffff" strokeWidth="2.2" strokeLinejoin="round" />
        </g>
      </svg>
    </span>
  );
}
