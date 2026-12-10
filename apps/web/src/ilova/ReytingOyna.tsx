import { useEffect, useRef, useState } from 'react';
import { BadgeCheck, MapPin } from 'lucide-react';
import PastkiOyna from '../components/PastkiOyna';
import { api, type BallMen, type ReytingDoira, type ReytingJavob } from '../api';
import { CHET_EL } from '../hudud/hududlar';
import { Tanga, raqam } from './Tanga';
import { Avatar } from './avatarlar';
import './profil-qoshimcha.css';

/**
 * Reyting oynasi (Profil → "Reyting o'rni"), coin bo'yicha.
 * 2026-11-30, @Hisobchi: "O'zbekiston bo'yicha va viloyat, tumanidagi o'rinlari". 2026-12-01: "Duolingo'dagidek —
 * Dunyo, Uzb, viloyatim, tumanim" (avatar, medallar, mening qatorim ajralib turadi); "200 kishidan ko'pi
 * ko'rinmayapti" — endi 50 tadan "Yana ko'rsatish" bilan hamma ko'rinadi. Manzil kiritilmagan bo'lsa — maslahat.
 */
const DOIRALAR: { k: ReytingDoira; nom: string }[] = [
  { k: 'dunyo', nom: 'Dunyo' },
  { k: 'uzb', nom: 'O‘zbekiston' },
  { k: 'viloyat', nom: 'Viloyatim' },
  { k: 'tuman', nom: 'Tumanim' },
];
type Qator = ReytingJavob['top'][number];

/** Profil kartasidagi o'rin bilan bir xil: chet eldagilarga — Dunyo, qolganlarga — O'zbekiston */
export const asosiyDoira = (hudud?: BallMen['hudud']): ReytingDoira => (hudud?.viloyat === CHET_EL ? 'dunyo' : 'uzb');

const harf = (ism: string) => (Array.from(ism.trim())[0] || '?').toUpperCase();

export default function ReytingOyna({ orinlar, hudud, onHudud, onClose }: {
  orinlar?: BallMen['orinlar'];
  hudud?: BallMen['hudud'];
  /** "Manzilni kiritish" — Profil hudud oynasini ochadi */
  onHudud: () => void;
  onClose: () => void;
}) {
  const [doira, setDoira] = useState<ReytingDoira>(() => asosiyDoira(hudud));
  const [javob, setJavob] = useState<ReytingJavob | null>(null);
  const [qatorlar, setQatorlar] = useState<Qator[]>([]);
  const [xato, setXato] = useState('');
  const [band, setBand] = useState(false);
  const joriy = useRef(doira);

  useEffect(() => {
    joriy.current = doira;
    let faol = true;
    setJavob(null);
    setQatorlar([]);
    setXato('');
    api.ballReyting(doira)
      .then((r) => { if (!faol) return; setJavob(r); setQatorlar(r.top); })
      .catch((e: any) => faol && setXato(e?.message || 'Reytingni yuklab bo‘lmadi'));
    return () => { faol = false; };
  }, [doira]);

  // Keyingi 50 ta
  const yana = () => {
    if (band || !javob?.keyingi) return;
    const d = doira;
    setBand(true);
    api.ballReyting(d, qatorlar.length)
      .then((r) => { if (joriy.current !== d) return; setJavob(r); setQatorlar((q) => [...q, ...r.top]); })
      .catch((e: any) => setXato(e?.message || 'Yuklab bo‘lmadi'))
      .finally(() => setBand(false));
  };

  // Tanlangan doiradagi o'rin — kelgan javobdan (yangiroq), qolganlari Profil ma'lumotidan
  const orin = (d: ReytingDoira) => (javob && javob.doira === d ? javob.men.orin : orinlar?.[d] ?? null);
  const doiraNomi = (d: ReytingDoira) =>
    d === 'dunyo' ? 'Butun dunyo' : d === 'uzb' ? 'O‘zbekiston' : d === 'viloyat' ? hudud?.viloyat || '' : hudud?.tuman || '';
  const menRoyxatda = qatorlar.some((x) => x.men);
  const manzilYoq = !hudud?.viloyat;

  return (
    <PastkiOyna title="Reyting" subtitle="Yig‘ilgan coin bo‘yicha o‘rningiz" onClose={onClose} className="pq-reyting">
      <div className="pq-orinlar" role="tablist">
        {DOIRALAR.map(({ k, nom }) => (
          <button key={k} type="button" role="tab" aria-selected={doira === k} className={'pq-orin' + (doira === k ? ' on' : '')} onClick={() => setDoira(k)}>
            <b>{orin(k) != null ? `#${raqam(orin(k)!)}` : '—'}</b>
            <span>{nom}</span>
          </button>
        ))}
      </div>

      {/* @Hisobchi: "reytingda aniq o'rningizni ko'rish uchun sozlash bo'limidan manzilingizni kiriting" */}
      {manzilYoq && !javob?.hududYoq && (
        <div className="pq-maslahat" role="note">
          <MapPin aria-hidden="true" />
          <p>Reytingda aniq o‘rningizni ko‘rish uchun manzilingizni kiriting</p>
          <button type="button" onClick={onHudud}>Kiritish</button>
        </div>
      )}

      {javob?.hududYoq ? (
        <div className="pq-bosh">
          <MapPin aria-hidden="true" />
          <p>{doira === 'tuman' ? 'Tumaningizdagi' : 'Viloyatingizdagi'} o‘rningizni ko‘rish uchun manzilingizni kiriting</p>
          <button type="button" className="pq-tugma" onClick={onHudud}>Manzilni kiritish</button>
        </div>
      ) : javob?.chetda ? (
        <div className="pq-bosh">
          <p>Siz chet elda yashaysiz — O‘zbekiston reytingida ko‘rinmaysiz. Dunyo reytingidagi o‘rningizga qarang.</p>
          <button type="button" className="pq-tugma" onClick={() => setDoira('dunyo')}>Dunyo reytingi</button>
        </div>
      ) : xato && !qatorlar.length ? (
        <div className="pq-bosh">{xato}</div>
      ) : !javob ? (
        <div className="pq-bosh">Yuklanmoqda…</div>
      ) : qatorlar.length === 0 ? (
        <div className="pq-bosh">Bu yerda hali hech kim coin yig‘magan</div>
      ) : (
        <>
          {/* 2026-12-10, @Hisobchi #50: guvohnomasini "Autostart ilovasidan foydalanib oldim" deb belgilaganlar — ✓ */}
          {javob.gvJami !== undefined && (
            <div className="pq-gv-jami">
              <BadgeCheck aria-hidden="true" />
              <span>
                {javob.gvJami > 0
                  ? `${raqam(javob.gvJami)} kishi haydovchilik guvohnomasini Autostart ilovasidan foydalanib oldi`
                  : 'Belgi — haydovchilik guvohnomasini Autostart ilovasidan foydalanib olganlar'}
              </span>
            </div>
          )}
          <div className="pq-doira-nom">
            <span>{doiraNomi(doira)}</span>
            <small>{raqam(javob.jami)} kishi</small>
          </div>
          <ol className="pq-royxat">
            {qatorlar.map((x, i) => (
              <li key={i} className={x.men ? 'men' : undefined}>
                <span className={'pq-n' + (x.orin <= 3 ? ' medal m' + x.orin : '')}>{x.orin}</span>
                {x.av
                  ? <Avatar url={x.av} ism={x.ism} className="pq-av" />
                  : <span className={'pq-av r' + (x.r ?? 0)} aria-hidden="true">{harf(x.ism)}</span>}
                {x.gv ? (
                  <span className="pq-ism pq-ism-gv">
                    <span>{x.ism}{x.men ? ' (siz)' : ''}</span>
                    <BadgeCheck className="pq-gv" aria-label="Guvohnomani Autostart ilovasidan foydalanib olgan" />
                  </span>
                ) : (
                  <span className="pq-ism">{x.ism}{x.men ? ' (siz)' : ''}</span>
                )}
                <b className="pq-ball">{raqam(x.ball)}<Tanga className="pq-tanga" /></b>
              </li>
            ))}
            {/* Men hali yuklanmagan qismda bo'lsam — pastda doim ko'rinib turadigan o'z qatorim */}
            {!menRoyxatda && javob.men.orin != null && (
              <li className="men pq-alohida">
                <span className="pq-n">{raqam(javob.men.orin)}</span>
                <span className="pq-av pq-av-men" aria-hidden="true">★</span>
                <span className="pq-ism">Siz</span>
                <b className="pq-ball">{raqam(javob.men.ball)}<Tanga className="pq-tanga" /></b>
              </li>
            )}
          </ol>
          {javob.keyingi && (
            <button type="button" className="pq-yana" onClick={yana} disabled={band}>
              {band ? 'Yuklanmoqda…' : `Yana ko‘rsatish (${raqam(javob.jami - qatorlar.length)} kishi)`}
            </button>
          )}
          {xato && <p className="pq-izoh">{xato}</p>}
        </>
      )}
      {javob && !javob.hududYoq && !javob.chetda && javob.men.orin == null && (
        <p className="pq-izoh">Coin yig‘ganingizdan keyin reytingda o‘rningiz ko‘rinadi.</p>
      )}
    </PastkiOyna>
  );
}
