import { useEffect, useRef, useState } from 'react';
import { useOrqaga } from '../../orqaga';
import { useToliqEkran } from '../../ilova/toliqEkran';

/**
 * Ilova: avtodrom simulyatori (2026-12-08, O'rganish → Simulyator). Unity'da yozilgan (Projects/avtodrom-unity), ilovaga WebGL
 * ko'rinishida qo'shiladi: mobil yig'ishda vite.config.ts uni dist/sim3d ga nusxalaydi. Alohida iframe'da ochiladi — oyna
 * yopilganda egallagan xotirasi ham bo'shaydi.
 * Xabarlar (shu manzil ichida): simulyator → ilova {avtodrom:'chiqish'}; ilova → simulyator {avtodrom:'orqaga'}.
 */
export default function Simulyator3D() {
  const orqaga = useOrqaga('/organish');
  const oyna = useRef<HTMLIFrameElement>(null);
  const oxirgi = useRef(0);
  const [tik, setTik] = useState(() => window.innerHeight > window.innerWidth);
  useToliqEkran();

  useEffect(() => {
    const f = () => setTik(window.innerHeight > window.innerWidth);
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);

  useEffect(() => {
    const xabar = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== oyna.current?.contentWindow) return;
      if (e.data?.avtodrom === 'chiqish') orqaga();
    };
    // Telefonning "orqaga" tugmasi simulyatorga beriladi (haydashda — menyu, menyuda — chiqish).
    // Ketma-ket ikki marta bosilsa (simulyator javob bermay qolgan bo'lishi mumkin) — darhol chiqiladi.
    const tugma = (e: Event) => {
      e.preventDefault();
      const t = Date.now();
      if (t - oxirgi.current < 700) { orqaga(); return; }
      oxirgi.current = t;
      oyna.current?.contentWindow?.postMessage({ avtodrom: 'orqaga' }, window.location.origin);
    };
    window.addEventListener('message', xabar);
    window.addEventListener('ilova:orqaga', tugma);
    return () => {
      window.removeEventListener('message', xabar);
      window.removeEventListener('ilova:orqaga', tugma);
    };
  });

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 60, background: '#0f1117' }}>
      <iframe
        ref={oyna}
        src="/sim3d/index.html"
        title="Simulyator"
        allow="autoplay"
        onLoad={() => oyna.current?.contentWindow?.focus()}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0, display: 'block' }}
      />
      {tik && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: '#0f1117', color: '#fff', fontWeight: 700, fontSize: 18 }}>
          Telefonni yotqizing
        </div>
      )}
    </div>
  );
}
