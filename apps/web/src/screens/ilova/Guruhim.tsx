import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronRight, GraduationCap } from 'lucide-react';
import { useOrqaga } from '../../orqaga';
import { api, type Guruhim as GuruhimJavob } from '../../api';
import { qolganKun, sanaKaliti } from '../../components/ImtihonSanasi';
import { AvtEkran, AvtTepa, OquvchiTana, qachondanBeri } from '../../ilova/avtomaktab/yordam';
import { TasdiqOyna } from '../../ilova/avtomaktab/oynalar';

/**
 * Ilova: "Guruhim" (/guruhim, 2026-12-04) — o'quvchi ustozining guruhiga kod bilan qo'shiladi va o'z natijasini,
 * guruhdagi o'rnini ko'radi (egasining qarori: boshqalarning foizi faqat ustozga). ?kod=ABC123 — kod oldindan yoziladi.
 * Autostart o'quvchisi (telefoni ERP'da) — guruhi ERP'dan, kod kerak emas; guruh kartasi guruhdoshlar reytingini ochadi.
 */
export default function Guruhim() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const orqaga = useOrqaga('/men');
  const [d, setD] = useState<GuruhimJavob | null>(null);
  const [xato, setXato] = useState('');
  const [kod, setKod] = useState(() => (sp.get('kod') || '').toUpperCase().slice(0, 6));
  const [band, setBand] = useState(false);
  const [kodXato, setKodXato] = useState('');
  const [almashtir, setAlmashtir] = useState<string | null>(null); // 409: joriy guruh haqida matn
  const [chiq, setChiq] = useState(false);

  const yukla = useCallback(() => {
    api.guruhim().then(setD).catch((e: any) => setXato(e?.message || 'Yuklab bo‘lmadi'));
  }, []);
  useEffect(() => { yukla(); }, [yukla]);

  const qoshil = async (majbur = false) => {
    setBand(true);
    setKodXato('');
    try {
      await api.guruhgaQoshil(kod, majbur);
      setAlmashtir(null);
      setKod('');
      yukla();
    } catch (e: any) {
      if (e?.status === 409) setAlmashtir(e.message);
      else setKodXato(e?.message || 'Xatolik. Qayta urinib ko‘ring');
    } finally {
      setBand(false);
    }
  };

  const g = d?.guruh;
  const erp = d?.manba === 'erp';
  const k = sanaKaliti(g?.imtihon);
  const qoldi = k ? qolganKun(k) : -1;

  const kodFormasi = (
    <section className="avt-karta avt-qoshil">
      <label className="avt-maydon">
        <span>{g ? 'Boshqa guruhga o‘tish uchun kod' : 'Ustozingiz bergan guruh kodi'}</span>
        <input
          value={kod}
          onChange={(e) => setKod(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
          placeholder="ABC123"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="avt-kod-input"
          data-notr
        />
      </label>
      {kodXato && <div className="avt-xato" role="alert">{kodXato}</div>}
      <button type="button" className="avt-tugma" disabled={band || kod.length !== 6} onClick={() => qoshil(false)}>
        {band ? 'Tekshirilmoqda…' : 'Qo‘shilish'}
      </button>
    </section>
  );

  return (
    <AvtEkran>
      <AvtTepa sarlavha="Guruhim" orqaga={orqaga} />
      {xato && <div className="avt-xato">{xato}</div>}
      {!d && !xato && <div className="avt-yuklanmoqda">Yuklanmoqda…</div>}

      {d && !g && (
        <>
          <div className="avt-bosh">
            <GraduationCap aria-hidden="true" />
            <p>Avtomaktabdagi ustozingiz guruhiga qo‘shiling — u sizning imtihonga tayyorligingizni kuzatib, qaysi mavzularga e’tibor berishni aytadi.</p>
          </div>
          {kodFormasi}
        </>
      )}

      {d && g && d.men && (
        <>
          {erp ? (
            // Avtomaktab (ERP) guruhi: bosilsa — guruhdoshlar reytingi (maket 3-rasm)
            <button type="button" className="avt-karta avt-guruhim" onClick={() => nav('/guruhim/guruh')}>
              <div>
                <b>{g.nom}</b>
                {/* ERP'da ustoz biriktirilmagan guruh bo'ladi — "Ustoz: —" chiqmasin */}
                <span className="avt-xira">{g.ustoz && g.ustoz !== '—' ? `Ustoz: ${g.ustoz} · ` : ''}{g.soni} o‘quvchi</span>
              </div>
              <ChevronRight aria-hidden="true" className="avt-strelka" />
            </button>
          ) : (
            <section className="avt-karta avt-guruhim">
              <div>
                <b>{g.nom}</b>
                <span className="avt-xira">Ustoz: {g.ustoz} · {g.soni} o‘quvchi</span>
              </div>
              {qoldi >= 0 && (
                <div className="avt-kun">
                  <b>{qoldi}</b><span>{qoldi === 0 ? 'imtihon bugun' : 'kun qoldi'}</span>
                </div>
              )}
            </section>
          )}
          <OquvchiTana
            o={d.men}
            chiplar={
              <>
                {d.orin ? <span className="avt-chip kok">Guruhda {d.orin}-o‘rin</span> : null}
                <span className="avt-chip">{qachondanBeri(d.qoshilgan)}</span>
              </>
            }
          />
          {erp ? (
            // ERP guruhidan ilovada chiqib bo'lmaydi — ro'yxatni avtomaktab yuritadi
            <p className="avt-kod-izoh markaz">Guruhingiz Autostart avtomaktabi tizimidan olinadi.</p>
          ) : (
            <>
              <p className="avt-kod-izoh markaz">Boshqa o‘quvchilarning natijasini faqat ustoz ko‘radi.</p>
              <button type="button" className="avt-tugma ikkinchi" onClick={() => setChiq(true)}>Guruhdan chiqish</button>
            </>
          )}
        </>
      )}

      {almashtir && (
        <TasdiqOyna
          title="Guruhni almashtirish"
          tugma="Yangi guruhga o‘tish"
          matn={<>{almashtir}. Yangi guruhga o‘tsangiz, eski guruhdan chiqasiz.</>}
          onClose={() => setAlmashtir(null)}
          onHa={() => qoshil(true)}
        />
      )}
      {chiq && g && (
        <TasdiqOyna
          title="Guruhdan chiqish"
          tugma="Chiqish"
          matn={<>«{g.nom}» guruhidan chiqasiz — ustoz natijalaringizni ko‘rmaydi. Natijalaringiz o‘zingizda saqlanadi.</>}
          onClose={() => setChiq(false)}
          onHa={async () => { await api.guruhdanChiq(); setD({ guruh: null }); }}
        />
      )}
    </AvtEkran>
  );
}
