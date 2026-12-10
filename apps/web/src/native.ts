/**
 * Mobil ilova (Capacitor) uchun sozlashlar.
 *
 * Brauzerda hech narsa qilmaydi — `Capacitor.isNativePlatform()` false bo'lsa
 * funksiya darrov qaytadi. Shuning uchun bitta kod bazasi ham saytda, ham
 * App Store/Play Market ilovasida ishlayveradi.
 */
import { Capacitor } from '@capacitor/core';
import { navbatniYubor } from './api';
import { faslIkonasiniYangila } from './ilova/faslIkona';

/**
 * Faqat ishlab chiqishda (npm run dev): brauzerda ilova ko'rinishini sinash.
 * localStorage'da yhq_ilova_preview=1 bo'lsa brauzer o'zini ilova deb biladi.
 * Manzilga ?ilova=1 qo'shilsa yoqiladi, ?ilova=0 — o'chiriladi (telefonda ham qulay).
 * Production build'da import.meta.env.DEV = false — bu kod umuman ishlamaydi.
 */
const ilovaSinovi = () => {
  try {
    if (!(import.meta as any).env?.DEV) return false;
    const q = new URLSearchParams(window.location.search).get('ilova');
    if (q === '1') localStorage.setItem('yhq_ilova_preview', '1');
    if (q === '0') localStorage.removeItem('yhq_ilova_preview');
    return localStorage.getItem('yhq_ilova_preview') === '1';
  } catch {
    return false;
  }
};

/** Ilova ichidamizmi (App Store / Play Market build'i) */
export const mobilIlova = () => Capacitor.isNativePlatform() || ilovaSinovi();

// Tizim chiziqlari (tepadagi soat qatori va pastki tugmalar) rangi: yangi ilova ekranlari
// (Bosh sahifa, Testlar, O'rganish, Profil — Ekran qobig'i) fonida #2B2A29, qolganlarida #0f1117.
const ODDIY_BAR = '#0f1117';
const ILV_BAR = '#2b2a29';
// Test yechish oynasi och yashil (2026-11-24) — tizim chiziqlari ham shu rangda, belgilari to'q
const TEST_BAR = '#d4f2db';
// Avtomaktab ekranlari (guruhim, guruhlar) — egasining maketidagidek to'q (2026-12-04)
const AVT_BAR = '#141f25';
let ilvEkranlar = 0;
let testOynalar = 0;
let avtOynalar = 0;
let barTaymer: ReturnType<typeof setTimeout> | undefined;
const joriyBar = () => (avtOynalar > 0 ? AVT_BAR : testOynalar > 0 ? TEST_BAR : ilvEkranlar > 0 ? ILV_BAR : ODDIY_BAR);

async function barRangi(color: string) {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const [{ EdgeToEdge }, { StatusBar, Style }] = await Promise.all([
      import('@capawesome/capacitor-android-edge-to-edge-support'),
      import('@capacitor/status-bar'),
    ]);
    EdgeToEdge.setBackgroundColor({ color }).catch(() => {});
    StatusBar.setBackgroundColor({ color }).catch(() => {});
    // Och fonda (test oynasi) soat va belgilar to'q, qolganlarida oq
    StatusBar.setStyle({ style: color === TEST_BAR ? Style.Light : Style.Dark }).catch(() => {});
  } catch { /* plagin bu platformada yo'q */ }
}

/** Test yechish oynasi ochilganda true, yopilganda false — tizim chiziqlari och yashil */
export function testEkrani(ochiq: boolean) {
  testOynalar = Math.max(0, testOynalar + (ochiq ? 1 : -1));
  clearTimeout(barTaymer);
  barTaymer = setTimeout(() => { barRangi(joriyBar()); }, 30);
}

/** Avtomaktab ekrani ochilganda true, yopilganda false — tizim chiziqlari to'q (#141f25), belgilari oq */
export function avtEkrani(ochiq: boolean) {
  avtOynalar = Math.max(0, avtOynalar + (ochiq ? 1 : -1));
  clearTimeout(barTaymer);
  barTaymer = setTimeout(() => { barRangi(joriyBar()); }, 30);
}

/** Ekran qobig'i ochilganda true, yopilganda false — tizim chiziqlari ekran rangiga moslanadi */
export function ilovaEkrani(ochiq: boolean) {
  ilvEkranlar = Math.max(0, ilvEkranlar + (ochiq ? 1 : -1));
  // Ekranlar orasida o'tganda (biri yopilib, keyingisi ochiladi) rang miltillamasin
  clearTimeout(barTaymer);
  barTaymer = setTimeout(() => { barRangi(joriyBar()); }, 30);
}

export async function initNative() {
  // Tarmoq tiklanganda offline yechilgan javoblar serverga jo'natiladi.
  // Bu brauzerda ham kerak — shuning uchun native tekshiruvdan oldin turadi.
  window.addEventListener('online', () => { navbatniYubor(); });
  navbatniYubor();

  if (!mobilIlova()) return;

  // Notch va pastki chiziq ostiga kontent kirib ketmasligi uchun
  document.documentElement.classList.add('cap');

  const [{ StatusBar, Style }, { SplashScreen }, { App }] = await Promise.all([
    import('@capacitor/status-bar'),
    import('@capacitor/splash-screen'),
    import('@capacitor/app'),
  ]);

  // Qorong'i fon — status bar matni oq bo'lsin
  StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
  StatusBar.setBackgroundColor({ color: joriyBar() }).catch(() => {});
  if (ilvEkranlar > 0) barRangi(ILV_BAR);

  // Android'dagi "orqaga" tugmasi: sahifa bo'lsa orqaga, bosh sahifada esa
  // ilovadan chiqadi (aks holda oq ekranda qotib qoladi).
  App.addListener('backButton', ({ canGoBack }) => {
    // Ochiq oyna (pastki oyna, til tanlash) bo'lsa — avval o'sha yopiladi.
    // Oyna 'ilova:orqaga' hodisasini preventDefault() qilsa, shu yerda to'xtaymiz.
    if (!window.dispatchEvent(new Event('ilova:orqaga', { cancelable: true }))) return;
    if (window.location.pathname === '/') App.exitApp();
    else if (canGoBack) window.history.back();
    // Tarix yo'q (ilova shu sahifada ochilgan) — chiqib ketmasdan bosh sahifaga (App.tsx tinglaydi)
    else window.dispatchEvent(new Event('ilova:bosh'));
  });

  // Ilova orqa fondan qaytganda ham kutayotgan javoblarni jo'natamiz; fasl almashgan bo'lsa — belgi ham
  // 'ilova:qaytdi' — brauzerda to'lab qaytganda to'lov holati tekshiriladi (tarif/TolovKuzatuvchi.tsx)
  App.addListener('resume', () => { navbatniYubor(); faslIkonasiniYangila(); window.dispatchEvent(new Event('ilova:qaytdi')); });

  // Fasliy ilova belgisi (qish/kuz/bahor) — ilova fonga o'tganda almashadi (faslIkona.ts)
  faslIkonasiniYangila();

  // Video to'liq ekranga o'tganda — albom (yotiq) holat (2026-12-03, @Hisobchi: "videolar albomni katta ekran
  // bo'lmayapti"): telefon tik turganda yotiq video ekranning o'rtasida kichkina qolardi. Hamma video uchun bitta
  // tinglovchi: amaliy mashg'ulot, savol va shablon videolari, Smart darslar. Chiqqanda burilish yana erkin.
  const toliqEkran = async () => {
    const el: any = document.fullscreenElement || (document as any).webkitFullscreenElement;
    const video: HTMLVideoElement | null = !el ? null : el.tagName === 'VIDEO' ? el : el.querySelector?.('video');
    try {
      const { ScreenOrientation } = await import('@capacitor/screen-orientation');
      // Tik video (bo'yi enidan katta) tik qoladi
      if (video && !(video.videoHeight > video.videoWidth)) await ScreenOrientation.lock({ orientation: 'landscape' });
      else if (!el) await ScreenOrientation.unlock();
    } catch { /* plagin yo'q (eski APK) */ }
  };
  document.addEventListener('fullscreenchange', toliqEkran);
  document.addEventListener('webkitfullscreenchange', toliqEkran);

  SplashScreen.hide().catch(() => {});
}
