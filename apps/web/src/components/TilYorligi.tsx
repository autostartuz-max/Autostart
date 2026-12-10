import { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';
import { getLang, type Lang } from '../i18n';

const NOMI: Record<Lang, string> = { uz: 'O‘zbek (lotin)', cyr: 'Ўзбек (кирилл)', rus: 'Русский' };

/**
 * Sayt tepasidagi joriy til yozuvi. data-notr — kirillchada "O‘zbek (lotin)" "Ўзбек (лотин)" bo'lib
 * qolmasin (2026-12-10, @Hisobchi: "Lotinda O'zbek so'zi lotincha bo'lishi kerak"): har til o'z yozuvida.
 */
export default function TilYorligi() {
  const [til, setTil] = useState<Lang>(getLang());
  useEffect(() => {
    const yangila = () => setTil(getLang());
    window.addEventListener('langchange', yangila);
    return () => window.removeEventListener('langchange', yangila);
  }, []);
  return <div className="wl-lang" data-notr><Globe size={16} /> {NOMI[til] || NOMI.uz}</div>;
}
