import { Capacitor, registerPlugin } from '@capacitor/core';
import { joriyFasl } from './fasl';

/**
 * Fasliy ilova belgisi (2026-11-30, @Hisobchi — Duolingo❄️ kabi): qishda qor, kuzda barg, bahorda gul,
 * yozda odatiy belgi. Ilovaning o'z Android plagini (android/.../FaslIkonaPlugin.java, activity-alias);
 * belgi ilova fonga o'tganda almashadi. Eski APK'da plagin yo'q — jimgina o'tib ketadi. iOS'da hozircha yo'q.
 */
interface FaslIkonaPlugin {
  ornat(o: { fasl: string }): Promise<{ joriy: string; kutilmoqda: string | null }>;
}
const FaslIkona = registerPlugin<FaslIkonaPlugin>('FaslIkona');

export function faslIkonasiniYangila() {
  if (Capacitor.getPlatform() !== 'android') return;
  FaslIkona.ornat({ fasl: joriyFasl() }).catch(() => { /* eski APK */ });
}
