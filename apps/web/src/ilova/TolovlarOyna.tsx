import { useEffect, useState } from 'react';
import { Receipt } from 'lucide-react';
import PastkiOyna from '../components/PastkiOyna';
import { api, type TolovlarJavob } from '../api';
import './profil-qoshimcha.css';

/**
 * To'lovlarim (2026-11-30, @Hisobchi: "To'lovlarim deb nomlasak ham bo'ladi — bo'lim ochib, amalga oshirilgan
 * to'lovlarni ko'rish imkonini qilsak"). Qabul qilingan to'lovlar (obunalar: tarif, summa, muddat, holat)
 * va hali qabul qilinmagan so'rovlar.
 */
const sana = (s: string) => {
  const d = new Date(s);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
};
const narx = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' so‘m';

export default function TolovlarOyna({ onClose, onTariflar }: { onClose: () => void; onTariflar: () => void }) {
  const [j, setJ] = useState<TolovlarJavob | null>(null);
  const [xato, setXato] = useState('');

  useEffect(() => {
    api.tolovlar().then(setJ).catch((e: any) => setXato(e?.message || 'To‘lovlarni yuklab bo‘lmadi'));
  }, []);

  const hozir = Date.now();
  const holat = (t: TolovlarJavob['tolovlar'][number]) =>
    t.faol ? { k: 'faol', m: 'Faol' } : new Date(t.boshlandi).getTime() > hozir ? { k: 'navbat', m: 'Navbatda' } : { k: 'tugagan', m: 'Tugagan' };
  const bosh = j && !j.tolovlar.length && !j.kutilmoqda.length;

  return (
    <PastkiOyna title="To‘lovlarim" subtitle="Tarif to‘lovlaringiz tarixi" onClose={onClose}>
      {xato ? (
        <div className="pq-bosh">{xato}</div>
      ) : !j ? (
        <div className="pq-bosh">Yuklanmoqda…</div>
      ) : (
        <>
          {j.ustoz && <div className="pq-ustoz">Siz ustoz sifatida <b>Premium</b> tarifidan bepul va muddatsiz foydalanasiz.</div>}
          {bosh && (
            <div className="pq-bosh">
              <Receipt aria-hidden="true" />
              <p>Hozircha to‘lovlar yo‘q</p>
              <button type="button" className="pq-tugma" onClick={onTariflar}>Tariflarni ko‘rish</button>
            </div>
          )}
          <div className="pq-tolovlar">
            {j.kutilmoqda.map((s) => (
              <div key={'s' + s.id} className="pq-tolov">
                <div className="pq-tolov-t">
                  <b>{s.nom}</b>
                  <small>So‘rov: {sana(s.sana)}{s.dostTelefonlar.length ? ` · do‘stlar: ${s.dostTelefonlar.length}` : ''}</small>
                </div>
                <div className="pq-tolov-o">
                  <b>{narx(s.narx)}</b>
                  <span className="pq-holat kut">To‘lov kutilmoqda</span>
                </div>
              </div>
            ))}
            {j.tolovlar.map((t) => {
              const h = holat(t);
              return (
                <div key={t.id} className="pq-tolov">
                  <div className="pq-tolov-t">
                    <b>{t.nom}{t.dostlar ? ' — Do‘stlar tarifi' : ''}</b>
                    <small>{sana(t.boshlandi)} – {sana(t.tugaydi)}</small>
                  </div>
                  <div className="pq-tolov-o">
                    <b>{t.dostHisobidan ? 'Do‘stingiz to‘lagan' : t.narx ? narx(t.narx) : 'Bepul'}</b>
                    <span className={'pq-holat ' + h.k}>{h.m}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </PastkiOyna>
  );
}
