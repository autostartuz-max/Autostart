import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check, ChevronRight, GraduationCap, Search } from 'lucide-react';
import { useOrqaga } from '../../orqaga';
import { api, type Guruhim as GuruhimJavob, type UstozTopilgan } from '../../api';
import { useTarif } from '../../tarif/holat';
import { qolganKun, sanaKaliti } from '../../components/ImtihonSanasi';
import { Avatar } from '../../ilova/avatarlar';
import { AvtEkran, AvtTepa, GuruhNomi, OquvchiTana, qachondanBeri } from '../../ilova/avtomaktab/yordam';
import { PremiumOyna, TasdiqOyna, UstozTanlashOyna } from '../../ilova/avtomaktab/oynalar';

/** Qidiruvga yetarli: raqamning oxirgi 4 tasi yoki to'liq raqam (9 ta), yoxud harfdan 3 ta (server bilan bir xil —
 *  /ustozlar/qidir; 2026-12-10 dan 5–8 raqamli bo'lak bo'yicha qidirilmaydi — raqamni terib topib bo'lmasin) */
const raqamSoni = (q: string) => q.replace(/\D/g, '').length;
const yetarli = (q: string) => {
  const r = raqamSoni(q);
  return r === 4 || r >= 9 || (r < 4 && q.replace(/[^\p{L}]/gu, '').length >= 3);
};

/** Premium tarifi darajasi — ustoz guruhiga qo'shilish sharti (server: PREMIUM_DARAJA) */
const PREMIUM = 3;

/**
 * Ilova: "Guruhim" (/guruhim, 2026-12-04) — o'quvchi ustozining guruhiga qo'shiladi va o'z natijasini, guruhdagi
 * o'rnini ko'radi (egasining qarori: boshqalarning foizi faqat ustozga). ?kod=ABC123 — kod oldindan yoziladi.
 * Autostart o'quvchisi (telefoni ERP'da) — guruhi ERP'dan, kod kerak emas; guruh kartasi guruhdoshlar reytingini ochadi.
 * 2026-12-10 (@Hisobchi): "Ustozimni guruhiga qo'shilish" — ustozni raqami yoki ismi bo'yicha topib qo'shiladi
 * (Premium tarifida; Premium bo'lmasa — avval Premium taklifi). Kod bilan qo'shilish ikkinchi yo'l bo'lib qoldi.
 */
export default function Guruhim() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const orqaga = useOrqaga('/men');
  const tarif = useTarif();
  const premium = tarif.daraja >= PREMIUM;
  const [d, setD] = useState<GuruhimJavob | null>(null);
  const [xato, setXato] = useState('');
  const [kod, setKod] = useState(() => (sp.get('kod') || '').toUpperCase().slice(0, 6));
  const [band, setBand] = useState(false);
  const [kodXato, setKodXato] = useState('');
  // 409 (boshqa guruhda): matn va "baribir o'tish" amali
  const [almashtir, setAlmashtir] = useState<{ matn: string; ha: () => Promise<unknown> } | null>(null);
  const [chiq, setChiq] = useState(false);
  const [premiumOyna, setPremiumOyna] = useState(false);
  // Ustozni qidirish
  const [q, setQ] = useState('');
  const [natija, setNatija] = useState<UstozTopilgan[] | null>(null);
  const [izlash, setIzlash] = useState(false);
  const [qXato, setQXato] = useState('');
  const [tanlangan, setTanlangan] = useState<UstozTopilgan | null>(null);

  const yukla = useCallback(() => {
    api.guruhim().then(setD).catch((e: any) => setXato(e?.message || 'Yuklab bo‘lmadi'));
  }, []);
  useEffect(() => {
    yukla();
    api.me().catch(() => {}); // tarif holati yangilansin (Premium taklifi kerakmi)
  }, [yukla]);

  // Yozib bo'lgach (0.4 s) qidiradi; eski so'rov javobi yangisini bosib ketmaydi
  useEffect(() => {
    const s = q.trim();
    setQXato('');
    if (!yetarli(s)) { setNatija(null); setIzlash(false); return; }
    setIzlash(true);
    let bekor = false;
    const t = setTimeout(() => {
      api.ustozQidir(s)
        .then((r) => { if (!bekor) setNatija(r.list); })
        .catch((e: any) => { if (!bekor) { setNatija(null); setQXato(e?.message || 'Qidirib bo‘lmadi. Internetni tekshiring'); } })
        .finally(() => { if (!bekor) setIzlash(false); });
    }, 400);
    return () => { bekor = true; clearTimeout(t); };
  }, [q]);

  const qoshildi = () => {
    setTanlangan(null);
    setAlmashtir(null);
    setKod('');
    setQ('');
    yukla();
  };

  /** Topilgan ustoz guruhiga: 409 — almashtirishni so'raydi; 400 + guruhlar — ustoz yangi guruh ochgan, tanlatadi */
  const ustozgaQoshil = async (u: UstozTopilgan, guruhId?: number, majbur = false): Promise<void> => {
    try {
      await api.ustozgaQoshil(u.id, guruhId, majbur);
      qoshildi();
    } catch (e: any) {
      if (e?.status === 409) {
        setTanlangan(null);
        setAlmashtir({ matn: e.message, ha: () => ustozgaQoshil(u, guruhId, true) });
        return;
      }
      if (e?.status === 400 && Array.isArray(e.body?.guruhlar)) {
        setTanlangan({ ...u, guruhlar: e.body.guruhlar });
        throw new Error('Ustozning guruhlari yangilandi — guruhingizni tanlang');
      }
      throw e;
    }
  };

  const kodBilan = async (majbur = false) => {
    if (!premium) { setPremiumOyna(true); return; }
    setBand(true);
    setKodXato('');
    try {
      await api.guruhgaQoshil(kod, majbur);
      qoshildi();
    } catch (e: any) {
      if (e?.status === 409) setAlmashtir({ matn: e.message, ha: () => kodBilan(true) });
      else if (e?.status === 402) setPremiumOyna(true);
      else setKodXato(e?.message || 'Xatolik. Qayta urinib ko‘ring');
    } finally {
      setBand(false);
    }
  };

  const g = d?.guruh;
  const erp = d?.manba === 'erp';
  const k = sanaKaliti(g?.imtihon);
  const qoldi = k ? qolganKun(k) : -1;
  const s = q.trim();

  return (
    <AvtEkran>
      <AvtTepa sarlavha="Guruhim" orqaga={orqaga} />
      {xato && <div className="avt-xato">{xato}</div>}
      {!d && !xato && <div className="avt-yuklanmoqda">Yuklanmoqda…</div>}

      {d && !g && (
        <>
          <div className="avt-bosh">
            <GraduationCap aria-hidden="true" />
            <p>Avtomaktabdagi ustozingiz guruhiga qo‘shiling — u sizning imtihonga tayyorligingizni, qaysi mavzularda qiynalayotganingizni ko‘rib, nimaga e’tibor berishni aytadi.</p>
          </div>

          {/* Ustozni topish (2026-12-10): raqamidan kamida 4 ta raqam yoki ismidan 3 ta harf */}
          <section className="avt-karta avt-qoshil">
            <label className="avt-maydon">
              <span>Ustozingiz raqami yoki ismi</span>
              <div className="avt-qidiruv-joy">
                <Search aria-hidden="true" />
                <input
                  type="search"
                  inputMode="search"
                  enterKeyHint="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value.slice(0, 60))}
                  placeholder="Masalan: 90 123 45 67 yoki Alisher"
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
            </label>
            <div className="avt-qidiruv-holat" role="status">
              {!s ? 'Ustozingiz raqamining oxirgi 4 ta raqami ham yetadi'
                : !yetarli(s) ? (raqamSoni(s) > 4 && raqamSoni(s) < 9 ? 'Raqamni to‘liq yozing yoki faqat oxirgi 4 ta raqamini' : 'Kamida 4 ta raqam yoki 3 ta harf yozing')
                : izlash ? 'Qidirilmoqda…'
                : qXato ? '' : natija && natija.length === 0 ? 'Ustoz topilmadi. Raqamni tekshiring yoki ustozingizdan guruh kodini so‘rang' : ''}
            </div>
            {qXato && <div className="avt-xato" role="alert">{qXato}</div>}
          </section>

          {natija && natija.length > 0 && (
            <div className="avt-royxat avt-qidiruv-natija">
              {natija.map((u) => (
                <button key={u.id} type="button" className="avt-karta avt-guruh-qator" onClick={() => setTanlangan(u)}>
                  <Avatar url={u.av} ism={u.ism} className="avt-qator-av" />
                  <span className="avt-guruh-t">
                    <b>{u.ism}</b>
                    <small>{u.maktab}</small>
                    {u.tel && <small data-notr>{u.tel}</small>}
                  </span>
                  <ChevronRight aria-hidden="true" className="avt-strelka" />
                </button>
              ))}
            </div>
          )}

          <div className="avt-yoki">yoki guruh kodi bilan</div>
          <section className="avt-karta avt-qoshil">
            <label className="avt-maydon">
              <span>Ustozingiz bergan guruh kodi</span>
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
            <button type="button" className="avt-tugma" disabled={band || kod.length !== 6} onClick={() => kodBilan(false)}>
              {band ? 'Tekshirilmoqda…' : 'Qo‘shilish'}
            </button>
          </section>
        </>
      )}

      {d && g && d.men && (
        <>
          {erp ? (
            // Avtomaktab (ERP) guruhi: bosilsa — guruhdoshlar reytingi (maket 3-rasm)
            <button type="button" className="avt-karta avt-guruhim" onClick={() => nav('/guruhim/guruh')}>
              <div>
                {/* "Autostart o'quvchisi" va ERP'dagi ism-sharifi (2026-12-10, @Hisobchi) */}
                <span className="avt-belgi"><Check aria-hidden="true" /> Autostart o‘quvchisi</span>
                {d.autostart?.ism && <span className="avt-xira">{d.autostart.ism}</span>}
                <b><GuruhNomi nom={g.nom} /></b>
                {/* ERP'da ustoz biriktirilmagan guruh bo'ladi — "Ustoz: —" chiqmasin */}
                <span className="avt-xira">{g.ustoz && g.ustoz !== '—' ? `Ustoz: ${g.ustoz} · ` : ''}{g.soni} o‘quvchi</span>
              </div>
              <ChevronRight aria-hidden="true" className="avt-strelka" />
            </button>
          ) : (
            <section className="avt-karta avt-guruhim">
              <div>
                <b><GuruhNomi nom={g.nom} /></b>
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

      {tanlangan && (
        <UstozTanlashOyna
          ustoz={tanlangan}
          premium={premium}
          onClose={() => setTanlangan(null)}
          onQoshil={(guruhId) => ustozgaQoshil(tanlangan, guruhId)}
          onPremium={() => nav('/tariflar')}
        />
      )}
      {premiumOyna && <PremiumOyna onClose={() => setPremiumOyna(false)} onPremium={() => nav('/tariflar')} />}
      {almashtir && (
        <TasdiqOyna
          title="Guruhni almashtirish"
          tugma="Yangi guruhga o‘tish"
          matn={<>{almashtir.matn}. Yangi guruhga o‘tsangiz, eski guruhdan chiqasiz.</>}
          onClose={() => setAlmashtir(null)}
          onHa={almashtir.ha}
        />
      )}
      {chiq && g && (
        <TasdiqOyna
          title="Guruhdan chiqish"
          tugma="Chiqish"
          matn={<>«<GuruhNomi nom={g.nom} />» guruhidan chiqasiz — ustoz natijalaringizni ko‘rmaydi. Natijalaringiz o‘zingizda saqlanadi.</>}
          onClose={() => setChiq(false)}
          onHa={async () => { await api.guruhdanChiq(); setD((x) => ({ guruh: null, men: x?.men })); }}
        />
      )}
    </AvtEkran>
  );
}
