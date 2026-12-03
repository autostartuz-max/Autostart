import { useEffect } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';

/**
 * Video himoyasi (2026-12-03, @Hisobchi: "ko'chirib bo'lmas qilib"; egasi: "video paytida taqiqlansin").
 * Video ochiq turganda Android oynasiga FLAG_SECURE (android/.../XavfsizEkranPlugin.java): ekran yozuvi va
 * skrinshot qora chiqadi. Bir nechta video bir vaqtda ochilishi mumkin — sanoq bilan: oxirgisi yopilganda o'chadi.
 * Eski APK'da plagin yo'q — jimgina o'tib ketadi; saytda hech narsa qilmaydi.
 */
interface XavfsizEkranPlugin { ornat(o: { yoq: boolean }): Promise<void> }
const Plagin = registerPlugin<XavfsizEkranPlugin>('XavfsizEkran');
let sanoq = 0;

function ornat(yoq: boolean) {
  if (Capacitor.getPlatform() !== 'android') return;
  Plagin.ornat({ yoq }).catch(() => { /* eski APK */ });
}

/** faol bo'lgan vaqt davomida ekran himoyalangan */
export function useXavfsizEkran(faol = true) {
  useEffect(() => {
    if (!faol) return;
    if (sanoq++ === 0) ornat(true);
    return () => { if (--sanoq === 0) ornat(false); };
  }, [faol]);
}
