import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { getLang, setLang, type Lang } from '../i18n';
import { setTheme } from '../theme';

const qorongimi = () => document.documentElement.getAttribute('data-theme') !== 'light';

/**
 * Ilova: "Mening sahifam" tepasidagi til (UZ / КИР) va ko'rinish (yorug' / qorong'i) almashtirgichlari
 * (2026-12-10, @Hisobchi: "Dark va light yuqorida icon bo'lib tursin, tilni o'zgartirish ham icon bo'lib turishi
 * kerak — uz, kril"). Avval sahifa pastidagi "Til va ko'rinish" kartasida edi. "System" holati — hozirgi
 * ko'rinishi bo'yicha belgilanadi. data-notr — yozuvlar har tilda o'z holicha.
 */
export default function TilMavzuTugmalari() {
  const [til, setTil] = useState<Lang>(getLang());
  const [qorongi, setQorongi] = useState(qorongimi);
  useEffect(() => {
    const f = () => setQorongi(qorongimi());
    window.addEventListener('themechange', f);
    return () => window.removeEventListener('themechange', f);
  }, []);
  const tilni = (l: Lang) => { setLang(l); setTil(l); };
  const mavzuni = (q: boolean) => { setTheme(q ? 'dark' : 'light'); setQorongi(q); };
  const kirill = til === 'cyr';
  return (
    <div className="ud-tepa-tugmalar" data-notr>
      <div className="ud-tepa-juft" role="group" aria-label="Til">
        <button type="button" className={!kirill ? 'on' : ''} aria-pressed={!kirill} onClick={() => tilni('uz')}>UZ</button>
        <button type="button" className={kirill ? 'on' : ''} aria-pressed={kirill} onClick={() => tilni('cyr')}>КИР</button>
      </div>
      <div className="ud-tepa-juft" role="group" aria-label="Ko‘rinish">
        <button type="button" className={!qorongi ? 'on' : ''} aria-pressed={!qorongi} aria-label="Yorug‘" onClick={() => mavzuni(false)}>
          <Sun aria-hidden="true" />
        </button>
        <button type="button" className={qorongi ? 'on' : ''} aria-pressed={qorongi} aria-label="Qorong‘i" onClick={() => mavzuni(true)}>
          <Moon aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
