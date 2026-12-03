import PastkiOyna from '../components/PastkiOyna';
import type { BallMen } from '../api';
import { Play } from 'lucide-react';
import { DARAJALAR, DARAJA_OSHDI, darajaIndeksi } from './darajalar';
import { Tanga, raqam } from './Tanga';
import './profil-qoshimcha.css';

/**
 * "Coinlar nima evaziga" oynasi (Profil → "Coin balansi" yoki "Oxirgi 7 kun" bosilganda; 2026-12-01, @Hisobchi:
 * "Shu joylarni bosganda — coinlar nima evaziga"). Uch qism: coin nima beradi (darajalar zinapoyasi), nima uchun
 * beriladi (Profil'dagi ro'yxat bilan bir manba) va oxirgi ikki haftada nima uchun berilgani.
 */

/** Coin nima uchun beriladi. Uchinchi qiymat — hali ishlamaydigan bo'lim ("tez orada") */
export const COIN_SABABLAR: [keyof BallMen['qiymatlar'], string, boolean?][] = [
  ['javob', 'Savolga birinchi marta to‘g‘ri javob'],
  ['faollik', 'Kunlik faollik (kunning birinchi javobi)'],
  ['seriya', '15 kun uzluksiz faollik'],
  ['shablon', 'Shablonni yiqilmasdan tugatish (3 tadan kam xato)'],
  ['sharh', 'Testlar video sharhlarini ko‘rish (har 20 talik shablon)'],
  ['nazariy', 'Smart darslar videosini ko‘rish (har dars)'],
  ['video', 'Avtodromda amaliy mashg‘ulotlarni kuzatish (har bir video)'],
  ['oktagonJang', 'Bellashuvda jang'],
  ['oktagonGalaba', 'Bellashuvda g‘alaba (qo‘shimcha)'],
  ['taklif', 'Taklif qilgan do‘stingiz ro‘yxatdan o‘tsa'],
  ['maktab', 'Do‘stingiz Autostart maktabiga yozilsa'],
];

/** Tarixdagi sabab nomlari (server BallTarix.sabab) */
const SABAB_NOMI: Record<string, string> = {
  javob: 'To‘g‘ri javoblar',
  faollik: 'Kunlik faollik',
  seriya: '15 kunlik uzluksiz faollik',
  shablon: 'Shablon yiqilmasdan tugatildi',
  imtihon: 'Imtihondan o‘tdi',
  sharh: 'Video sharhlar ko‘rildi',
  video: 'Amaliy mashg‘ulot ko‘rildi',
  oktagon: 'Bellashuv',
  'oktagon-galaba': 'Bellashuvda g‘alaba',
  taklif: 'Do‘stingiz ro‘yxatdan o‘tdi',
  maktab: 'Do‘stingiz maktabga yozildi',
  nazariy: 'Smart dars ko‘rildi',
};

const OYLAR = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
/** "2026-12-01" → "Bugun" / "Kecha" / "28-noyabr" (Toshkent vaqti bilan) */
function kunNomi(k: string) {
  const bugun = new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
  const kecha = new Date(Date.now() + 5 * 3600_000 - 86400_000).toISOString().slice(0, 10);
  if (k === bugun) return 'Bugun';
  if (k === kecha) return 'Kecha';
  const [, oy, kun] = k.split('-').map(Number);
  return `${kun}-${OYLAR[oy - 1] || ''}`;
}

export default function CoinOyna({ ball, onClose }: { ball: BallMen; onClose: () => void }) {
  const joriy = Math.max(0, darajaIndeksi(ball.daraja?.nom));
  // Tarix kunlar bo'yicha (server kun va sabab bo'yicha jamlab beradi, yangisi oldin)
  const kunlar: { kun: string; qatorlar: BallMen['tarix'] }[] = [];
  for (const t of ball.tarix || []) {
    const oxirgi = kunlar[kunlar.length - 1];
    if (oxirgi && oxirgi.kun === t.kun) oxirgi.qatorlar.push(t);
    else kunlar.push({ kun: t.kun, qatorlar: [t] });
  }

  return (
    <PastkiOyna title="Coinlar nima evaziga" subtitle="Faolligingiz uchun mukofot" onClose={onClose} className="pq-coin">
      <div className="pq-coin-balans">
        <Tanga className="pq-coin-katta" />
        <div>
          <b>{raqam(ball.ball)} coin</b>
          <span>Oxirgi 7 kunda: +{raqam(ball.oxirgi7)}</span>
        </div>
      </div>

      <h3 className="pq-bolim">Coin nima beradi</h3>
      <p className="pq-matn">
        Coin yig‘ganingiz sari darajangiz oshadi va reytingda yuqorilaysiz. Pilot darajasi uchun barcha savollarga
        kamida bir marta to‘g‘ri javob berish ham kerak.
      </p>
      <ol className="pq-zina">
        {DARAJALAR.map((d, i) => (
          <li key={d.nom} className={i < joriy ? 'otilgan' : i === joriy ? 'joriy' : undefined}>
            {/* Bosilsa — shu darajaga chiqqandagi tabrik namunasi (ilova/DarajaTabrik.tsx) */}
            <button
              type="button"
              className="pq-zina-tugma"
              onClick={() => window.dispatchEvent(new CustomEvent(DARAJA_OSHDI, { detail: { nom: d.nom, namuna: true } }))}
              aria-label={`${d.nom} darajasi tabrigini ko‘rish`}
            >
              <span className="pq-zina-ik" aria-hidden="true">{d.qahramon}</span>
              <span className="pq-zina-nom">{d.nom}{i === joriy ? ' — siz' : ''}</span>
              <b>{d.dan === 0 ? 'boshlanish' : `${raqam(d.dan)} coin`}</b>
              <Play className="pq-zina-play" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
      <p className="pq-izoh">Darajani bosing — unga chiqqaningizda chiqadigan tabrikni oldindan ko‘ring.</p>

      <h3 className="pq-bolim">Coin nima uchun beriladi</h3>
      <ul className="pq-sabablar">
        {COIN_SABABLAR.filter(([k]) => typeof ball.qiymatlar?.[k] === 'number').map(([k, nom, tezOrada]) => (
          <li key={k} className={tezOrada ? 'tez-orada' : undefined}>
            <span>{nom}{tezOrada && <em>tez orada</em>}</span>
            <b>+{ball.qiymatlar[k]}<Tanga className="pq-tanga" /></b>
          </li>
        ))}
      </ul>

      <h3 className="pq-bolim">Oxirgi coinlaringiz</h3>
      {kunlar.length === 0 ? (
        <p className="pq-matn">Oxirgi ikki haftada coin yig‘ilmagan. Bugun bitta test yeching — darhol +{ball.qiymatlar?.faollik ?? 5} coin!</p>
      ) : (
        <div className="pq-tarix">
          {kunlar.map((k) => (
            <section key={k.kun}>
              <h4>{kunNomi(k.kun)}</h4>
              <ul>
                {k.qatorlar.map((t) => (
                  <li key={t.sabab}>
                    <span>{SABAB_NOMI[t.sabab] || t.sabab}{t.soni > 1 ? ` × ${t.soni}` : ''}</span>
                    <b>+{raqam(t.miqdor)}</b>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </PastkiOyna>
  );
}
