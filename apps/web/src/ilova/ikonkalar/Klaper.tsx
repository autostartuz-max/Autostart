import { useId } from 'react';
import './test2.css';

/*
 * Video darsliklar kartochkasi ikonkasi (2026-12-05): ko'k kino-klaper, old yuzasida sariq "play".
 * Boshqa ikonkalar kabi o'ng-past burchakda, 3D (old yuzasi va qalinligi alohida). Yuqori tayoqcha ochiq turadi
 * va vaqti-vaqti bilan "chiq" etib yopiladi (ilv-ani — faqat karta ekranda bo'lsa).
 * Tayoqcha o'qi pastda (y=40): 360px telefonda ham sarlavhaning 2-qatori ("darsliklar") ustiga chiqmaydi.
 */
const CHIZIQLAR = [0, 1, 2, 3, 4, 5];

export default function Klaper() {
  const id = useId();
  const u = (n: string) => 'url(#' + id + n + ')';
  return (
    <span className="ilv-joy ilv-joy-klaper" aria-hidden="true">
      <svg className="ilv-ikonka" viewBox="0 0 100 90" width="100%" height="100%">
        <defs>
          <linearGradient id={id + 't'} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#5b97ff" />
            <stop offset="1" stopColor="#2457d4" />
          </linearGradient>
          <linearGradient id={id + 's'} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffe36e" />
            <stop offset="1" stopColor="#ffb300" />
          </linearGradient>
          <clipPath id={id + 'p'}><rect x="14" y="40" width="78" height="10" rx="2.5" /></clipPath>
          <clipPath id={id + 'y'}><rect x="14" y="30.5" width="78" height="9.5" rx="2.5" /></clipPath>
        </defs>

        {/* Taxta: qalinligi (pastki qirra) va old yuzasi */}
        <rect x="14" y="53" width="78" height="34" rx="7" fill="#173d9e" />
        <rect x="14" y="49" width="78" height="34" rx="7" fill={u('t')} />
        <rect x="19" y="54" width="68" height="5" rx="2.5" fill="#ffffff" opacity=".16" />
        {/* Play */}
        <circle cx="53" cy="67" r="11" fill={u('s')} />
        <path d="M49.4 60.8 59.8 67 49.4 73.2Z" fill="#1f4fc4" stroke="#1f4fc4" strokeWidth="1.6" strokeLinejoin="round" />

        {/* Pastki (qo'zg'almas) yo'l-yo'l tayoqcha */}
        <rect x="14" y="40" width="78" height="10" rx="2.5" fill="#f8fafc" />
        <g clipPath={u('p')}>
          {CHIZIQLAR.map((i) => (
            <path key={i} d={`M${18 + i * 15} 40h8l-6 10h-8Z`} fill="#1e293b" />
          ))}
        </g>

        {/* Yuqori tayoqcha — chap uchidagi o'q atrofida ochilib-yopiladi */}
        <g className="ilv-ani ilv-klaper-tayoq">
          <rect x="14" y="30.5" width="78" height="9.5" rx="2.5" fill="#f8fafc" />
          <g clipPath={u('y')}>
            {CHIZIQLAR.map((i) => (
              <path key={i} d={`M${12 + i * 15} 30.5h8l6 9.5h-8Z`} fill="#1e293b" />
            ))}
          </g>
        </g>
        <circle cx="17" cy="40" r="2.6" fill="#94a3b8" />
      </svg>
    </span>
  );
}
