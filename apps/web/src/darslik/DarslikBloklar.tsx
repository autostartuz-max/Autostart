import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, Lightbulb, X } from 'lucide-react';
import { darslikRasmUrl, mediaUrl, type DarslikBelgilar, type DarslikBlok } from '../api';
import './darslik.css';

/**
 * Darslik darsi matni (2026-12-04): bloklar ketma-ketligi. Ilovadagi dars sahifasi va admin sahifasidagi
 * "Ilovada qanday ko'rinadi" oynasi shu bittasini ishlatadi — admin ko'rgani ilovadagisi bilan bir xil.
 * Ranglar --db-* o'zgaruvchilaridan (ilovada och yashil mavzu).
 */

/** Qator ichida: **qalin** → <b> */
function qalin(s: string): ReactNode {
  return s.split(/(\*\*[^*\n]+\*\*)/g).map((b, i) =>
    b.length > 4 && b.startsWith('**') && b.endsWith('**') ? <b key={i}>{b.slice(2, -2)}</b> : <Fragment key={i}>{b}</Fragment>,
  );
}

/** Bir nechta qator: bitta yangi qator — <br>, bo'sh qator — yangi xatboshi */
function xatboshilar(s: string, cls?: string) {
  return s.split(/\n{2,}/).map((p, i) => (
    <p key={i} className={cls}>
      {p.split('\n').map((q, j) => (
        <Fragment key={j}>
          {j > 0 && <br />}
          {qalin(q)}
        </Fragment>
      ))}
    </p>
  ));
}

export default function DarslikBloklar({
  bloklar,
  belgilar,
  admin = false,
}: {
  bloklar: DarslikBlok[];
  belgilar: DarslikBelgilar;
  /** Admin oldindan ko'rishida katalogda topilmagan belgi raqami qizil bilan ko'rsatiladi */
  admin?: boolean;
}) {
  const [katta, setKatta] = useState<{ src: string; izoh: string } | null>(null);

  // Kattalashtirilgan rasm: telefonning "orqaga" tugmasi (native.ts → 'ilova:orqaga') va Esc avval rasmni yopsin
  useEffect(() => {
    if (!katta) return;
    const tugma = (e: KeyboardEvent) => { if (e.key === 'Escape') setKatta(null); };
    const orqaga = (e: Event) => { e.preventDefault(); setKatta(null); };
    window.addEventListener('keydown', tugma);
    window.addEventListener('ilova:orqaga', orqaga);
    return () => {
      window.removeEventListener('keydown', tugma);
      window.removeEventListener('ilova:orqaga', orqaga);
    };
  }, [katta]);

  return (
    <div className="dk-bloklar">
      {bloklar.map((b, i) => {
        switch (b.tur) {
          case 'sarlavha':
            return <h2 key={i} className="dk-sarlavha">{b.matn}</h2>;
          case 'matn':
            return <div key={i} className="dk-matn">{xatboshilar(b.matn)}</div>;
          case 'eslatma':
            return (
              <div key={i} className={'dk-eslatma ' + b.turi}>
                <div className="dk-eslatma-bosh">
                  {b.turi === 'diqqat' ? <AlertTriangle size={17} aria-hidden="true" /> : <Lightbulb size={17} aria-hidden="true" />}
                  {b.turi === 'diqqat' ? 'Diqqat!' : 'Eslab qoling'}
                </div>
                {xatboshilar(b.matn)}
              </div>
            );
          case 'royxat': {
            const Teg = b.raqamli ? 'ol' : 'ul';
            return (
              <Teg key={i} className="dk-royxat">
                {b.bandlar.map((x, j) => <li key={j}>{qalin(x)}</li>)}
              </Teg>
            );
          }
          case 'rasm': {
            const src = darslikRasmUrl(b.rasm);
            return (
              <figure key={i} className="dk-rasm">
                <button type="button" onClick={() => setKatta({ src, izoh: b.izoh })} aria-label="Rasmni kattalashtirish">
                  <img src={src} alt={b.izoh || ''} loading="lazy" decoding="async" />
                </button>
                {b.izoh && <figcaption>{b.izoh}</figcaption>}
              </figure>
            );
          }
          case 'belgilar':
            return (
              <div key={i} className="dk-belgilar">
                {b.raqamlar.map((r) => {
                  const s = belgilar[r];
                  if (!s && !admin) return null;
                  return (
                    <div key={r} className={'dk-belgi' + (s ? '' : ' yoq')}>
                      <span className="dk-belgi-rasm">
                        {s?.rasm ? <img src={mediaUrl(s.rasm)} alt="" loading="lazy" decoding="async" /> : <span>?</span>}
                      </span>
                      <span className="dk-belgi-raqam">{r}</span>
                      <span className="dk-belgi-nom">{s ? s.nom : 'Katalogda topilmadi'}</span>
                    </div>
                  );
                })}
              </div>
            );
          default:
            return null;
        }
      })}

      {katta && (
        <div className="dk-katta" role="dialog" aria-modal="true" onClick={() => setKatta(null)}>
          <button type="button" className="dk-katta-yop" aria-label="Yopish"><X size={22} /></button>
          <img src={katta.src} alt={katta.izoh} />
          {katta.izoh && <div className="dk-katta-izoh">{katta.izoh}</div>}
        </div>
      )}
    </div>
  );
}
