import { useRef, useState } from 'react';
import { Camera, Check, Trash2 } from 'lucide-react';
import PastkiOyna from '../components/PastkiOyna';
import { api } from '../api';
import { AVATARLAR, Avatar } from './avatarlar';
import './avatar.css';

/**
 * Avatar tanlash oynasi (Profil, ilova va sayt): o'z rasmini yuklash (3x4 yoki istalgan — server 320×320 ga kesadi)
 * yoki tayyor chizilgan avatarlardan tanlash. Tanlov darhol saqlanadi.
 */
export default function AvatarTanlash({ joriy, ism, onClose, onSaqla }: {
  joriy: string | null | undefined;
  ism: string;
  onClose: () => void;
  onSaqla: (avatarUrl: string | null) => void;
}) {
  const [band, setBand] = useState<string | null>(null);
  const [xato, setXato] = useState('');
  const fayl = useRef<HTMLInputElement>(null);

  const bajar = async (kalit: string, ish: () => Promise<{ avatarUrl: string | null }>) => {
    if (band) return;
    setBand(kalit);
    setXato('');
    try {
      const r = await ish();
      onSaqla(r.avatarUrl);
      onClose();
    } catch (e: any) {
      setXato(e?.message || 'Saqlab bo‘lmadi. Internetni tekshiring.');
    } finally {
      setBand(null);
    }
  };

  return (
    <PastkiOyna title="Avatar" subtitle="O‘z rasmingiz yoki tayyor avatar" onClose={onClose} className="keng-markaz av-oyna">
      <div className="av-joriy"><Avatar url={joriy} ism={ism} className="av-katta" /></div>
      <input ref={fayl} type="file" accept="image/*" hidden
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) bajar('rasm', () => api.avatarYukla(f)); }} />
      <button type="button" className="av-yukla" disabled={!!band} onClick={() => fayl.current?.click()}>
        <Camera aria-hidden="true" /> {band === 'rasm' ? 'Yuklanmoqda…' : 'O‘z rasmimni qo‘yish'}
      </button>
      <p className="av-izoh">Rasmingiz reytingda boshqalarga ham ko‘rinadi.</p>
      {xato && <div className="av-xato" role="alert">{xato}</div>}
      <div className="av-tor">
        {AVATARLAR.map((a) => {
          const tanlangan = joriy === 'preset:' + a.kalit;
          return (
            <button key={a.kalit} type="button" className={'av-katak' + (tanlangan ? ' on' : '')} disabled={!!band} aria-label={a.nom}
              onClick={() => bajar(a.kalit, () => api.avatarTanla(a.kalit))}>
              <span className="avatar av-orta">{a.rasm}</span>
              {tanlangan && <span className="av-belgi"><Check aria-hidden="true" /></span>}
              <small>{band === a.kalit ? '…' : a.nom}</small>
            </button>
          );
        })}
      </div>
      {joriy && (
        <button type="button" className="av-olib" disabled={!!band} onClick={() => bajar('ochir', () => api.avatarTanla(null))}>
          <Trash2 aria-hidden="true" /> Avatarni olib tashlash
        </button>
      )}
    </PastkiOyna>
  );
}
