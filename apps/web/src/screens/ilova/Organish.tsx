import { useNavigate } from 'react-router-dom';
import Ekran from '../../ilova/komponentlar/Ekran';
import TepaQator, { QidiruvTugma } from '../../ilova/komponentlar/TepaQator';
import IlovaKarta from '../../ilova/komponentlar/IlovaKarta';
import { Kitoblar, Klaper, Mashina, Papka, Rul, SmartEkran, TestVideo, YolBelgisi } from '../../ilova/ikonkalar';
import '../../ilova/ekranlar.css';

/**
 * Ilova: O'rganish ekrani (pastki menyudagi "O‘rganish") — Testlar ekranining ko'rinishida: logotip + qidiruv,
 * sarlavha va 2 ustunli kartochkalar.
 * 2026-12-05 da egasi "Smart darslar, Video darsliklar, Testlarga video izohlar bo'lishi kerak" degan — bu "faqat shular
 * qolsin" deb noto'g'ri tushunilib, Darslik, Mavzular va Yo'l belgilari olib tashlangan, Avtodrom nomi almashtirilgan edi.
 * 2026-12-08 da qaytarildi. Egasi aniq aytmasa, bu yerdagi kartani olib tashlama va nomini o'zgartirma.
 * 2026-12-10 (egasi aniq aytdi): "Avtodrom" → "Avtodrom amaliy mashg'ulot video darslar"; "Video darsliklar" — o'z sahifasi.
 */
export default function OrganishIlova() {
  const nav = useNavigate();
  return (
    <Ekran faol="organish">
      <TepaQator ong={<QidiruvTugma onClick={() => nav('/qidiruv')} />} />
      <h1 className="ilv-ekran-sarlavha">O‘rganish</h1>
      <div className="ilv-karta-tor">
        {/* Darslik — nazariy darslar (admin saytda /darslik/boshqaruv da yozadi) */}
        <IlovaKarta tur="test" sarlavha="Darslik" ikonka={<Kitoblar />} onClick={() => nav('/darslik')} />
        <IlovaKarta tur="test" sarlavha="Mavzular" ikonka={<Papka />} onClick={() => nav('/mavzular')} />
        <IlovaKarta tur="test" sarlavha="Yo‘l belgilari" ikonka={<YolBelgisi />} onClick={() => nav('/belgilar')} />
        {/* 2026-12-10, @Hisobchi: "«Avtodrom amaliy mashg‘ulot video darslar» deb nomlasak" (avval "Avtodrom") */}
        <IlovaKarta
          tur="test"
          qator={4}
          sarlavha={'Avtodrom\namaliy\nmashg‘ulot\nvideo darslar'}
          ikonka={<Mashina />}
          onClick={() => nav('/amaliy')}
        />
        {/* Smart darslar (2026-12-03): muhim mavzular — video va testlar, Premium */}
        <IlovaKarta tur="test" sarlavha={'Smart\ndarslar'} ikonka={<SmartEkran />} onClick={() => nav('/smart')} />
        {/* Simulyator (2026-12-08): Unity avtodrom simulyatori; u qo'shilmagan yig'ishda karta ko'rinmaydi (vite.config.ts) */}
        {__SIM3D__ && <IlovaKarta tur="test" sarlavha="Simulyator" ikonka={<Rul />} onClick={() => nav('/simulyator')} />}
        {/* Video darsliklar — alohida papka (2026-12-10, @Hisobchi: "«Video darsliklar» alohida papka qilib turamiz"):
            nazariy video darslar, admin /amaliy/boshqaruv da "Nazariy" toifasida joylaydi (avval /amaliy ni ochardi) */}
        <IlovaKarta tur="test" sarlavha={'Video\ndarsliklar'} ikonka={<Klaper />} onClick={() => nav('/video-darsliklar')} />
        <IlovaKarta
          tur="test"
          qator={3}
          sarlavha={'Testlarga\nvideo\nizohlar'}
          ikonka={<TestVideo />}
          onClick={() => nav('/video-izohlar')}
        />
      </div>
    </Ekran>
  );
}
