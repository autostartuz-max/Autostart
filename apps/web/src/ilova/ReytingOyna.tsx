import { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import PastkiOyna from '../components/PastkiOyna';
import { api, type BallMen, type ReytingDoira, type ReytingJavob } from '../api';
import './profil-qoshimcha.css';

/**
 * Reyting oynasi (Profil → "Reyting o'rni"). 2026-11-30, @Hisobchi: "Foydalanuvchi O'zbekiston bo'yicha va
 * viloyat, tumanidagi o'rinlarini aks ettiradigan bo'lishi kerak". Coin bo'yicha: uchta doira (o'rni yuqorida),
 * tanlangan doirada eng yaxshi 50 ta. Hudud tanlanmagan bo'lsa — tanlashga taklif.
 */
const DOIRALAR: ReytingDoira[] = ['uzb', 'viloyat', 'tuman'];

export default function ReytingOyna({ orinlar, hudud, onHudud, onClose }: {
  orinlar?: BallMen['orinlar'];
  hudud?: BallMen['hudud'];
  /** "Hududni tanlash" — Profil hudud oynasini ochadi */
  onHudud: () => void;
  onClose: () => void;
}) {
  const [doira, setDoira] = useState<ReytingDoira>('uzb');
  const [javob, setJavob] = useState<ReytingJavob | null>(null);
  const [xato, setXato] = useState('');

  useEffect(() => {
    let faol = true;
    setJavob(null);
    setXato('');
    api.ballReyting(doira)
      .then((r) => faol && setJavob(r))
      .catch((e: any) => faol && setXato(e?.message || 'Reytingni yuklab bo‘lmadi'));
    return () => { faol = false; };
  }, [doira]);

  const nomi = (d: ReytingDoira) => (d === 'uzb' ? 'O‘zbekiston' : d === 'viloyat' ? hudud?.viloyat || 'Viloyat' : hudud?.tuman || 'Tuman');
  // Tanlangan doiradagi o'rin — kelgan javobdan (yangiroq), qolganlari Profil ma'lumotidan
  const orin = (d: ReytingDoira) => (javob && javob.doira === d ? javob.men.orin : orinlar?.[d] ?? null);
  const menRoyxatda = !!javob?.top.some((x) => x.men);

  return (
    <PastkiOyna title="Reyting" subtitle="Yig‘ilgan coin bo‘yicha o‘rningiz" onClose={onClose}>
      <div className="pq-orinlar" role="tablist">
        {DOIRALAR.map((d) => (
          <button key={d} type="button" role="tab" aria-selected={doira === d} className={'pq-orin' + (doira === d ? ' on' : '')} onClick={() => setDoira(d)}>
            <b>{orin(d) != null ? `#${orin(d)}` : '—'}</b>
            <span>{nomi(d)}</span>
          </button>
        ))}
      </div>

      {javob?.hududYoq ? (
        <div className="pq-bosh">
          <MapPin aria-hidden="true" />
          <p>Viloyat va tumandagi o‘rningizni ko‘rish uchun hududingizni tanlang</p>
          <button type="button" className="pq-tugma" onClick={onHudud}>Hududni tanlash</button>
        </div>
      ) : xato ? (
        <div className="pq-bosh">{xato}</div>
      ) : !javob ? (
        <div className="pq-bosh">Yuklanmoqda…</div>
      ) : javob.top.length === 0 ? (
        <div className="pq-bosh">Bu hududda hali hech kim coin yig‘magan</div>
      ) : (
        <ol className="pq-royxat">
          {javob.top.map((x, i) => (
            <li key={i} className={x.men ? 'men' : undefined}>
              <span className={'pq-n' + (x.orin <= 3 ? ' top' : '')}>{x.orin}</span>
              <span className="pq-ism">{x.ism}{x.men ? ' (siz)' : ''}</span>
              <b className="pq-ball">{x.ball}</b>
            </li>
          ))}
          {/* Men 50 talikda bo'lmasam — oxirida o'z qatorim */}
          {!menRoyxatda && javob.men.orin != null && (
            <li className="men pq-alohida">
              <span className="pq-n">{javob.men.orin}</span>
              <span className="pq-ism">Siz</span>
              <b className="pq-ball">{javob.men.ball}</b>
            </li>
          )}
        </ol>
      )}
      {javob && !javob.hududYoq && javob.men.orin == null && (
        <p className="pq-izoh">Coin yig‘ganingizdan keyin reytingda o‘rningiz ko‘rinadi.</p>
      )}
    </PastkiOyna>
  );
}
