import { useEffect, useState } from 'react';
import { CalendarClock, Plus, Trash2 } from 'lucide-react';
import PastkiOyna from '../components/PastkiOyna';
import { api, type DarsJadvali } from '../api';
import { getLang } from '../i18n';
import './dars-jadvali.css';

/**
 * Dars jadvalim (2026-12-03, @Hisobchi: "Nazariy darslar kuni, amaliy darslar kuni — keyin dastur eslatma berib
 * turadi: avtomaktabga boring, bugun amaliy mashg'ulot 9:00 da"). O'quvchi o'zi kiritadi: dars turi, hafta kunlari va
 * soati; eslatma darsdan oldin push-xabar bo'lib keladi (server: darsEslatma.ts).
 */
type Dars = DarsJadvali['darslar'][number];
const KUNLAR = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];
// Kirillda alohida: avtomatik o'girishda "Ch/Sh/Ya" bitta harf (Ч, Ш, Я) bo'lib qolardi
const KUNLAR_K = ['Ду', 'Се', 'Чо', 'Па', 'Жу', 'Ша', 'Як'];
/**
 * Soat — ro'yxatdan, 1 dan 24 gacha, daqiqasiz (2026-12-10, @Hisobchi #44: "soat tanlovi noqulay — 1...24 gacha tursa,
 * osonroq tanlanadi; minutlari kerakmas"). Server "HH:MM" (00–23) saqlaydi: 24 → "00:00".
 */
const SOATLAR = Array.from({ length: 24 }, (_, i) => i + 1);
const soatQiymat = (h: number) => (h === 24 ? '00' : String(h).padStart(2, '0')) + ':00';
/** "09:30" → "9:30", "00:00" → "24:00" (avval daqiqa bilan saqlangan jadval ham to'g'ri ko'rinsin) */
const soatYozuv = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return `${h === 0 ? 24 : h}:${String(m || 0).padStart(2, '0')}`;
};
const OLDIN: [number, string][] = [[30, '30 daqiqa'], [60, '1 soat'], [120, '2 soat']];
const YANGI = (): Dars => ({ tur: 'amaliy', kunlar: [], soat: '09:00' });

export default function DarsJadvaliOyna({ onClose }: { onClose: () => void }) {
  const [darslar, setDarslar] = useState<Dars[] | null>(null);
  const [oldin, setOldin] = useState(60);
  const [xabar, setXabar] = useState<{ m: string; xato?: boolean } | null>(null);
  const [band, setBand] = useState(false);
  const kirill = getLang() === 'cyr';

  useEffect(() => {
    api.darsJadvali()
      .then((r) => { setDarslar(r.jadval?.darslar?.length ? r.jadval.darslar : [YANGI()]); if (r.jadval?.oldin) setOldin(r.jadval.oldin); })
      .catch(() => { setDarslar([YANGI()]); setXabar({ m: 'Jadvalni yuklab bo‘lmadi — internetni tekshiring', xato: true }); });
  }, []);

  const ozgar = (i: number, d: Partial<Dars>) => setDarslar((l) => (l || []).map((x, k) => (k === i ? { ...x, ...d } : x)));
  const saqla = async () => {
    if (!darslar) return;
    const toliq = darslar.filter((d) => d.kunlar.length && d.soat);
    if (darslar.some((d) => !d.kunlar.length)) return setXabar({ m: 'Har bir dars uchun kamida bitta kunni tanlang', xato: true });
    setBand(true);
    setXabar(null);
    try {
      await api.darsJadvaliSaqla(toliq.length ? { darslar: toliq, oldin } : null);
      setXabar({ m: toliq.length ? 'Saqlandi. Darsdan oldin eslatma keladi.' : 'Jadval o‘chirildi — eslatma kelmaydi.' });
      setTimeout(onClose, 900);
    } catch (e: any) {
      setXabar({ m: e?.message || 'Saqlab bo‘lmadi', xato: true });
    } finally {
      setBand(false);
    }
  };

  return (
    <PastkiOyna title="Dars jadvalim" subtitle="Avtomaktabdagi darslaringiz — darsdan oldin eslatamiz" ikonka={<CalendarClock />}
      onClose={onClose} className="keng-markaz dj-oyna">
      {darslar === null ? <div className="dj-bosh">Yuklanmoqda…</div> : (
        <>
          {darslar.map((d, i) => (
            <div key={i} className="dj-dars">
              <div className="dj-qator">
                <div className="dj-tur" role="radiogroup" aria-label="Dars turi">
                  {(['nazariy', 'amaliy'] as const).map((t) => (
                    <button key={t} type="button" role="radio" aria-checked={d.tur === t} className={d.tur === t ? 'on' : undefined} onClick={() => ozgar(i, { tur: t })}>
                      {t === 'nazariy' ? 'Nazariy' : 'Amaliy'}
                    </button>
                  ))}
                </div>
                <select className="dj-soat" value={d.soat} onChange={(e) => ozgar(i, { soat: e.target.value })} aria-label="Dars soati" data-notr>
                  {/* Avval daqiqa bilan saqlangan bo'lsa (masalan 9:30) — o'zi ko'rinib tursin, jimgina o'zgarmasin */}
                  {d.soat && !SOATLAR.some((h) => soatQiymat(h) === d.soat) && <option value={d.soat}>{soatYozuv(d.soat)}</option>}
                  {SOATLAR.map((h) => <option key={h} value={soatQiymat(h)}>{h}:00</option>)}
                </select>
                {darslar.length > 1 && (
                  <button type="button" className="dj-ochir" onClick={() => setDarslar((l) => (l || []).filter((_, k) => k !== i))} aria-label="Darsni o‘chirish">
                    <Trash2 aria-hidden="true" />
                  </button>
                )}
              </div>
              <div className="dj-kunlar" role="group" aria-label="Hafta kunlari">
                {KUNLAR.map((k, j) => {
                  const kun = j + 1;
                  const on = d.kunlar.includes(kun);
                  return (
                    <button key={k} type="button" aria-pressed={on} className={on ? 'on' : undefined} data-notr
                      onClick={() => ozgar(i, { kunlar: on ? d.kunlar.filter((x) => x !== kun) : [...d.kunlar, kun].sort() })}>
                      {kirill ? KUNLAR_K[j] : k}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {darslar.length < 10 && (
            <button type="button" className="dj-qosh" onClick={() => setDarslar((l) => [...(l || []), YANGI()])}>
              <Plus aria-hidden="true" /> Yana dars qo‘shish
            </button>
          )}
          <div className="dj-sarlavha">Qachon eslatilsin</div>
          <div className="dj-oldin" role="radiogroup">
            {OLDIN.map(([v, nom]) => (
              <button key={v} type="button" role="radio" aria-checked={oldin === v} className={oldin === v ? 'on' : undefined} onClick={() => setOldin(v)}>
                {nom} oldin
              </button>
            ))}
          </div>
          <p className="dj-izoh">Eslatma telefoningizga bildirishnoma bo‘lib keladi: «Bugun soat 9:00 da amaliy mashg‘ulot».</p>
          {xabar && <div className={'dj-xabar' + (xabar.xato ? ' xato' : '')} role="status">{xabar.m}</div>}
          <button type="button" className="dj-saqla" disabled={band} onClick={saqla}>{band ? 'Saqlanmoqda…' : 'Saqlash'}</button>
          <button type="button" className="dj-tozala" disabled={band}
            onClick={() => { setDarslar([YANGI()]); setXabar(null); api.darsJadvaliSaqla(null).then(() => setXabar({ m: 'Jadval o‘chirildi — eslatma kelmaydi.' })).catch(() => {}); }}>
            Jadvalni o‘chirish
          </button>
        </>
      )}
    </PastkiOyna>
  );
}
