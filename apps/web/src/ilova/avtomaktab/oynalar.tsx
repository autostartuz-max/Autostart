import { useState, type ReactNode } from 'react';
import { CalendarDays, Crown, KeyRound, Pencil, Trash2 } from 'lucide-react';
import PastkiOyna from '../../components/PastkiOyna';
import { api, type AvtomaktabHolat, type UstozTopilgan } from '../../api';
import { Avatar } from '../avatarlar';
import { GuruhNomi, telKorinish } from './yordam';
import './avtomaktab.css';

/** Avtomaktab pastki oynalari (2026-12-04): ustoz arizasi, guruh ochish/nomi, tasdiq, guruh menyusi */

/** Bosilganda kutish va xato matni bilan */
function useBajar() {
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  const bajar = async (fn: () => Promise<unknown>) => {
    setBand(true);
    setXato('');
    try {
      await fn();
      return true;
    } catch (e: any) {
      setXato(e?.message || 'Xatolik. Internetni tekshirib, qayta urinib ko‘ring');
      return false;
    } finally {
      setBand(false);
    }
  };
  return { band, xato, bajar };
}

/** Raqam maydonida 9 ta raqam (operator kodi bilan) yoki +998 bilan 12 ta bo'lsa — to'liq */
const raqamToliq = (t: string) => {
  const d = t.replace(/\D/g, '');
  return d.length === 9 || (d.length === 12 && d.startsWith('998'));
};

/**
 * "Ustozlar sahifasi" (2026-12-04 — "Ustoz bo'lish"; 2026-12-10, @Hisobchi: "«Ustozlar sahifasi» deylik, «Ustoz
 * bo'lish» o'xshamayapti" va "ustoz o'zining tel raqamini qo'shsin"): ism, avtomaktab va o'quvchilar ustozni
 * topadigan raqam. Ustoz bo'lmasa — ariza (admin tasdiqlaydi); ustoz bo'lsa (profil: true) — ma'lumotini yangilaydi.
 */
export function UstozArizaOyna({ holat, ism: boshIsm, profil, onClose, onYuborildi }: {
  holat: Pick<AvtomaktabHolat, 'ariza' | 'telefon' | 'hisobTelefon'>;
  ism: string;
  /** Ustozning o'z profili (raqam, ism, avtomaktab) — ariza emas */
  profil?: boolean;
  onClose: () => void;
  onYuborildi: (a: AvtomaktabHolat['ariza']) => void;
}) {
  const [ism, setIsm] = useState(holat.ariza?.ism || boshIsm);
  const [maktab, setMaktab] = useState(holat.ariza?.maktab || '');
  const [telefon, setTelefon] = useState(() => telKorinish(holat.ariza?.telefon || holat.hisobTelefon || ''));
  const { band, xato, bajar } = useBajar();
  const kutilmoqda = !profil && holat.ariza?.holat === 'kutilmoqda';

  return (
    <PastkiOyna
      title={profil ? 'Ustoz profili' : 'Ustozlar sahifasi'}
      subtitle={profil ? 'O‘quvchilaringiz sizni shu ma’lumot bo‘yicha topadi' : 'Avtomaktabda dars beruvchi ustozlar uchun'}
      onClose={onClose}
      className="avt-oyna"
    >
      {!profil && (
        <ul className="avt-afzal">
          <li>O‘quvchilaringiz sizni telefon raqamingiz yoki ismingiz bo‘yicha topib, guruhingizga qo‘shiladi</li>
          <li>Har birining imtihonga tayyorligi, qaysi mavzu va testlarda qiynalayotgani, nechta test yechgani ko‘rinadi</li>
          <li>Barcha imkoniyatlar ustozlar uchun bepul ochiladi</li>
        </ul>
      )}
      {kutilmoqda && <div className="avt-ogoh">Arizangiz yuborilgan — admin ko‘rib chiqmoqda. Ma’lumotni o‘zgartirib, qayta yuborishingiz mumkin.</div>}
      {!profil && holat.ariza?.holat === 'rad' && <div className="avt-ogoh qizil">Oldingi arizangiz tasdiqlanmagan. Ma’lumotni aniqlashtirib, qayta yuboring.</div>}
      {!holat.telefon && <div className="avt-ogoh qizil">Ariza uchun hisobingizda telefon raqami bo‘lishi kerak (telefon bilan ro‘yxatdan o‘ting).</div>}
      <label className="avt-maydon">
        <span>Ism-familiyangiz</span>
        <input value={ism} onChange={(e) => setIsm(e.target.value)} maxLength={80} autoComplete="name" />
      </label>
      <label className="avt-maydon">
        <span>Qaysi avtomaktabda dars berasiz</span>
        <input value={maktab} onChange={(e) => setMaktab(e.target.value)} maxLength={120} placeholder="Masalan: Autostart, Chilonzor filiali" />
      </label>
      <label className="avt-maydon">
        <span>Telefon raqamingiz</span>
        <input
          type="tel"
          inputMode="tel"
          value={telefon}
          onChange={(e) => setTelefon(e.target.value.replace(/[^\d+ ()-]/g, '').slice(0, 20))}
          placeholder="+998 90 123 45 67"
          autoComplete="tel"
          data-notr
        />
        <small className="avt-maydon-izoh">O‘quvchilar sizni shu raqam (yoki uning oxirgi raqamlari) bo‘yicha topib, guruhingizga qo‘shiladi</small>
      </label>
      {xato && <div className="avt-xato" role="alert">{xato}</div>}
      <button
        type="button"
        className="avt-tugma"
        disabled={band || !holat.telefon || ism.trim().length < 2 || maktab.trim().length < 2 || !raqamToliq(telefon)}
        onClick={async () => {
          let a: AvtomaktabHolat['ariza'] = null;
          if (await bajar(async () => { a = (await api.ustozAriza(ism.trim(), maktab.trim(), telefon)).ariza; })) onYuborildi(a);
        }}
      >
        {band ? (profil ? 'Saqlanmoqda…' : 'Yuborilmoqda…') : profil ? 'Saqlash' : kutilmoqda ? 'Qayta yuborish' : 'Ariza yuborish'}
      </button>
    </PastkiOyna>
  );
}

/** Premium taklifi: ustoz guruhiga qo'shilish Premium tarifida (qidirib topish ham, kod ham) */
function PremiumBlok({ onPremium, onClose }: { onPremium: () => void; onClose: () => void }) {
  return (
    <div className="avt-premium">
      <Crown aria-hidden="true" />
      <b>Ustoz guruhiga qo‘shilish — Premium tarifida</b>
      <p>Ustozingiz imtihonga tayyorligingizni, qaysi mavzu va testlarda qiynalayotganingizni ko‘rib, sizga yo‘l-yo‘riq beradi. Premiumda barcha video darslar, avtodrom mashg‘ulotlari va audio sharhlar ham ochiladi.</p>
      <button type="button" className="avt-tugma" onClick={onPremium}>Premium tarifini olish</button>
      <button type="button" className="avt-tugma ikkinchi" onClick={onClose}>Keyinroq</button>
    </div>
  );
}

/** Guruh kodi bilan qo'shilmoqchi bo'lgan, lekin Premium'da bo'lmagan o'quvchiga */
export function PremiumOyna({ onClose, onPremium }: { onClose: () => void; onPremium: () => void }) {
  return (
    <PastkiOyna title="Ustoz guruhiga qo‘shilish" onClose={onClose} className="avt-oyna">
      <PremiumBlok onPremium={onPremium} onClose={onClose} />
    </PastkiOyna>
  );
}

/**
 * Topilgan ustoz (2026-12-10, @Hisobchi): o'quvchi tanlaydi va "Ustoz guruhiga qo'shilish"ni bosadi. Premium bo'lmasa
 * qo'shilish o'rniga Premium taklifi ("bosishdan avval Premiumni sotib olishni tavsiya qiladi; oldin Premiumda turgan
 * o'quvchi bemalol qo'shiladi"). Ustozning bir nechta guruhi bo'lsa — o'quvchi guruhini tanlaydi.
 */
export function UstozTanlashOyna({ ustoz, premium, onClose, onQoshil, onPremium }: {
  ustoz: UstozTopilgan;
  premium: boolean;
  onClose: () => void;
  /** Qo'shilish (guruhId — bir nechta guruh bo'lsa tanlangani). Xato bo'lsa — matni bilan otiladi */
  onQoshil: (guruhId?: number) => Promise<unknown>;
  onPremium: () => void;
}) {
  const [guruhId, setGuruhId] = useState<number | undefined>(ustoz.guruhlar.length > 1 ? undefined : ustoz.guruhlar[0]?.id);
  const [premiumKerak, setPremiumKerak] = useState(!premium);
  const { band, xato, bajar } = useBajar();
  const tanlash = ustoz.guruhlar.length > 1;
  return (
    <PastkiOyna title="Ustoz guruhiga qo‘shilish" onClose={onClose} className="avt-oyna">
      <div className="avt-ustoz-karta">
        <Avatar url={ustoz.av} ism={ustoz.ism} className="avt-qator-av" />
        <span className="avt-guruh-t">
          <b>{ustoz.ism}</b>
          <small>{ustoz.maktab}</small>
          {ustoz.tel && <small data-notr>{ustoz.tel}</small>}
        </span>
      </div>
      {premiumKerak ? (
        <PremiumBlok onPremium={onPremium} onClose={onClose} />
      ) : (
        <>
          {tanlash && (
            <div className="avt-tanlov" role="radiogroup" aria-label="Guruhni tanlang">
              <span className="avt-xira">Qaysi guruhda o‘qiysiz?</span>
              {ustoz.guruhlar.map((g) => (
                <button key={g.id} type="button" role="radio" aria-checked={guruhId === g.id}
                  className={'avt-menyu-band' + (guruhId === g.id ? ' tanlangan' : '')} onClick={() => setGuruhId(g.id)}>
                  <span><b><GuruhNomi nom={g.nom} /></b><small>{g.soni} o‘quvchi</small></span>
                </button>
              ))}
            </div>
          )}
          {xato && <div className="avt-xato" role="alert">{xato}</div>}
          <button
            type="button"
            className="avt-tugma"
            disabled={band || (tanlash && !guruhId)}
            onClick={() => bajar(async () => {
              try {
                await onQoshil(guruhId);
              } catch (e: any) {
                // Tarif tugagan bo'lishi mumkin — server Premium so'radi
                if (e?.status === 402) { setPremiumKerak(true); return; }
                throw e;
              }
            })}
          >
            {band ? 'Qo‘shilmoqda…' : 'Ustoz guruhiga qo‘shilish'}
          </button>
        </>
      )}
    </PastkiOyna>
  );
}

/** Yangi guruh: nomi va (ixtiyoriy) imtihon sanasi */
export function GuruhOchishOyna({ onClose, onOchildi }: { onClose: () => void; onOchildi: (id: number) => void }) {
  const [nom, setNom] = useState('');
  const [sana, setSana] = useState('');
  const { band, xato, bajar } = useBajar();
  const bugun = new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
  return (
    <PastkiOyna title="Yangi guruh" subtitle="O‘quvchilar guruh kodi bilan qo‘shiladi" onClose={onClose} className="avt-oyna">
      <label className="avt-maydon">
        <span>Guruh nomi</span>
        <input value={nom} onChange={(e) => setNom(e.target.value)} maxLength={60} placeholder="Masalan: 15-guruh (kechki)" />
      </label>
      <label className="avt-maydon">
        <span>Imtihon sanasi (ixtiyoriy)</span>
        <input type="date" value={sana} min={bugun} onChange={(e) => setSana(e.target.value)} />
      </label>
      {xato && <div className="avt-xato" role="alert">{xato}</div>}
      <button
        type="button"
        className="avt-tugma"
        disabled={band || !nom.trim()}
        onClick={async () => {
          let id = 0;
          if (await bajar(async () => { id = (await api.guruhOch(nom.trim(), sana || null)).id; })) onOchildi(id);
        }}
      >
        {band ? 'Ochilmoqda…' : 'Guruh ochish'}
      </button>
    </PastkiOyna>
  );
}

/** Bitta maydonli tahrir (guruh nomi) yoki sana */
export function MaydonOyna({ title, yozuv, boshQiymat, turi = 'text', bosh, onClose, onSaqla }: {
  title: string;
  yozuv: string;
  boshQiymat: string;
  turi?: 'text' | 'date';
  /** Sanani o'chirish tugmasi yozuvi (faqat sana uchun) */
  bosh?: string;
  onClose: () => void;
  onSaqla: (q: string) => Promise<unknown>;
}) {
  const [q, setQ] = useState(boshQiymat);
  const { band, xato, bajar } = useBajar();
  return (
    <PastkiOyna title={title} onClose={onClose} className="avt-oyna">
      <label className="avt-maydon">
        <span>{yozuv}</span>
        <input type={turi} value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} />
      </label>
      {xato && <div className="avt-xato" role="alert">{xato}</div>}
      <button type="button" className="avt-tugma" disabled={band || (turi === 'text' && !q.trim())}
        onClick={async () => { if (await bajar(() => onSaqla(q.trim()))) onClose(); }}>
        {band ? 'Saqlanmoqda…' : 'Saqlash'}
      </button>
      {bosh && boshQiymat && (
        <button type="button" className="avt-tugma ikkinchi" disabled={band}
          onClick={async () => { if (await bajar(() => onSaqla(''))) onClose(); }}>
          {bosh}
        </button>
      )}
    </PastkiOyna>
  );
}

/** Tasdiqlash (o'chirish, guruhdan chiqish) */
export function TasdiqOyna({ title, matn, tugma, onClose, onHa }: {
  title: string;
  matn: ReactNode;
  tugma: string;
  onClose: () => void;
  onHa: () => Promise<unknown>;
}) {
  const { band, xato, bajar } = useBajar();
  return (
    <PastkiOyna title={title} onClose={onClose} className="avt-oyna">
      <p className="avt-oyna-matn">{matn}</p>
      {xato && <div className="avt-xato" role="alert">{xato}</div>}
      <button type="button" className="avt-tugma xavfli" disabled={band} onClick={async () => { if (await bajar(onHa)) onClose(); }}>
        {band ? 'Bajarilmoqda…' : tugma}
      </button>
      <button type="button" className="avt-tugma ikkinchi" disabled={band} onClick={onClose}>Bekor qilish</button>
    </PastkiOyna>
  );
}

/** Guruh sahifasidagi ⋮ menyu */
export function GuruhMenyu({ onClose, onTanla }: { onClose: () => void; onTanla: (b: 'nom' | 'sana' | 'kod' | 'ochir') => void }) {
  const band = (k: 'nom' | 'sana' | 'kod' | 'ochir', ik: ReactNode, yozuv: string, izoh?: string) => (
    <button type="button" className={'avt-menyu-band' + (k === 'ochir' ? ' xavfli' : '')} onClick={() => onTanla(k)}>
      {ik}
      <span><b>{yozuv}</b>{izoh && <small>{izoh}</small>}</span>
    </button>
  );
  return (
    <PastkiOyna title="Guruh" onClose={onClose} className="avt-oyna">
      <div className="avt-menyu">
        {band('nom', <Pencil aria-hidden="true" />, 'Nomini o‘zgartirish')}
        {band('sana', <CalendarDays aria-hidden="true" />, 'Imtihon sanasi')}
        {band('kod', <KeyRound aria-hidden="true" />, 'Yangi taklif kodi', 'Eski kod bilan endi qo‘shilib bo‘lmaydi')}
        {band('ochir', <Trash2 aria-hidden="true" />, 'Guruhni o‘chirish')}
      </div>
    </PastkiOyna>
  );
}
