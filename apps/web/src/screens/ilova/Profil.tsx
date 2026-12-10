import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { CalendarClock, Check, ChevronRight, Crown, GraduationCap, MapPin, Pencil, Presentation, Receipt, Share2, Trophy, Zap } from 'lucide-react';
import { KalendarGlif, SozlamaGlif } from '../../ilova/komponentlar/Glif';
import ReytingOyna from '../../ilova/ReytingOyna';
import CoinOyna, { COIN_SABABLAR } from '../../ilova/CoinOyna';
import { Avatar } from '../../ilova/avatarlar';
import AvatarTanlash from '../../ilova/AvatarTanlash';
import DarsJadvaliOyna from '../../ilova/DarsJadvaliOyna';
import { Tanga, raqam } from '../../ilova/Tanga';
import { CHET_EL } from '../../hudud/hududlar';
import TolovlarOyna from '../../ilova/TolovlarOyna';
import TaklifRaqamlari from '../../ilova/TaklifRaqamlari';
import { api, oxirgiJavob, type AvtomaktabHolat, type BallMen } from '../../api';
import { UstozArizaOyna } from '../../ilova/avtomaktab/oynalar';
import { GuruhNomi } from '../../ilova/avtomaktab/yordam';
import ImtihonSanasi, { qolganKun, sanaKaliti, sanaNuqtali } from '../../components/ImtihonSanasi';
import ToifaTanlash from '../../toifa/ToifaTanlash';
import { ToifaIkonka, toifaTop } from '../../toifa/toifalar';
import HududTanlash from '../../hudud/HududTanlash';
import DarajaLogo from '../../ilova/DarajaLogo';
import CoinYoli from '../../ilova/CoinYoli';
import { TarifLogo } from '../../tarif/Logolar';
import { sanaMatn, useTarif } from '../../tarif/holat';
import Ekran from '../../ilova/komponentlar/Ekran';
import TepaQator from '../../ilova/komponentlar/TepaQator';
// Ekran sarlavhasi va asosiy karta bo'laklari (qiya chiziqlar, progress) — Bosh sahifa/Testlar bilan bitta manba
import '../../ilova/ekranlar.css';
import '../../ilova/profil.css';

/**
 * Ilova: Profil (/men). Namunada yo'q — Bosh sahifa va Testlar uslubida: ism va daraja
 * (asosiy karta ko'rinishida), ball statistikasi, do'stlarni taklif qilish (promokod),
 * ball qanday yig'ilishi, sozlamalar, til/mavzu va ilova versiyasi.
 * Daraja ma'lumoti /api/ball/men dan keladi; u ishlamasa qolgan qismi baribir ko'rinadi.
 */

// api.me() javobining kerakli qismi (types.ts dagi Me da createdAt va streak yo'q)
interface MeQisqa {
  user: {
    id: number; firstName: string; createdAt?: string; avatarUrl?: string | null;
    category?: string; examDate?: string | null; viloyat?: string | null; tuman?: string | null;
  };
  stats?: { streak?: number };
}

// Coin nima uchun beriladi — "Coinlar nima evaziga" oynasi bilan bir manba (ilova/CoinOyna.tsx)
const QIYMATLAR = COIN_SABABLAR;

// Coin belgisi va son ko'rinishi — alohida modulda (reyting, test oynasi, tabrik ham ishlatadi)
export { Tanga };

/** Profil statistikasi: yuqorida yozuv, pastda belgi va son (Coin balansi, Reyting, ...). onClick — batafsil oyna */
function Stat({ yozuv, ikonka, son, onClick }: { yozuv: string; ikonka: ReactNode; son: ReactNode; onClick?: () => void }) {
  const ichi = (
    <>
      <span className="ilv-pr-stat-yozuv">{yozuv}</span>
      <b className="ilv-pr-stat-son">{ikonka}{son}</b>
    </>
  );
  return onClick ? (
    <button type="button" className="ilv-pr-stat" onClick={onClick} aria-label={`${yozuv} — batafsil`}>{ichi}</button>
  ) : (
    <div className="ilv-pr-stat">{ichi}</div>
  );
}

export default function ProfilIlova() {
  const nav = useNavigate();
  // Oxirgi ma'lum ma'lumot bilan darhol chiziladi, yangisi serverdan orqada keladi
  const [me, setMe] = useState<MeQisqa | null>(() => oxirgiJavob<MeQisqa>('me'));
  const [ball, setBall] = useState<BallMen | null>(() => oxirgiJavob<BallMen>('ballMen'));
  // Ball kelmadi: 'tarmoq' — qayta urinish tugmasi; 'yoq' — server eski (404), daraja qismi jimgina yo'q
  const [ballXato, setBallXato] = useState<'' | 'tarmoq' | 'yoq'>('');
  const [xabar, setXabar] = useState('');
  // Profil oynalari: imtihon sanasi, toifa, hudud, reyting (hudud bo'yicha), to'lovlarim, coinlar nima evaziga
  const [oyna, setOyna] = useState<'' | 'sana' | 'toifa' | 'hudud' | 'reyting' | 'tolovlar' | 'coin' | 'avatar' | 'jadval' | 'ustoz'>('');
  // Avtomaktab (2026-12-04): guruhim, ustozlar sahifasi / guruhlarim
  const [avt, setAvt] = useState<AvtomaktabHolat | null>(null);
  const tarif = useTarif();
  // Saqlangandan keyin: javobdagi foydalanuvchini qo'yamiz va /me ni yangilaymiz (Bosh sahifa ham shundan oladi)
  const saqla = async (data: Record<string, unknown>) => {
    const r = await api.updateMe(data);
    setMe((m) => (m ? { ...m, user: { ...m.user, ...(r?.user || data) } } : m));
    api.me().then(setMe).catch(() => {});
    // Hudud o'zgarsa — viloyat/tuman reytingidagi o'rin ham yangilansin
    if ('viloyat' in data || 'tuman' in data) api.ballMen().then(setBall).catch(() => {});
  };
  // Ilova versiyasi — telefonda qaysi build o'rnatilganini bilish uchun
  const [versiya, setVersiya] = useState('');

  const ballYukla = useCallback(() => {
    setBallXato('');
    api.ballMen().then(setBall).catch((e: any) => setBallXato(e?.status === 404 ? 'yoq' : 'tarmoq'));
  }, []);

  useEffect(() => {
    api.me().then(setMe).catch(() => {});
    api.avtomaktab().then(setAvt).catch(() => {});
    ballYukla();
    import('@capacitor/app')
      .then(({ App }) => App.getInfo())
      .then((i) => setVersiya(i.version))
      .catch(() => {});
  }, [ballYukla]);

  const ulash = async (kod: string) => {
    const matn = `Autostart ilovasida ro‘yxatdan o‘tishda promokodimni kiriting: ${kod}\nAutostart haydovchilar maktabiga yozilsangiz — chegirma olasiz.`;
    setXabar('');
    try {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title: 'Autostart promokodi', text: matn, dialogTitle: 'Do‘stingizga yuboring' });
    } catch (e: any) {
      if (/cancel/i.test(String(e?.message || ''))) return; // foydalanuvchi o'zi yopdi
      // Ulashish oynasi yo'q (brauzer) — matn buferga
      try {
        await navigator.clipboard.writeText(matn);
        setXabar('Matn nusxalandi — do‘stingizga yuboring');
      } catch {
        setXabar('Kodni do‘stingizga ayting: ' + kod);
      }
    }
  };

  const ism = me?.user.firstName || ball?.ism || '';
  const id = me?.user.id ?? ball?.id;
  const qoshilgan = me?.user.createdAt || ball?.qoshilgan;
  const yil = qoshilgan ? new Date(qoshilgan).getFullYear() : NaN;
  const harf = (Array.from(ism.trim())[0] || '').toUpperCase();
  // Bosh sahifadagi "N kun" chipi bilan bir xil manba (chip shu sahifaga olib keladi)
  const streak = me?.stats?.streak ?? ball?.streak ?? 0;

  const d = ball?.daraja;
  const keyingi = d?.keyingi ?? null;
  const oraliq = d && keyingi ? keyingi.dan - d.dan : 0;
  const ulush = !ball || !d ? 0 : !keyingi || oraliq <= 0 ? 1 : Math.min(1, Math.max(0, (ball.ball - d.dan) / oraliq));
  const qoldi = ball && keyingi ? Math.max(0, keyingi.dan - ball.ball) : 0;
  const taklifBall = ball?.qiymatlar?.taklif;
  const maktabBall = ball?.qiymatlar?.maktab;
  // Profil kartasidagi o'rin — reyting oynasi ochilganda tanlanadigan doira bilan bir xil (chet eldagilarga Dunyo)
  const asosiyOrin = ball ? (ball.hudud?.viloyat === CHET_EL ? ball.orinlar?.dunyo ?? ball.orin : ball.orinlar?.uzb ?? ball.orin) : null;
  // Pilot sharti: 2000 coin yig'ilgan, lekin hali hamma savolga to'g'ri javob berilmagan
  const pilotKutmoqda = !!ball?.pilot && d?.nom !== 'Pilot';
  const pilotUlush = ball?.pilot?.jami ? Math.min(1, ball.pilot.togri / ball.pilot.jami) : 0;

  const toifa = toifaTop(me?.user.category)?.kod ?? null; // eski (olib tashlangan) toifalar yangisiga o'giriladi
  const sana = sanaKaliti(me?.user.examDate);
  const qoldiKun = sana ? qolganKun(sana) : -1;
  const hudud = me?.user.tuman || me?.user.viloyat || '';

  return (
    <Ekran faol="profil">
      <TepaQator
        ong={
          <button type="button" className="ilv-qidiruv ilv-pr-tepa-tugma" onClick={() => nav('/profil')} aria-label="Sozlamalar">
            <SozlamaGlif />
          </button>
        }
      />
      <h1 className="ilv-ekran-sarlavha">Profil</h1>

      {/* Ism va daraja — bosh sahifadagi asosiy karta ko'rinishida (chiziqlar bu yerda harakatsiz) */}
      <section className={'ilv-pr-daraja' + (ball && d ? '' : ' ilv-pr-daraja-qisqa')}>
        <span className="ilv-asosiy-chiziq ilv-ani" aria-hidden="true" />
        <div className="ilv-pr-kim">
          {/* Avatar (2026-12-03): bosilsa — o'z rasmi yoki tayyor avatar tanlash */}
          <button type="button" className="ilv-pr-avatar-tugma" onClick={() => me && setOyna('avatar')} aria-label="Avatarni o‘zgartirish">
            <Avatar url={me?.user.avatarUrl} ism={ism} className="ilv-pr-avatar" />
            <span className="ilv-pr-avatar-qalam" aria-hidden="true"><Pencil /></span>
          </button>
          <div className="ilv-pr-kim-t">
            <b className="ilv-pr-ism">{ism}</b>
            {id != null && (
              <span className="ilv-pr-id">
                ID: {id}{Number.isFinite(yil) ? ` · ${yil}-yildan beri a’zo` : ''}
              </span>
            )}
            {/* ERP'da topilgan (telefoni Autostart avtomaktabi o'quvchisi) — 2026-12-10, @Hisobchi */}
            {avt?.autostart && (
              <span className="ilv-pr-autostart"><Check aria-hidden="true" /> Autostart o‘quvchisi</span>
            )}
          </div>
          {ball && d && <DarajaLogo nom={d.nom} size={58} className="ilv-pr-logo" />}
        </div>
        {me && (
          <div className="ilv-pr-chiplar">
            <button type="button" className="ilv-pr-chip" onClick={() => setOyna('toifa')} aria-label={toifa ? `Toifa ${toifa}. O‘zgartirish` : 'Toifani tanlash'}>
              {toifa ? <><ToifaIkonka kod={toifa} className="ilv-pr-chip-tk" /><b data-notr>{toifa}</b> toifa</> : 'Toifani tanlang'}
            </button>
            <button type="button" className="ilv-pr-chip" onClick={() => setOyna('sana')} aria-label={sana && qoldiKun >= 0 ? `Imtihonim sanasi: ${sanaNuqtali(sana)}. O‘zgartirish` : 'Imtihonim sanasini belgilash'}>
              <KalendarGlif />
              {sana && qoldiKun >= 0 ? `${sanaNuqtali(sana)} · ${qoldiKun === 0 ? 'bugun' : qoldiKun + ' kun qoldi'}` : 'Imtihonim sanasi'}
            </button>
            <button type="button" className="ilv-pr-chip" onClick={() => setOyna('hudud')}>
              <MapPin aria-hidden="true" />
              {hudud || 'Hududni tanlang'}
            </button>
          </div>
        )}
        {ball && d && (
          <>
            <div className="ilv-asosiy-sarlavha">{d.nom}</div>
            <div className="ilv-pr-keyingi">{keyingi ? `Keyingi daraja: ${keyingi.nom}` : 'Eng yuqori daraja'}</div>
            {pilotKutmoqda && ball.pilot ? (
              <div className="ilv-pr-past">
                <div className="ilv-asosiy-sonlar">
                  <span>Hamma savolga to‘g‘ri javob: {raqam(ball.pilot.togri)} / {raqam(ball.pilot.jami)}</span>
                </div>
                {/* Coin yo'li: joriy daraja transporti Pilot sari (hamma savolga to'g'ri javob ulushi) */}
                <CoinYoli ulush={pilotUlush} nom={d.nom} keyingi="Pilot" izoh="Pilot darajasigacha" />
              </div>
            ) : (
            <div className="ilv-pr-past">
              <div className="ilv-asosiy-sonlar">
                <span>{keyingi ? `${raqam(ball.ball)} / ${raqam(keyingi.dan)} coin` : `${raqam(ball.ball)} coin`}</span>
                {keyingi && <span>{raqam(qoldi)} coin qoldi</span>}
              </div>
              {/* Coin yo'li (2026-11-24): daraja transporti yo'l bo'ylab keyingi daraja sari yuradi */}
              <CoinYoli
                ulush={ulush}
                nom={d.nom}
                keyingi={keyingi?.nom ?? null}
                izoh={keyingi ? `${keyingi.nom} darajasigacha` : d.nom}
              />
            </div>
            )}
          </>
        )}
      </section>

      {/* Joriy tarif va tariflar sahifasi */}
      <button type="button" className="ilv-pr-tarif" onClick={() => nav('/tariflar')}>
        {tarif.joriy ? <TarifLogo kod={tarif.joriy.kod} size={40} /> : <span className="ilv-pr-tarif-ik"><Crown aria-hidden="true" /></span>}
        <span className="ilv-pr-tarif-t">
          <b>{tarif.joriy ? `${tarif.joriy.nom} tarifi` : tarif.daraja >= 3 ? 'Barcha imkoniyatlar ochiq' : 'Tariflar'}</b>
          <small>
            {tarif.joriy?.doimiy ? 'Doimiy — ustozlar uchun bepul'
              : tarif.joriy ? `${sanaMatn(tarif.joriy.tugaydi)} gacha`
              : tarif.daraja >= 3 ? 'Xodim hisobi' : 'Audio sharh, video darslar va avtodrom mashg‘ulotlari'}
          </small>
        </span>
        <ChevronRight aria-hidden="true" />
      </button>

      {/* Dars jadvalim (2026-12-03, @Hisobchi): nazariy/amaliy dars kunlari — darsdan oldin eslatma keladi */}
      <button type="button" className="ilv-pr-sozlama" onClick={() => setOyna('jadval')}>
        <CalendarClock aria-hidden="true" className="ilv-pr-sozlama-ik" />
        <span>Dars jadvalim</span>
        <ChevronRight aria-hidden="true" className="ilv-pr-sozlama-strelka" />
      </button>

      {/* To'lovlarim (2026-11-30, @Hisobchi) — qabul qilingan to'lovlar va kutilayotgan so'rovlar */}
      <button type="button" className="ilv-pr-sozlama" onClick={() => setOyna('tolovlar')}>
        <Receipt aria-hidden="true" className="ilv-pr-sozlama-ik" />
        <span>To‘lovlarim</span>
        <ChevronRight aria-hidden="true" className="ilv-pr-sozlama-strelka" />
      </button>

      {/* Avtomaktab (2026-12-04, egasining maketi): o'quvchi — ustoz guruhiga qo'shiladi; ustoz — guruhlari.
          2026-12-10 (@Hisobchi): guruhsiz o'quvchiga "Ustozimni guruhiga qo'shilish" (ustozni raqami/ismi bo'yicha
          topadi), "Ustoz bo'lish" o'rniga "Ustozlar sahifasi", Autostart o'quvchisiga ERP'dagi ism-sharifi va guruhi */}
      {avt && (
        <section className="ilv-pr-avt" aria-labelledby="ilv-pr-avt">
          <h2 id="ilv-pr-avt" className="ilv-pr-avt-sarlavha">Avtomaktab</h2>
          <div className="ilv-pr-avt-karta">
            <button type="button" className="ilv-pr-avt-qator" onClick={() => nav('/guruhim')}>
              <span className="ilv-pr-avt-ik"><GraduationCap aria-hidden="true" /></span>
              {avt.guruhim ? (
                <>
                  <span className="ilv-pr-avt-t">
                    <b>Guruhim</b>
                    {avt.autostart && <small>Autostart o‘quvchisi · {avt.autostart.ism}</small>}
                  </span>
                  <span className="ilv-pr-avt-qiymat"><GuruhNomi nom={avt.guruhim.nom} /></span>
                </>
              ) : (
                <span className="ilv-pr-avt-t">
                  <b>Ustozimni guruhiga qo‘shilish</b>
                  <small>Ustozingizni raqami yoki ismi bo‘yicha toping</small>
                </span>
              )}
              <ChevronRight aria-hidden="true" className="ilv-pr-avt-strelka" />
            </button>
            {avt.ustoz ? (
              <button type="button" className="ilv-pr-avt-qator" onClick={() => nav('/guruhlar')}>
                <span className="ilv-pr-avt-ik"><Presentation aria-hidden="true" /></span>
                <span className="ilv-pr-avt-t">
                  <b>Guruhlarim</b>
                  <small>Ustoz sifatida{avt.oquvchilarSoni ? ` · ${avt.oquvchilarSoni} o‘quvchi` : ''}</small>
                </span>
                <span className="ilv-pr-avt-qiymat">{avt.guruhlarSoni || ''}</span>
                <ChevronRight aria-hidden="true" className="ilv-pr-avt-strelka" />
              </button>
            ) : (
              <button type="button" className="ilv-pr-avt-qator" onClick={() => setOyna('ustoz')}>
                <span className="ilv-pr-avt-ik"><Presentation aria-hidden="true" /></span>
                <span className="ilv-pr-avt-t">
                  <b>Ustozlar sahifasi {avt.ariza?.holat !== 'kutilmoqda' && <em className="ilv-pr-avt-yangi">Yangi</em>}</b>
                  <small>Avtomaktabda dars beruvchi ustozlar uchun maxsus imkoniyat</small>
                </span>
                {avt.ariza?.holat === 'kutilmoqda' && <span className="ilv-pr-avt-qiymat kutish">Ko‘rib chiqilmoqda</span>}
                <ChevronRight aria-hidden="true" className="ilv-pr-avt-strelka" />
              </button>
            )}
          </div>
        </section>
      )}

      {/* Oxirgi ma'lumot bor bo'lsa xato ko'rsatilmaydi — o'sha ko'rinib turadi */}
      {ballXato === 'tarmoq' && !ball && (
        <div className="ilv-pr-xato" role="status">
          <span>Daraja va coin ma’lumotini yuklab bo‘lmadi</span>
          <button type="button" className="ilv-pr-xato-tugma" onClick={ballYukla}>Qayta urinish</button>
        </div>
      )}

      {ball && (
        <div className="ilv-pr-statlar">
          {/* Coin balansi va Oxirgi 7 kun — bosilsa "Coinlar nima evaziga" (2026-12-01, @Hisobchi) */}
          <Stat yozuv="Coin balansi" ikonka={<Tanga className="ilv-pr-stat-ik" />} son={raqam(ball.ball)} onClick={() => setOyna('coin')} />
          {/* Reyting o'rni — bosilsa Dunyo/O'zbekiston/viloyat/tuman bo'yicha reyting (2026-11-30, 2026-12-01, @Hisobchi) */}
          <button type="button" className="ilv-pr-stat" onClick={() => setOyna('reyting')} aria-label="Reyting o‘rni — batafsil">
            <span className="ilv-pr-stat-yozuv">Reyting o‘rni</span>
            <b className="ilv-pr-stat-son">
              <Trophy className="ilv-pr-stat-ik ilv-pr-stat-kubok" aria-hidden="true" />
              {asosiyOrin != null ? `#${raqam(asosiyOrin)}` : '—'}
            </b>
            {ball.orinlar?.viloyat != null && (
              <span className="ilv-pr-stat-hudud">
                Viloyat #{raqam(ball.orinlar.viloyat)}{ball.orinlar.tuman != null ? ` · Tuman #${raqam(ball.orinlar.tuman)}` : ''}
              </span>
            )}
          </button>
          <Stat yozuv="Faollik" ikonka={<Zap className="ilv-pr-stat-ik ilv-pr-stat-chaqmoq" aria-hidden="true" />} son={`${streak} kun`} />
          <Stat
            yozuv="Oxirgi 7 kun"
            ikonka={<KalendarGlif className="ilv-pr-stat-ik ilv-pr-stat-kalendar" />}
            son={`+${raqam(ball.oxirgi7)} coin`}
            onClick={() => setOyna('coin')}
          />
        </div>
      )}

      {ball?.promoKod && (
        <section className="ilv-pr-karta" aria-labelledby="ilv-pr-promo">
          <h2 id="ilv-pr-promo" className="ilv-pr-karta-sarlavha">Do‘stlarni taklif qiling</h2>
          {/* Promokod qanday ishlaydi (2026-12-01, @Hisobchi: "Buni aniq tartibini ishlashimiz zarur") */}
          <p className="ilv-pr-matn">Promokodingizni do‘stingizga yuboring yoki uning raqamini pastda yozib qo‘ying:</p>
          <ol className="ilv-pr-qadamlar">
            <li>
              <span>Do‘stingiz ilovada ro‘yxatdan o‘tsa</span>
              {taklifBall ? <b>+{taklifBall}<Tanga className="ilv-pr-qadam-ik" /></b> : null}
            </li>
            <li>
              <span>Autostart maktabiga o‘qishga yozilsa — do‘stingizga chegirma</span>
              {maktabBall ? <b>+{maktabBall}<Tanga className="ilv-pr-qadam-ik" /></b> : null}
            </li>
          </ol>
          <div className="ilv-pr-kod-qator">
            {/* data-notr — kirill/rus tilida ham kod o'zgarmasin */}
            <span className="ilv-pr-kod" data-notr>{ball.promoKod}</span>
            <button type="button" className="ilv-pr-ulash" onClick={() => ulash(ball.promoKod!)}>
              <Share2 aria-hidden="true" />
              <span>Ulashish</span>
            </button>
          </div>
          <div className="ilv-pr-sanoq">
            <span><b>{ball.taklif.jami}</b> ro‘yxatdan o‘tdi</span>
            <span><b>{ball.taklif.tasdiqlangan}</b> maktabga yozildi</span>
          </div>
          {xabar && <div className="ilv-pr-xabar" role="status">{xabar}</div>}
          {/* Do'stni raqami bilan taklif qilish (promokodsiz ham ishlaydi) */}
          <TaklifRaqamlari coin={taklifBall} maktab={maktabBall} />
        </section>
      )}

      {ball?.qiymatlar && (
        <section className="ilv-pr-karta" aria-labelledby="ilv-pr-qiymat">
          <h2 id="ilv-pr-qiymat" className="ilv-pr-karta-sarlavha">Coin qanday yig‘iladi</h2>
          <ul className="ilv-pr-royxat">
            {QIYMATLAR.filter(([k]) => typeof ball.qiymatlar[k] === 'number').map(([k, nom, tezOrada]) => (
              <li key={k} className={tezOrada ? 'tez-orada' : undefined}>
                <span>{nom}{tezOrada && <em className="ilv-pr-tez-orada">tez orada</em>}</span>
                <b className="ilv-pr-royxat-coin">+{ball.qiymatlar[k]} <Tanga className="ilv-pr-royxat-ik" /></b>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Sozlamalar (til, ko'rinish, hisob) — tepadagi tishli g'ildirak tugmasida */}
      {versiya && <div className="ilv-pr-versiya">Versiya {versiya}</div>}

      {oyna === 'sana' && <ImtihonSanasi joriy={sana} onClose={() => setOyna('')} onSaqla={(x) => saqla({ examDate: x })} />}
      {oyna === 'toifa' && <ToifaTanlash joriy={toifa} onClose={() => setOyna('')} onSaqla={(k) => saqla({ category: k })} />}
      {oyna === 'hudud' && (
        <HududTanlash
          viloyat={me?.user.viloyat ?? null}
          tuman={me?.user.tuman ?? null}
          onClose={() => setOyna('')}
          onSaqla={(v, t) => saqla({ viloyat: v, tuman: t })}
        />
      )}
      {oyna === 'reyting' && (
        <ReytingOyna orinlar={ball?.orinlar} hudud={ball?.hudud} onHudud={() => setOyna('hudud')} onClose={() => setOyna('')} />
      )}
      {oyna === 'tolovlar' && <TolovlarOyna onClose={() => setOyna('')} onTariflar={() => nav('/tariflar')} />}
      {oyna === 'coin' && ball && <CoinOyna ball={ball} onClose={() => setOyna('')} />}
      {oyna === 'avatar' && me && (
        <AvatarTanlash
          joriy={me.user.avatarUrl}
          ism={ism}
          onClose={() => setOyna('')}
          onSaqla={(avatarUrl) => { setMe((m) => (m ? { ...m, user: { ...m.user, avatarUrl } } : m)); api.me().then(setMe).catch(() => {}); }}
        />
      )}
      {oyna === 'jadval' && <DarsJadvaliOyna onClose={() => setOyna('')} />}
      {oyna === 'ustoz' && avt && (
        <UstozArizaOyna
          holat={avt}
          ism={ism}
          onClose={() => setOyna('')}
          onYuborildi={(ariza) => { setAvt((a) => (a ? { ...a, ariza } : a)); setOyna(''); }}
        />
      )}
    </Ekran>
  );
}
