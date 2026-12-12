import { useEffect, useState, lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { api, setToken, hasToken, clearToken, tokenniTikla } from './api';
import { initTelegram, getInitData, isTelegram } from './telegram';
import Landing from './screens/Landing';
import Login from './screens/Login';
import Register from './screens/Register';
import Dashboard from './screens/Dashboard';
import Home from './screens/Home';
import { mobilIlova, testEkrani } from './native';
import { pushniUlash } from './push';
import './ilova/yashil-mavzu.css';
import Shablon from './screens/Shablon';
import ShablonIlova from './screens/ShablonIlova';
import Oktagon from './screens/oktagon/Oktagon';
import OktagonJangSahifa from './screens/oktagon/OktagonJang';
import OktagonRoyxat from './screens/oktagon/OktagonRoyxat';
import IkonkaKorik from './ilova/ikonkalar/Korik';
import KomponentKorik from './ilova/komponentlar/KomponentKorik';
import TestlarIlova from './screens/ilova/Testlar';
import OrganishIlova from './screens/ilova/Organish';
import ProfilIlova from './screens/ilova/Profil';
// Avtomaktab (2026-12-04): o'quvchining guruhi, ustozning guruhlari va o'quvchi sahifasi
import Guruhim from './screens/ilova/Guruhim';
import GuruhimGuruh from './screens/ilova/GuruhimGuruh';
import Guruhlar from './screens/ilova/Guruhlar';
import Guruh from './screens/ilova/Guruh';
import Oquvchi from './screens/ilova/Oquvchi';
// Admin sahifalari alohida JS bo'lakda (talabalar ularni yuklamaydi) — sahifa ochilganda yuklanadi
const AdminPromo = lazy(() => import('./screens/AdminPromo'));
import RandomTests from './screens/RandomTests';
import Topics from './screens/Topics';
import Tickets from './screens/Tickets';
import Mistakes from './screens/Mistakes';
import Rating from './screens/Rating';
import Qidiruv from './screens/Qidiruv';
import SmartDarslar from './screens/SmartDarslar';
import SmartDars from './screens/SmartDars';
import DarslikIlova from './screens/ilova/Darslik';
import DarslikDars from './screens/ilova/DarslikDars';
import VideoIzohlar from './screens/ilova/VideoIzohlar';
import VideoIzoh from './screens/ilova/VideoIzoh';
const AdminDarslik = lazy(() => import('./screens/AdminDarslik'));
import AdminSmart from './screens/AdminSmart';
import AdminShablonVideo from './screens/AdminShablonVideo';
import Solved from './screens/Solved';
import Legal from './screens/Legal';
import Contact from './screens/Contact';
const AdminMessages = lazy(() => import('./screens/AdminMessages'));
const AdminAnalytics = lazy(() => import('./screens/AdminAnalytics'));
import TestPlayer from './screens/TestPlayer';
import Signs from './screens/Signs';
import BelgilarIlova from './screens/ilova/Belgilar';
import Profile from './screens/Profile';
import Placeholder from './screens/Placeholder';
const AdminQuestions = lazy(() => import('./screens/AdminQuestions'));
const AdminUsers = lazy(() => import('./screens/AdminUsers'));
const AdminUserDetail = lazy(() => import('./screens/AdminUserDetail'));
const AdminUserForm = lazy(() => import('./screens/AdminUserForm'));
const AdminQuestionForm = lazy(() => import('./screens/AdminQuestionForm'));
const AdminImport = lazy(() => import('./screens/AdminImport'));
import Lessons from './screens/Lessons';
const AdminLessons = lazy(() => import('./screens/AdminLessons'));
const AdminBelgilar = lazy(() => import('./screens/AdminBelgilar'));
const AdminAksiyalar = lazy(() => import('./screens/AdminAksiyalar'));
const AdminSimulyator = lazy(() => import('./screens/AdminSimulyator'));
const AdminTariflar = lazy(() => import('./screens/AdminTariflar'));
import Tariflar from './screens/Tariflar';
import TarifTaklif from './tarif/TarifTaklif';
import KunlikOyna from './ilova/KunlikOyna';
import YuklashOynasi from './components/YuklashOynasi';
// 3D avtodrom simulyatori (faqat ilovada) — three.js bilan alohida bo'lak (faqat ochilganda yuklanadi)
const Simulyator = lazy(() => import('./simulyator/Simulyator'));
// Unity avtodrom simulyatori (2026-12-08): O'rganish → Simulyator; three.js dagisi — u qo'shilmagan yig'ishlar uchun zaxira
const Simulyator3D = lazy(() => import('./screens/ilova/Simulyator3D'));
import DarajaTabrik from './ilova/DarajaTabrik';
// Onlayn to'lov (Payme / Click, 2026-12-11): qaytish sahifasi va ilovada brauzerdan qaytgach natija
import TolovNatija from './screens/TolovNatija';
import TolovKuzatuvchi from './tarif/TolovKuzatuvchi';

export default function App() {
  const [checking, setChecking] = useState(true);
  const [authed, setAuthed] = useState(false);
  const [entered, setEntered] = useState(
    () =>
      isTelegram() ||
      localStorage.getItem('yhq_entered') === '1' ||
      new URLSearchParams(window.location.search).get('enter') === '1'
  );
  // Kirgandan keyin ochiladigan sahifa: bosh sahifada (Landing) tarif tanlangan bo'lsa — Tariflar
  const [keyin, setKeyin] = useState('/');
  useEffect(() => {
    initTelegram();
    (async () => {
      // Ilovada token WebView xotirasidan o'chgan bo'lsa — zaxiradan tiklaymiz
      if (mobilIlova()) await tokenniTikla();
      // 1) Mavjud token bo'lsa — tekshiramiz
      if (hasToken()) {
        try {
          await api.me();
          setAuthed(true);
          setChecking(false);
          // Ilovada sessiya har ochilganda uzayadi — muntazam foydalanuvchi
          // qayta login qilmaydi
          if (mobilIlova()) api.refresh().then((r) => r?.token && setToken(r.token)).catch(() => {});
          return;
        } catch (e: any) {
          // Ilovada: faqat server "token yaroqsiz" desa (401/403) chiqaramiz.
          // Internet yo'q, sekin yoki server vaqtincha ishlamasa (502) —
          // foydalanuvchi tizimda qoladi. Saytda avvalgidek.
          const yaroqsiz = e?.status === 401 || e?.status === 403;
          if (!mobilIlova() || yaroqsiz) clearToken();
          else { setAuthed(true); setChecking(false); return; }
        }
      }
      // 2) Telegram WebApp ichida — shu Telegram bilan bog'langan hisob bo'lsa avtomatik kiramiz (mehmon hisobi yo'q)
      if (isTelegram()) {
        try {
          const r = await api.authTelegram(getInitData());
          setToken(r.token);
          setAuthed(true);
        } catch { /* login ekrani ko'rsatiladi */ }
      }
      setChecking(false);
    })();
  }, []);

  // Ilova: ichki menyular och yashil (ilova/yashil-mavzu.css) — telefonning tepa/pastki chiziqlari ham shu rangda
  const loc = useLocation();
  useEffect(() => {
    if (!mobilIlova() || !authed) return; // kirish oynasi istalgan manzilda chiqadi — u yashil emas
    // 2026-11-30: Bellashuv (oktagon) ham och yashil — o'z uslubimizga o'tkazildi
    if (!/^\/(shablon|mavzular|xatolarim|belgilar|amaliy|profil|aloqa|darslik|reyting|yechilgan|hujjat|random|oktagon|qidiruv|smart|video-izohlar|video-darsliklar)(\/|$)/.test(loc.pathname)) return;
    // guruhim/guruhlar (Avtomaktab) — to'q, maketdagidek: tizim chizig'ini AvtEkran o'zi boshqaradi (native.ts avtEkrani)
    testEkrani(true);
    return () => testEkrani(false);
  }, [loc.pathname, authed]);

  // Kirish va ro'yxatdan o'tish oynasi to'liq ekran (2026-11-24): .app chekinishi va ilovadagi och yashil
  // fon (yashil-mavzu.css → --bg) chetlarida ko'rinib qolmasin
  const kirishEkrani = !authed && !/^\/(hujjat|aloqa|tolov)(\/|$)/.test(loc.pathname);
  useEffect(() => {
    document.documentElement.classList.toggle('kirish-ekran', kirishEkrani);
  }, [kirishEkrani]);

  // Telefonning orqaga tugmasi: tarix bo'lmagan sahifada ilovadan chiqmasdan bosh sahifaga (native.ts)
  const nav = useNavigate();
  // Push-xabarnoma: kirgandan keyin bir marta (Firebase sozlanmagan APK'da hech narsa qilmaydi)
  useEffect(() => {
    if (authed && mobilIlova()) pushniUlash((link) => nav(link));
  }, [authed, nav]);
  useEffect(() => {
    const bosh = () => nav('/', { replace: true });
    window.addEventListener('ilova:bosh', bosh);
    return () => window.removeEventListener('ilova:bosh', bosh);
  }, [nav]);

  if (checking)
    return (
      <div className="splash">
        <div className="spinner" />
        <div>Yuklanmoqda…</div>
      </div>
    );

  // Kirish/Ro'yxat sahifasidan Landing (bosh sahifa) ga qaytish
  const boshSahifa = () => {
    try { localStorage.removeItem('yhq_entered'); } catch { /* ignore */ }
    setEntered(false);
    setKeyin('/');
  };

  // Login shart — token yo'q bo'lsa: Landing → Kirish/Ro'yxat
  if (!authed) {
    // To'lovdan qaytish sahifasi kirmasdan ham ochiladi: ilovadan to'langanda u tizim brauzerida ochiladi
    if (/^\/tolov\/[^/]+\/?$/.test(loc.pathname))
      return (
        <Routes>
          <Route path="/tolov/:kod" element={<TolovNatija />} />
        </Routes>
      );
    // Landing — saytning reklama sahifasi. Ilovada u ko'rinmaydi:
    // ilova ochilishi bilan Kirish oynasi chiqadi.
    if (!entered && !mobilIlova()) {
      // Hujjatlar va Aloqa havolasi birinchi marta kelgan odamda ham o'zi ochilsin (to'lov tizimlari va do'konlar
      // ofertani shu havoladan tekshiradi) — avval ularning o'rniga Landing chiqardi
      if (/^\/(hujjat\/[^/]+|aloqa)\/?$/.test(loc.pathname))
        return (
          <div className="app">
            <Routes>
              <Route path="/hujjat/:doc" element={<Legal mehmon />} />
              <Route path="/aloqa" element={<Contact mehmon />} />
            </Routes>
          </div>
        );
      const boshla = () => {
        try { localStorage.setItem('yhq_entered', '1'); } catch { /* ignore */ }
        setEntered(true);
      };
      return <Landing onStart={boshla} onTarif={() => { setKeyin('/tariflar'); boshla(); }} />;
    }
    return (
      <div className={'app' + (kirishEkrani ? ' app-kirish' : '')}>
        <Routes>
          <Route path="/royxat" element={<Register onAuthed={() => setAuthed(true)} onHome={boshSahifa} keyin={keyin} />} />
          {/* Huquqiy hujjatlar kirmasdan ham ochilishi kerak */}
          <Route path="/hujjat/:doc" element={<Legal />} />
          <Route path="/aloqa" element={<Contact />} />
          <Route path="*" element={<Login onAuthed={() => setAuthed(true)} onHome={boshSahifa} keyin={keyin} />} />
        </Routes>
      </div>
    );
  }

  return (
    <div className="app">
      {/* Yangi darajaga chiqqanda tabrik (faqat ilovada) */}
      {mobilIlova() && <DarajaTabrik />}
      {/* Payme/Click sahifasi brauzerda ochiladi — ilovaga qaytganda to'lov natijasi (TolovUsuli → tolovniKut) */}
      {mobilIlova() && <TolovKuzatuvchi />}
      {/* "Bu imkoniyat tarifda" oynasi — tarifTaklif() bilan istalgan joydan ochiladi (ilova va sayt) */}
      <TarifTaklif />
      {/* Bosh sahifada kuniga bitta: bayram tabrigi / "kun o'tkazib yubordingiz" / tarif reklamasi */}
      <KunlikOyna />
      {/* Admin: video yuklash holati — boshqa bo'limga o'tilsa ham yuklash davom etadi (yuklashNavbati.ts) */}
      {!mobilIlova() && <YuklashOynasi />}
      <Suspense fallback={<div className="splash"><div className="spinner" /><div>Yuklanmoqda…</div></div>}>
      <Routes>
        {/* Mobil ilovada telefon uchun yasalgan bosh sahifa (plitkalar),
            saytda esa avvalgidek Dashboard — sayt o'zgarmaydi. */}
        <Route path="/" element={mobilIlova() ? <Home /> : <Dashboard />} />
        {/* Ilovada shablonlar "Biletlar" ko'rinishida (bo'limlar + 3 ustun), saytda avvalgidek */}
        <Route path="/shablon" element={mobilIlova() ? <ShablonIlova /> : <Shablon />} />
        <Route path="/random" element={<RandomTests />} />
        <Route path="/mavzular" element={<Topics />} />
        <Route path="/xatolarim" element={<Mistakes />} />
        <Route path="/yechilgan" element={<Solved />} />
        <Route path="/hujjat/:doc" element={<Legal />} />
        <Route path="/aloqa" element={<Contact />} />
        {/* Admin/owner paneli FAQAT saytda. Ilovada bu manzillar umuman
            ro'yxatdan o'tmaydi — "*" qoidasi ularni bosh sahifaga qaytaradi. */}
        {!mobilIlova() && <Route path="/xabarlar" element={<AdminMessages />} />}
        {!mobilIlova() && <Route path="/tahlil" element={<AdminAnalytics />} />}
        {!mobilIlova() && <Route path="/promokodlar" element={<AdminPromo />} />}
        {/* Ilovada alohida "Biletlar" ro'yxati yo'q (2026-11-23) — shablon testlar ochiladi; saytda avvalgidek */}
        <Route path="/biletlar" element={mobilIlova() ? <Navigate to="/shablon" replace /> : <Tickets />} />
        <Route path="/test" element={<TestPlayer />} />
        {/* Yo'l belgilari: ilovada yangi ko'rinish (toifalar, qidiruv), saytda ro'yxat — ma'lumot bitta katalogdan */}
        <Route path="/belgilar" element={mobilIlova() ? <BelgilarIlova /> : <Signs />} />
        {/* Belgilarni qo'shish/tahrirlash — faqat admin, faqat saytda */}
        {!mobilIlova() && <Route path="/belgilar/boshqaruv" element={<AdminBelgilar />} />}
        {/* Aloqa sahifasidagi aksiyalar — faqat admin, faqat saytda */}
        {!mobilIlova() && <Route path="/aksiyalar/boshqaruv" element={<AdminAksiyalar />} />}
        {/* 3D simulyator sozlamalari va natijalari — faqat admin, faqat saytda (simulyatorning o'zi ilovada) */}
        {!mobilIlova() && <Route path="/simulyator/boshqaruv" element={<AdminSimulyator />} />}
        {/* Tariflar: ilova va saytda bitta sahifa; boshqaruv (so'rovlar, yoqish, matnlar) — faqat admin, faqat saytda */}
        <Route path="/tariflar" element={<Tariflar />} />
        <Route path="/tolov/:kod" element={<TolovNatija />} />
        {!mobilIlova() && <Route path="/tariflar/boshqaruv" element={<AdminTariflar />} />}
        <Route path="/amaliy" element={<Lessons />} />
        {/* O‘rganish → "Video darsliklar": nazariy video darslar (admin /amaliy/boshqaruv da "Nazariy" toifasida joylaydi) */}
        {/* Faqat ilovada (O‘rganish → Video darsliklar); saytda bu manzil bosh sahifaga qaytadi */}
        {mobilIlova() && <Route path="/video-darsliklar" element={<Lessons nazariy key="nazariy" />} />}
        {/* 3D simulyator FAQAT ilovada (2026-11-18 saytdan olib tashlandi). Saytda
            /simulyator manzili "*" qoidasiga tushib, bosh sahifaga qaytadi. */}
        {mobilIlova() && <Route path="/simulyator" element={__SIM3D__ ? <Simulyator3D /> : <Simulyator />} />}
        {!mobilIlova() && <Route path="/amaliy/boshqaruv" element={<AdminLessons />} />}
        <Route path="/profil" element={<Profile />} />
        {!mobilIlova() && <Route path="/savollar" element={<AdminQuestions />} />}
        {!mobilIlova() && <Route path="/foydalanuvchilar" element={<AdminUsers />} />}
        {!mobilIlova() && <Route path="/foydalanuvchilar/yangi" element={<AdminUserForm />} />}
        {!mobilIlova() && <Route path="/foydalanuvchilar/:id" element={<AdminUserDetail />} />}
        {!mobilIlova() && <Route path="/foydalanuvchilar/:id/tahrir" element={<AdminUserForm />} />}
        {!mobilIlova() && <Route path="/savollar/import" element={<AdminImport />} />}
        {!mobilIlova() && <Route path="/savollar/yangi" element={<AdminQuestionForm />} />}
        {!mobilIlova() && <Route path="/savollar/:id" element={<AdminQuestionForm />} />}
        {/* Oktagon (jang rejimi) — faqat ilovada; saytda avvalgidek "tez orada" */}
        <Route
          path="/oktagon"
          element={mobilIlova() ? <Oktagon /> : <Placeholder title="Oktagon" emoji="⚔️" text="Bellashuv rejimi tez orada qo‘shiladi." />}
        />
        {mobilIlova() && <Route path="/oktagon/jang/:id" element={<OktagonJangSahifa />} />}
        {mobilIlova() && <Route path="/oktagon/reyting" element={<OktagonRoyxat tur="reyting" />} />}
        {mobilIlova() && <Route path="/oktagon/janglarim" element={<OktagonRoyxat tur="janglarim" />} />}
        {/* Ilovada Avtodrom = amaliy mashg'ulot videolari (/amaliy) */}
        {mobilIlova() && <Route path="/avtodrom" element={<Navigate to="/amaliy" replace />} />}
        {/* Darslik — nazariy darslar (2026-12-04): yozish (boshqaruv) — faqat admin, faqat saytda. O'qish avval faqat
            ilovada edi; 2026-12-10 dan saytda ham (egasi: "shu formni view si kerak web versiya uchun") — o'sha ekranlar.
            /darslik/boshqaruv statik yo'l — /darslik/:id dan ustun turadi */}
        <Route path="/darslik" element={<DarslikIlova />} />
        <Route path="/darslik/:id" element={<DarslikDars />} />
        {!mobilIlova() && <Route path="/darslik/boshqaruv" element={<AdminDarslik />} />}
        {/* Testlarga video izohlar (2026-12-05): shablon videolari — O'rganish bo'limi, faqat ilovada */}
        {mobilIlova() && <Route path="/video-izohlar" element={<VideoIzohlar />} />}
        {mobilIlova() && <Route path="/video-izohlar/:n" element={<VideoIzoh />} />}
        {/* Ilovaning pastki menyusi: Testlar, O'rganish, Profil (Asosiy — "/") */}
        {mobilIlova() && <Route path="/testlar" element={<TestlarIlova />} />}
        {mobilIlova() && <Route path="/organish" element={<OrganishIlova />} />}
        {mobilIlova() && <Route path="/men" element={<ProfilIlova />} />}
        {mobilIlova() && <Route path="/guruhim" element={<Guruhim />} />}
        {mobilIlova() && <Route path="/guruhim/guruh" element={<GuruhimGuruh />} />}
        {mobilIlova() && <Route path="/guruhlar" element={<Guruhlar />} />}
        {mobilIlova() && <Route path="/guruhlar/:id" element={<Guruh />} />}
        {mobilIlova() && <Route path="/guruhlar/:id/oquvchi/:uid" element={<Oquvchi />} />}
        <Route path="/reyting" element={<Rating />} />
        <Route path="/qidiruv" element={<Qidiruv />} />
        {/* Smart darslar (2026-12-03) va boshqaruvi; shablon videolari boshqaruvi — faqat saytda */}
        <Route path="/smart" element={<SmartDarslar />} />
        <Route path="/smart/:id" element={<SmartDars />} />
        {!mobilIlova() && <Route path="/smart/boshqaruv" element={<AdminSmart />} />}
        {!mobilIlova() && <Route path="/shablon-video/boshqaruv" element={<AdminShablonVideo />} />}
        {/* Faqat ishlab chiqishda: ilova ikonkalari ko'rigi (production build'da yo'q) */}
        {(import.meta as any).env?.DEV && <Route path="/ilv-korik" element={<IkonkaKorik />} />}
        {(import.meta as any).env?.DEV && <Route path="/ilv-komponent" element={<KomponentKorik />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </div>
  );
}
