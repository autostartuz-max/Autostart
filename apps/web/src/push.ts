import { api } from './api';
import { mobilIlova } from './native';

/**
 * Push-xabarnoma (2026-11-30, @Hisobchi: tarif chegirmalari va yangi testlar haqida). Ilova kirgandan keyin
 * bir marta: ruxsat so'raladi (Android 13+), qurilma tokeni serverga yuboriladi; xabar bosilsa — undagi
 * havolaga (data.link, masalan /tariflar) o'tiladi. __PUSH__ false bo'lsa (Firebase sozlanmagan) hech narsa
 * qilinmaydi. Xabarlar admin panelidan yuboriladi (Tariflar → Xabarnoma).
 */
let ulangan = false;

export async function pushniUlash(ot: (link: string) => void) {
  if (ulangan || !__PUSH__ || !mobilIlova()) return;
  ulangan = true;
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform()) return;
    const { PushNotifications } = await import('@capacitor/push-notifications');
    await PushNotifications.addListener('registration', (t) => {
      api.pushToken(t.value, Capacitor.getPlatform() === 'ios' ? 'ios' : 'android').catch(() => {});
    });
    await PushNotifications.addListener('registrationError', (e) => console.warn('[push] ro‘yxatdan o‘tmadi', e?.error));
    await PushNotifications.addListener('pushNotificationActionPerformed', (a) => {
      const link = a.notification?.data?.link;
      if (typeof link === 'string' && link.startsWith('/')) ot(link);
    });
    let ruxsat = await PushNotifications.checkPermissions();
    if (ruxsat.receive === 'prompt' || ruxsat.receive === 'prompt-with-rationale') ruxsat = await PushNotifications.requestPermissions();
    if (ruxsat.receive !== 'granted') return;
    // Android 8+: xabarlar kanali (server "umumiy" kanaliga yuboradi)
    await PushNotifications.createChannel({ id: 'umumiy', name: 'Autostart xabarlari', importance: 4 }).catch(() => {});
    await PushNotifications.register();
  } catch (e) {
    console.warn('[push]', e);
  }
}
