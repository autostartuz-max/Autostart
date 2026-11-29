import type { CSSProperties } from 'react';
import { useKamHarakat } from './komponentlar/useKorinish';
import './fasl.css';

/**
 * Fasliy bezak (2026-11-30, @Hisobchi: "dasturni faslga qarab almashtirish — Duolingo qishga moslashyapti,
 * dekabr kelyapti; qor parchasi, kuzda barglar, bahorda gullar"). Bosh sahifa tepasida yengil yog'adi,
 * qishda "Test yechish" kartasida qor qalpog'i. Fasl Toshkent sanasi bo'yicha; yozda bezak yo'q.
 * "Harakatni kamaytirish" yoqilgan bo'lsa yog'ish ko'rsatilmaydi. Sinov uchun: localStorage yhq_fasl.
 */
export type Fasl = 'qish' | 'bahor' | 'yoz' | 'kuz';

export function joriyFasl(d = new Date()): Fasl {
  try {
    const o = localStorage.getItem('yhq_fasl');
    if (o === 'qish' || o === 'bahor' || o === 'yoz' || o === 'kuz') return o;
  } catch { /* yo'q */ }
  const oy = new Date(d.getTime() + 5 * 3600_000).getUTCMonth() + 1; // Toshkent vaqti
  return oy === 12 || oy <= 2 ? 'qish' : oy <= 5 ? 'bahor' : oy <= 8 ? 'yoz' : 'kuz';
}

/** Takrorlanadigan "tasodif" (har chizishda bir xil joy) */
const tas = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function QorParcha() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none">
        {[0, 60, 120].map((a) => (
          <g key={a} transform={`rotate(${a} 12 12)`}>
            <path d="M12 2.5V21.5" />
            <path d="M12 6 9.6 3.8M12 6l2.4-2.2M12 18l-2.4 2.2M12 18l2.4 2.2" />
          </g>
        ))}
      </g>
    </svg>
  );
}

function Barg({ rang }: { rang: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.2C17.6 6.4 19.6 12.6 12.4 21.2 5 12.8 6.6 6.4 12 2.2Z" fill={rang} />
      <path d="M12.2 5.5C12.6 10 12.6 15 12.3 21.8" stroke="rgba(0,0,0,.25)" strokeWidth="1.1" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function Gul({ rang }: { rang: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="12" cy="6.6" rx="3.6" ry="5" fill={rang} transform={`rotate(${a} 12 12)`} />
      ))}
      <circle cx="12" cy="12" r="2.6" fill="#facc15" />
    </svg>
  );
}

const BARG_RANG = ['#e8833a', '#d9532b', '#c9a227', '#b5562a'];
const GUL_RANG = ['#f9a8d4', '#fbcfe8', '#f472b6', '#fde2ef'];

/** Tepadan yog'adigan qatlam (qor / barg / gul) */
export function FaslYogish({ fasl }: { fasl: Fasl }) {
  const kamHarakat = useKamHarakat();
  if (fasl === 'yoz' || kamHarakat) return null;
  const soni = fasl === 'qish' ? 16 : fasl === 'kuz' ? 9 : 11;
  return (
    <div className={'fasl-yogish fasl-' + fasl} aria-hidden="true">
      {Array.from({ length: soni }, (_, i) => {
        const style = {
          '--x': `${(tas(i, 1) * 96 + 2).toFixed(1)}%`,
          '--d': `${(fasl === 'qish' ? 9 : 12) + tas(i, 2) * 8}s`,
          '--k': `${-(tas(i, 3) * 18).toFixed(1)}s`,
          '--s': `${(fasl === 'qish' ? 9 : 14) + tas(i, 4) * (fasl === 'qish' ? 9 : 8)}px`,
          '--o': `${(tas(i, 5) * 2 - 1) * 26}px`,
          '--r': `${(tas(i, 6) * 2 - 1) * 320}deg`,
          '--q': `${0.55 + tas(i, 7) * 0.4}`,
        } as CSSProperties;
        return (
          <span key={i} className="fasl-zarra" style={style}>
            <span className="fasl-chayqal">
              {fasl === 'qish' ? <QorParcha /> : fasl === 'kuz' ? <Barg rang={BARG_RANG[i % BARG_RANG.length]} /> : <Gul rang={GUL_RANG[i % GUL_RANG.length]} />}
            </span>
          </span>
        );
      })}
    </div>
  );
}

/** Qishda kartaning tepa chetidagi qor qalpog'i (karta o'ramining ichida, mutlaq joylashadi) */
export function QorQalpoq() {
  return (
    <svg className="fasl-qalpoq" viewBox="0 0 360 26" preserveAspectRatio="none" aria-hidden="true">
      <path
        d="M0 15C12 8 22 19 36 14 50 8 58 20 74 15 90 9 96 21 114 16 130 10 138 21 156 15 174 8 182 20 200 15 218 9 226 21 244 16 262 10 268 21 286 15 302 8 312 20 328 15 342 9 352 17 360 13V0H0Z"
        fill="#ffffff"
      />
      <path
        d="M0 15C12 8 22 19 36 14 50 8 58 20 74 15 90 9 96 21 114 16 130 10 138 21 156 15 174 8 182 20 200 15 218 9 226 21 244 16 262 10 268 21 286 15 302 8 312 20 328 15 342 9 352 17 360 13"
        fill="none" stroke="#d6e6f5" strokeWidth="1.6"
      />
    </svg>
  );
}
