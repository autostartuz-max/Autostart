import { useState } from 'react';
import { mobilIlova } from './native';

/** Kompyuterda "tel:" begona dasturni ochadi — u yerda raqam nusxalanadi (Aloqa sahifasidagidek) */
export function useTelefon() {
  const [nusxa, setNusxa] = useState(false);
  const bos = (e: React.MouseEvent, raqam: string) => {
    let teginish = false;
    try { teginish = window.matchMedia('(pointer: coarse)').matches; } catch { /* ignore */ }
    if (teginish || mobilIlova() || !navigator.clipboard) return; // havola o'zi qo'ng'iroqqa o'tadi
    e.preventDefault();
    navigator.clipboard.writeText(raqam).then(() => {
      setNusxa(true);
      setTimeout(() => setNusxa(false), 1800);
    }).catch(() => { /* bufer ishlamadi */ });
  };
  return { nusxa, bos };
}
