import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, Clock, PhoneCall, RefreshCw, RotateCcw, TriangleAlert, Users } from 'lucide-react';
import { api, hasToken, type TolovHolat } from '../api';
import { mobilIlova } from '../native';
import { TarifLogo } from '../tarif/Logolar';
import { TOLOV_KONTAKT_ZAXIRA, narxMatn } from '../tarif/holat';
import '../tarif/tarif.css';
import '../tarif/tolov.css';

/** Tasdiq kutilayotganda holat shuncha vaqt (har 3 soniyada) tekshiriladi */
const KUTISH = 90_000;

/**
 * To'lovdan qaytish sahifasi — /tolov/<kod> (2026-12-11). Payme/Click to'lovdan keyin shu yerga qaytaradi.
 * Kirmasdan ham ochiladi: ilovadan to'langanda u tizim brauzerida ochiladi (kod imzolangan, faqat holat ko'rinadi).
 */
export default function TolovNatija() {
  const { kod = '' } = useParams();
  const nav = useNavigate();
  const [h, setH] = useState<TolovHolat | null>(null);
  const [topilmadi, setTopilmadi] = useState(false);
  const [kutishTugadi, setKutishTugadi] = useState(false);
  const boshi = useRef(Date.now());
  const kirgan = hasToken() || mobilIlova();

  useEffect(() => {
    let tirik = true;
    let taymer: number | undefined;
    const tekshir = async () => {
      try {
        const r = await api.tolovHolat(kod);
        if (!tirik) return;
        setH(r);
        if (r.holat === 'tolandi') {
          // Shu brauzerda kirilgan bo'lsa — tarif holati darhol yangilansin
          if (hasToken()) api.tarif().catch(() => { /* keyinroq */ });
          return;
        }
        if (r.holat !== 'kutilmoqda' || r.muddatiOtgan) return;
      } catch (e: any) {
        if (!tirik) return;
        if (e?.status === 404 || e?.status === 400) { setTopilmadi(true); return; }
      }
      if (Date.now() - boshi.current > KUTISH) { setKutishTugadi(true); return; }
      taymer = window.setTimeout(tekshir, 3000);
    };
    tekshir();
    return () => { tirik = false; clearTimeout(taymer); };
  }, [kod]);

  const kontakt = TOLOV_KONTAKT_ZAXIRA;
  const tizim = h?.tizim === 'click' ? 'Click' : 'Payme';
  const tariflarga = () => (kirgan ? nav('/tariflar', { replace: true }) : (window.location.href = '/'));
  const ikkinchi = (
    <button type="button" className="tl-ikkinchi" onClick={tariflarga}>{kirgan ? 'Tariflarga qaytish' : 'Bosh sahifa'}</button>
  );
  const qongiroq = (
    <div className="tl-qongiroq">
      Savol bo‘lsa — call-markaz: <a href={'tel:' + kontakt.tel}><PhoneCall size={13} aria-hidden="true" /> {kontakt.telefon}</a>
    </div>
  );
  const tarifQatori = h && (
    <div className="tf-oyna-tarif">
      <TarifLogo kod={h.tarif} size={26} />
      <span>{h.nom} — {narxMatn(h.summa)}</span>
    </div>
  );

  let ichi: React.ReactNode;
  if (topilmadi) {
    ichi = (
      <>
        <div className="tf-oyna-belgi tl-belgi-xira"><TriangleAlert aria-hidden="true" /></div>
        <h2>To‘lov topilmadi</h2>
        <p>Havola noto‘g‘ri yoki eskirgan. To‘lovlaringizni “To‘lovlarim” bo‘limida ko‘rishingiz mumkin.</p>
        {ikkinchi}
      </>
    );
  } else if (!h) {
    ichi = (
      <>
        <div className="spinner" />
        <h2>To‘lov tekshirilmoqda…</h2>
      </>
    );
  } else if (h.holat === 'tolandi') {
    ichi = (
      <>
        <div className="tf-oyna-belgi"><Check aria-hidden="true" /></div>
        <h2>To‘lov qabul qilindi!</h2>
        {tarifQatori}
        <p>Tarifingiz yoqildi — barcha imkoniyatlardan foydalanishingiz mumkin.</p>
        {h.dostlar && (
          <p className="tf-dost-izoh">
            <Users aria-hidden="true" />
            <span>Do‘stlaringizga ham Premium yoqildi. Hali ro‘yxatdan o‘tmagan bo‘lsa — o‘z raqami bilan kirganda yoqiladi.</span>
          </p>
        )}
        {h.manba === 'ilova' && !mobilIlova() ? (
          <p className="tl-qaytish">Endi Autostart ilovasiga qayting — tarifingiz u yerda ham yoqilgan.</p>
        ) : (
          <button type="button" className="tf-tugma" onClick={tariflarga}>{kirgan ? 'Tariflarga o‘tish' : 'Bosh sahifa'}</button>
        )}
      </>
    );
  } else if (h.holat === 'qaytarildi') {
    ichi = (
      <>
        <div className="tf-oyna-belgi tl-belgi-xira"><RotateCcw aria-hidden="true" /></div>
        <h2>To‘lov qaytarilgan</h2>
        {tarifQatori}
        <p>Bu to‘lov bo‘yicha pul qaytarilgan, tarif o‘chirilgan.</p>
        {ikkinchi}
        {qongiroq}
      </>
    );
  } else if (h.holat === 'bekor' || h.muddatiOtgan) {
    ichi = (
      <>
        <div className="tf-oyna-belgi tl-belgi-xira"><Clock aria-hidden="true" /></div>
        <h2>{h.muddatiOtgan ? 'Buyurtma muddati o‘tgan' : 'Buyurtma bekor qilingan'}</h2>
        {tarifQatori}
        <p>Tariflar sahifasidan tarifni qaytadan tanlab to‘lang.</p>
        <button type="button" className="tf-tugma" onClick={tariflarga}>{kirgan ? 'Tariflarga o‘tish' : 'Bosh sahifa'}</button>
      </>
    );
  } else if (h.oxirgiUrinish === 'jarayonda' && !kutishTugadi) {
    ichi = (
      <>
        <div className="spinner" />
        <h2>To‘lov tasdiqlanmoqda…</h2>
        {tarifQatori}
        <p><span data-notr>{tizim}</span> to‘lovni tasdiqlashi bir necha soniya olishi mumkin. Sahifani yopmang.</p>
      </>
    );
  } else if (h.oxirgiUrinish === 'jarayonda') {
    ichi = (
      <>
        <div className="tf-oyna-belgi tl-belgi-kut"><Clock aria-hidden="true" /></div>
        <h2>To‘lov hali tasdiqlanmadi</h2>
        {tarifQatori}
        <p>Kartangizdan pul yechilgan bo‘lsa, tarif tasdiq kelishi bilan avtomatik yoqiladi. Bir necha daqiqadan so‘ng sahifani yangilang.</p>
        <button type="button" className="tf-tugma tf-qongiroq" onClick={() => window.location.reload()}>
          <RefreshCw aria-hidden="true" /><span>Sahifani yangilash</span>
        </button>
        {qongiroq}
      </>
    );
  } else {
    // Kutilmoqda: urinish bo'lmagan (to'lov sahifasidan qaytib ketilgan) yoki oxirgi urinish o'tmagan
    const otmadi = h.oxirgiUrinish === 'bekor';
    ichi = (
      <>
        <div className="tf-oyna-belgi tl-belgi-ogoh"><TriangleAlert aria-hidden="true" /></div>
        <h2>{otmadi ? 'To‘lov amalga oshmadi' : 'To‘lov yakunlanmagan'}</h2>
        {tarifQatori}
        <p>
          {otmadi
            ? 'Kartadan pul yechilmadi. Kartadagi mablag‘ni tekshirib, qayta urinib ko‘ring yoki boshqa karta bilan to‘lang.'
            : 'Tarif hali to‘lanmagan. To‘lovni davom ettirishingiz mumkin.'}
        </p>
        {h.url && (
          <button type="button" className="tf-tugma" onClick={() => { window.location.href = h.url!; }}>
            {otmadi ? 'Qayta urinib ko‘rish' : 'To‘lovni davom ettirish'}
          </button>
        )}
        {ikkinchi}
        {qongiroq}
      </>
    );
  }

  return (
    <div className="tl-sahifa">
      <div className="tl-brend" data-notr>AUTOSTART</div>
      <div className="tf-oyna tl-natija" role="status" aria-live="polite">{ichi}</div>
    </div>
  );
}
