import { useEffect, useRef, useSyncExternalStore } from 'react';
import { adminApi, formaYukla } from './api';

/**
 * Admin panel: video yuklash navbati (2026-12-04, egasi: "video yuklab boshqa oynaga o'tib ketsa ham video to'xtab
 * qolmasligi kerak"). Yuklash sahifaga emas, shu modulga bog'liq — admin boshqa bo'limga o'tsa ham davom etadi,
 * holati har sahifada pastki burchakdagi oynada (components/YuklashOynasi) ko'rinadi. Bir nechta videoni navbatga
 * qo'yish mumkin: ular birma-bir yuklanadi (internet bo'linmasin). Brauzer yopilsa/yangilansa yuklash to'xtaydi —
 * buning uchun brauzer ogohlantiradi.
 */

export type YuklashHolat = 'navbatda' | 'yuklanmoqda' | 'tayyor' | 'xato';
export interface Yuklash {
  id: number;
  /** Nimaga tegishli: 'shablon:19', 'smart:3', 'dars' — sahifa o'z kartasini shu bo'yicha topadi */
  kalit: string;
  /** Ko'rinadigan nom: "19-shablon videosi" */
  nom: string;
  fayl: string;
  hajm: number;
  foiz: number;
  holat: YuklashHolat;
  xato?: string;
  /** Bosilganda o'tiladigan sahifa */
  sahifa: string;
  /** Server javobi (tayyor bo'lganda) */
  natija?: any;
}
interface Ish { y: Yuklash; yol: string; fd: FormData; bekor?: () => void; bekorQilindi?: boolean }

let ishlar: Ish[] = [];
let royxat: Yuklash[] = [];
const tinglovchilar = new Set<() => void>();
const tugashTinglovchilari = new Set<(y: Yuklash) => void>();
let keyingiId = 1;
let ishlayapti = false;

const yangila = () => { royxat = ishlar.map((i) => i.y); tinglovchilar.forEach((f) => f()); };
const ozgartir = (ish: Ish, d: Partial<Yuklash>) => { ish.y = { ...ish.y, ...d }; yangila(); };
export const faolmi = (y: Yuklash) => y.holat === 'navbatda' || y.holat === 'yuklanmoqda';

async function yurgiz() {
  if (ishlayapti) return;
  const ish = ishlar.find((i) => i.y.holat === 'navbatda');
  if (!ish) return;
  ishlayapti = true;
  ozgartir(ish, { holat: 'yuklanmoqda', foiz: 0, xato: undefined });
  try {
    // Joy yetmasa 1-2 GB behuda yuborilmasin (server ham tekshiradi, lekin erta rad etilsa brauzer "tarmoq uzildi" deydi)
    const joy = await adminApi.diskJoy(ish.y.hajm).catch(() => null);
    if (joy && !joy.ok) throw new Error(joy.xabar || 'Serverda joy yetmaydi');
    if (ish.bekorQilindi) throw Object.assign(new Error('Yuklash bekor qilindi'), { bekor: true });
    const { natija, bekor } = formaYukla(ish.yol, ish.fd, (foiz) => { if (foiz !== ish.y.foiz) ozgartir(ish, { foiz }); });
    ish.bekor = bekor;
    const r = await natija;
    ozgartir(ish, { holat: 'tayyor', foiz: 100, natija: r });
    tugashTinglovchilari.forEach((f) => f(ish.y));
    // Tayyor bo'lgani bir oz ko'rinib turadi, keyin oynadan o'zi ketadi
    setTimeout(() => olibTashla(ish.y.id), 20_000);
  } catch (e: any) {
    if (ish.bekorQilindi || e?.bekor) olibTashla(ish.y.id);
    else {
      ozgartir(ish, { holat: 'xato', xato: e?.message || 'Videoni yuklab bo‘lmadi' });
      tugashTinglovchilari.forEach((f) => f(ish.y));
    }
  } finally {
    ish.bekor = undefined;
    ishlayapti = false;
    yurgiz();
  }
}

/** Navbatga qo'shadi va (bo'sh bo'lsa) darrov boshlaydi */
export function yuklashQosh(d: { kalit: string; nom: string; sahifa: string; yol: string; fd: FormData; fayl: File }) {
  const y: Yuklash = { id: keyingiId++, kalit: d.kalit, nom: d.nom, fayl: d.fayl.name, hajm: d.fayl.size, foiz: 0, holat: 'navbatda', sahifa: d.sahifa };
  // Shu kalitning eski (tugagan/xato) yozuvi oynada qolmasin
  ishlar = ishlar.filter((i) => i.y.kalit !== d.kalit || faolmi(i.y));
  ishlar.push({ y, yol: d.yol, fd: d.fd });
  yangila();
  yurgiz();
  return y.id;
}

/** Navbatdagini olib tashlaydi, yuklanayotganini to'xtatadi */
export function yuklashBekor(id: number) {
  const ish = ishlar.find((i) => i.y.id === id);
  if (!ish) return;
  if (ish.y.holat === 'yuklanmoqda') { ish.bekorQilindi = true; ish.bekor?.(); return; }
  olibTashla(id);
}

/** Oynadan olib tashlash (tugagan, xato yoki navbatdagi) */
export function olibTashla(id: number) {
  const oldin = ishlar.length;
  ishlar = ishlar.filter((i) => i.y.id !== id || i.y.holat === 'yuklanmoqda' && !i.bekorQilindi);
  if (ishlar.length !== oldin) yangila();
}

const obuna = (f: () => void) => { tinglovchilar.add(f); return () => { tinglovchilar.delete(f); }; };
/** Hamma yuklashlar (oyna va sahifalar uchun) */
export function useYuklashlar(): Yuklash[] {
  return useSyncExternalStore(obuna, () => royxat, () => royxat);
}

/** Kalit prefiksi ('shablon:', 'smart:', 'dars') bo'yicha yuklash tugaganda (tayyor yoki xato) — sahifa ro'yxatni yangilaydi */
export function useYuklashTugadi(prefiks: string, fn: (y: Yuklash) => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const f = (y: Yuklash) => { if (y.kalit.startsWith(prefiks)) ref.current(y); };
    tugashTinglovchilari.add(f);
    return () => { tugashTinglovchilari.delete(f); };
  }, [prefiks]);
}

// Yuklash ketayotganda sahifa yopilsa/yangilansa — brauzer so'raydi (aks holda yuklash jimgina to'xtaydi)
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', (e) => {
    if (!ishlar.some((i) => faolmi(i.y))) return;
    e.preventDefault();
    e.returnValue = '';
  });
}
