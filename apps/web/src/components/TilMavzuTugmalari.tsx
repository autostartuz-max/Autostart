import { useEffect, useState, type ReactNode } from 'react';
import { Globe, Moon, Sun } from 'lucide-react';
import { getLang, setLang, type Lang } from '../i18n';
import { setTheme } from '../theme';

const qorongimi = () => document.documentElement.getAttribute('data-theme') !== 'light';

/**
 * Ilova: "Mening sahifam" tepasidagi ikonkalar (2026-12-10, @Hisobchi: "Dark va light yuqorida icon bo'lib tursin,
 * tilni o'zgartirish ham icon bo'lib turishi kerak — uz, kril"; so'ng rasm bilan: "yuqori qismi shunaqa bo'lishi
 * kerak" — 🌐 UZ, ☾, ✎, chiqish). Til tugmasi lotin ↔ kirill almashtiradi, ko'rinish tugmasi yorug' ↔ qorong'i
 * (belgisi — joriy holat). children — sahifaning o'z ikonkalari (tahrirlash, chiqish). data-notr — "UZ"/"КИР"
 * har tilda o'z holicha.
 */
export default function TilMavzuTugmalari({ children }: { children?: ReactNode }) {
  const [til, setTil] = useState<Lang>(getLang());
  const [qorongi, setQorongi] = useState(qorongimi);
  useEffect(() => {
    const mavzu = () => setQorongi(qorongimi());
    const tilF = () => setTil(getLang());
    window.addEventListener('themechange', mavzu);
    window.addEventListener('langchange', tilF);
    return () => {
      window.removeEventListener('themechange', mavzu);
      window.removeEventListener('langchange', tilF);
    };
  }, []);
  const keyingiTil: Lang = til === 'uz' ? 'cyr' : 'uz';
  const tilNomi = til === 'cyr' ? 'КИР' : til === 'rus' ? 'RU' : 'UZ';
  return (
    <div className="ud-tepa-tugmalar" data-notr>
      <button type="button" className="ud-tepa-ikon ud-tepa-til"
        aria-label={keyingiTil === 'cyr' ? 'Til: lotin. Kirillga o‘tish' : 'Тил: кирилл. Lotinga o‘tish'}
        onClick={() => { setLang(keyingiTil); setTil(keyingiTil); }}>
        <Globe aria-hidden="true" />
        <b>{tilNomi}</b>
      </button>
      <button type="button" className="ud-tepa-ikon"
        aria-label={qorongi ? 'Qorong‘i ko‘rinish. Yorug‘ga o‘tish' : 'Yorug‘ ko‘rinish. Qorong‘iga o‘tish'}
        onClick={() => { setTheme(qorongi ? 'light' : 'dark'); setQorongi(!qorongi); }}>
        {qorongi ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
      </button>
      {children}
    </div>
  );
}
