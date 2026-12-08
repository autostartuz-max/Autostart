import { useEffect } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';

/**
 * To'liq ekran (2026-12-08, simulyator): telefon yotiq holatda qulflanadi, tizim chiziqlari yashirinadi va ekran o'chib qolmaydi
 * (android/.../ToliqEkranPlugin.java). Chetdan surish birinchi marta faqat chiziqlarni ko'rsatadi — rulni burayotganda tasodifan
 * "orqaga" ishlab ketmaydi. Oyna yopilganda hammasi avvalgi holiga qaytadi. Saytda hech narsa qilmaydi.
 */
interface ToliqEkranPlugin { ornat(o: { yoq: boolean }): Promise<void> }
const Plagin = registerPlugin<ToliqEkranPlugin>('ToliqEkran');

async function ornat(yoq: boolean) {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const { ScreenOrientation } = await import('@capacitor/screen-orientation');
    if (yoq) await ScreenOrientation.lock({ orientation: 'landscape' });
    else await ScreenOrientation.unlock();
  } catch { /* eski APK */ }
  if (Capacitor.getPlatform() === 'android') Plagin.ornat({ yoq }).catch(() => { /* eski APK */ });
}

export function useToliqEkran() {
  useEffect(() => {
    ornat(true);
    return () => { ornat(false); };
  }, []);
}
