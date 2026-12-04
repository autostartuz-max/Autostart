import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, X, CheckCircle2, AlertCircle, ChevronDown, ChevronUp, Clock } from 'lucide-react';
import { faolmi, olibTashla, useYuklashlar, yuklashBekor, type Yuklash } from '../yuklashNavbati';
import { hajm } from '../lessons';
import './yuklash-oynasi.css';

/**
 * Admin panel: video yuklash holati — har sahifada pastki o'ng burchakda (yuklashNavbati.ts). Admin boshqa bo'limga
 * o'tsa ham yuklash davom etadi va shu yerda ko'rinadi. Qator bosilsa — o'sha bo'limga o'tiladi.
 */
export default function YuklashOynasi() {
  const list = useYuklashlar();
  const nav = useNavigate();
  const [yigiq, setYigiq] = useState(false);
  if (!list.length) return null;

  const faol = list.filter(faolmi).length;
  const sarlavha = faol ? `Video yuklanmoqda · ${faol} ta` : 'Video yuklash';

  return (
    <aside className="yo-oyna" aria-label="Video yuklash holati">
      <button type="button" className="yo-bosh" onClick={() => setYigiq((x) => !x)} aria-expanded={!yigiq}>
        <Upload size={16} aria-hidden="true" />
        <b>{sarlavha}</b>
        {yigiq ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
      </button>
      {!yigiq && (
        <ul className="yo-royxat">
          {list.map((y) => <Qator key={y.id} y={y} onOch={() => nav(y.sahifa)} />)}
        </ul>
      )}
      {!yigiq && faol > 0 && <p className="yo-izoh">Boshqa bo‘limga o‘tsangiz ham yuklash davom etadi. Faqat brauzerni yopmang.</p>}
    </aside>
  );
}

function Qator({ y, onOch }: { y: Yuklash; onOch: () => void }) {
  const aktiv = faolmi(y);
  return (
    <li className={'yo-qator ' + y.holat}>
      <button type="button" className="yo-qator-t" onClick={onOch} title="Bo‘limga o‘tish">
        <span className="yo-nom">
          {y.holat === 'tayyor' && <CheckCircle2 size={15} aria-hidden="true" />}
          {y.holat === 'xato' && <AlertCircle size={15} aria-hidden="true" />}
          {y.holat === 'navbatda' && <Clock size={15} aria-hidden="true" />}
          {y.nom}
        </span>
        <small>{y.fayl} · {hajm(y.hajm)}</small>
        {y.holat === 'yuklanmoqda' && (
          <span className="yo-foiz" role="progressbar" aria-valuenow={y.foiz} aria-valuemin={0} aria-valuemax={100}>
            <i style={{ width: y.foiz + '%' }} /><em>{y.foiz}%</em>
          </span>
        )}
        {y.holat === 'navbatda' && <small className="yo-holat">Navbatda — oldingisi tugagach boshlanadi</small>}
        {y.holat === 'tayyor' && <small className="yo-holat">Yuklandi. Ilova uchun nusxa bir necha daqiqada tayyor bo‘ladi</small>}
        {y.holat === 'xato' && <small className="yo-holat">{y.xato}</small>}
      </button>
      <button
        type="button"
        className="yo-x"
        onClick={() => (aktiv ? (window.confirm(`«${y.nom}» yuklashi to‘xtatilsinmi?`) && yuklashBekor(y.id)) : olibTashla(y.id))}
        aria-label={aktiv ? 'Yuklashni to‘xtatish' : 'Yopish'}
        title={aktiv ? 'To‘xtatish' : 'Yopish'}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </li>
  );
}
