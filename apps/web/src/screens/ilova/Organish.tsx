import { useNavigate } from 'react-router-dom';
import Ekran from '../../ilova/komponentlar/Ekran';
import TepaQator, { QidiruvTugma } from '../../ilova/komponentlar/TepaQator';
import IlovaKarta from '../../ilova/komponentlar/IlovaKarta';
import { Klaper, Rul, SmartEkran, TestVideo } from '../../ilova/ikonkalar';
import '../../ilova/ekranlar.css';

/**
 * Ilova: O'rganish ekrani (pastki menyudagi "O‘rganish") — Testlar ekranining ko'rinishida: logotip + qidiruv,
 * sarlavha va 2 ustunli kartochkalar.
 * 2026-12-05 (egasi): faqat uchta bo'lim — Smart darslar, Video darsliklar (amaliy mashg'ulot videolari, /amaliy —
 * avval "Avtodrom" kartasi) va Testlarga video izohlar (shablon videolari). Mavzular va Yo'l belgilari Asosiy ekranda
 * qoldi; Darslik (nazariy) kartasi olib tashlandi — /darslik manzili va admin oynasi joyida.
 * 2026-12-08 (egasi): to'rtinchi karta — Simulyator (Unity avtodrom simulyatori, /simulyator).
 */
export default function OrganishIlova() {
  const nav = useNavigate();
  return (
    <Ekran faol="organish">
      <TepaQator ong={<QidiruvTugma onClick={() => nav('/qidiruv')} />} />
      <h1 className="ilv-ekran-sarlavha">O‘rganish</h1>
      <div className="ilv-karta-tor">
        <IlovaKarta tur="test" sarlavha={'Smart\ndarslar'} ikonka={<SmartEkran />} onClick={() => nav('/smart')} />
        <IlovaKarta tur="test" sarlavha={'Video\ndarsliklar'} ikonka={<Klaper />} onClick={() => nav('/amaliy')} />
        <IlovaKarta
          tur="test"
          qator={3}
          sarlavha={'Testlarga\nvideo\nizohlar'}
          ikonka={<TestVideo />}
          onClick={() => nav('/video-izohlar')}
        />
        {__SIM3D__ && <IlovaKarta tur="test" sarlavha="Simulyator" ikonka={<Rul />} onClick={() => nav('/simulyator')} />}
      </div>
    </Ekran>
  );
}
