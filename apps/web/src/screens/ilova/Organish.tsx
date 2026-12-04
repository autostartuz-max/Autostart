import { useNavigate } from 'react-router-dom';
import Ekran from '../../ilova/komponentlar/Ekran';
import TepaQator, { QidiruvTugma } from '../../ilova/komponentlar/TepaQator';
import IlovaKarta from '../../ilova/komponentlar/IlovaKarta';
import { Kitoblar, Mashina, Papka, SmartEkran, YolBelgisi } from '../../ilova/ikonkalar';
import '../../ilova/ekranlar.css';

/**
 * Ilova: O'rganish ekrani (pastki menyudagi "O‘rganish"). Namunada yo'q — Testlar ekranining
 * ko'rinishida: logotip + qidiruv, sariq sarlavha va 2 ustunli kartochkalar.
 */
export default function OrganishIlova() {
  const nav = useNavigate();
  return (
    <Ekran faol="organish">
      <TepaQator ong={<QidiruvTugma onClick={() => nav('/qidiruv')} />} />
      <h1 className="ilv-ekran-sarlavha">O‘rganish</h1>
      <div className="ilv-karta-tor">
        {/* Darslik — nazariy darslar (2026-12-04: admin saytda /darslik/boshqaruv da yozadi); amaliy videolar Avtodrom'da */}
        <IlovaKarta tur="test" sarlavha="Darslik" ikonka={<Kitoblar />} onClick={() => nav('/darslik')} />
        <IlovaKarta tur="test" sarlavha="Mavzular" ikonka={<Papka />} onClick={() => nav('/mavzular')} />
        <IlovaKarta tur="test" sarlavha="Yo‘l belgilari" ikonka={<YolBelgisi />} onClick={() => nav('/belgilar')} />
        <IlovaKarta tur="test" sarlavha="Avtodrom" ikonka={<Mashina />} onClick={() => nav('/amaliy')} />
        {/* Smart darslar (2026-12-03): muhim mavzular — video va testlar, Premium */}
        <IlovaKarta tur="test" sarlavha={'Smart\ndarslar'} ikonka={<SmartEkran />} onClick={() => nav('/smart')} />
        {/* 3D simulyator kartalari olib tashlandi (2026-11-24, foydalanuvchi talabi); /simulyator manzili qoldi */}
      </div>
    </Ekran>
  );
}
