import { useId } from 'react';
import './test2.css';

/*
 * Smart darslar kartochkasi ikonkasi (2026-12-03): binafsha ekran, o'rtasida oq "play" va yonida uchqunlar
 * (AI bilan tayyorlangan video dars). Boshqa ikonkalar kabi o'ng-past burchakda, 3D soyali.
 * Uchqunlar vaqti-vaqti bilan yonib-o'chadi (ilv-ani — faqat karta ekranda bo'lsa).
 */
export default function SmartEkran() {
  const id = useId();
  const u = (n: string) => 'url(#' + id + n + ')';
  return (
    <span className="ilv-joy ilv-joy-smart" aria-hidden="true">
      <svg className="ilv-ikonka" viewBox="0 0 100 90" width="100%" height="100%">
        <defs>
          <linearGradient id={id + 'e'} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#9b7bff" />
            <stop offset="1" stopColor="#5a35d6" />
          </linearGradient>
          <linearGradient id={id + 'q'} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4a2bb8" />
            <stop offset="1" stopColor="#331d86" />
          </linearGradient>
          <linearGradient id={id + 'u'} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff3a0" />
            <stop offset="1" stopColor="#ffc21a" />
          </linearGradient>
        </defs>
        {/* Ekran: qalinligi (pastki qirra) va old yuzasi */}
        <rect x="8" y="24" width="74" height="54" rx="12" fill={u('q')} />
        <rect x="8" y="19" width="74" height="54" rx="12" fill={u('e')} />
        <rect x="14" y="25" width="62" height="10" rx="5" fill="#ffffff" opacity=".16" />
        {/* Play */}
        <circle cx="45" cy="46" r="15" fill="#ffffff" opacity=".95" />
        <path d="M41 38.5 53 46 41 53.5Z" fill="#5a35d6" />
        {/* Uchqunlar */}
        <g className="ilv-smart-uchqun">
          <path d="M84 4 86.6 11.4 94 14 86.6 16.6 84 24 81.4 16.6 74 14 81.4 11.4Z" fill={u('u')} />
          <path d="M94 28 95.3 31.7 99 33 95.3 34.3 94 38 92.7 34.3 89 33 92.7 31.7Z" fill={u('u')} />
        </g>
      </svg>
    </span>
  );
}
