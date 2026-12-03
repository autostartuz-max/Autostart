import { useState, type ReactNode } from 'react';
import { CalendarDays, KeyRound, Pencil, Trash2 } from 'lucide-react';
import PastkiOyna from '../../components/PastkiOyna';
import { api, type AvtomaktabHolat } from '../../api';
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

/** "Ustoz bo'lish" — ism va avtomaktab nomi bilan ariza; admin tasdiqlaydi */
export function UstozArizaOyna({ holat, ism: boshIsm, onClose, onYuborildi }: {
  holat: AvtomaktabHolat;
  ism: string;
  onClose: () => void;
  onYuborildi: (a: AvtomaktabHolat['ariza']) => void;
}) {
  const [ism, setIsm] = useState(holat.ariza?.ism || boshIsm);
  const [maktab, setMaktab] = useState(holat.ariza?.maktab || '');
  const { band, xato, bajar } = useBajar();
  const kutilmoqda = holat.ariza?.holat === 'kutilmoqda';

  return (
    <PastkiOyna title="Ustoz bo‘lish" subtitle="Avtomaktabda dars beruvchi ustozlar uchun" onClose={onClose} className="avt-oyna">
      <ul className="avt-afzal">
        <li>O‘quvchilaringizni guruhga yig‘asiz — har birining imtihonga tayyorligini foizda ko‘rasiz</li>
        <li>Kim qaysi savollarda xato qilayotgani, nechta bilet yechgani va imtihondan o‘tgani</li>
        <li>Barcha imkoniyatlar ustozlar uchun bepul ochiladi</li>
      </ul>
      {kutilmoqda && <div className="avt-ogoh">Arizangiz yuborilgan — admin ko‘rib chiqmoqda. Ma’lumotni o‘zgartirib, qayta yuborishingiz mumkin.</div>}
      {holat.ariza?.holat === 'rad' && <div className="avt-ogoh qizil">Oldingi arizangiz tasdiqlanmagan. Ma’lumotni aniqlashtirib, qayta yuboring.</div>}
      {!holat.telefon && <div className="avt-ogoh qizil">Ariza uchun hisobingizda telefon raqami bo‘lishi kerak (telefon bilan ro‘yxatdan o‘ting).</div>}
      <label className="avt-maydon">
        <span>Ism-familiyangiz</span>
        <input value={ism} onChange={(e) => setIsm(e.target.value)} maxLength={80} autoComplete="name" />
      </label>
      <label className="avt-maydon">
        <span>Qaysi avtomaktabda dars berasiz</span>
        <input value={maktab} onChange={(e) => setMaktab(e.target.value)} maxLength={120} placeholder="Masalan: Autostart, Chilonzor filiali" />
      </label>
      {xato && <div className="avt-xato" role="alert">{xato}</div>}
      <button
        type="button"
        className="avt-tugma"
        disabled={band || !holat.telefon || ism.trim().length < 2 || maktab.trim().length < 2}
        onClick={async () => {
          let a: AvtomaktabHolat['ariza'] = null;
          if (await bajar(async () => { a = (await api.ustozAriza(ism.trim(), maktab.trim())).ariza; })) onYuborildi(a);
        }}
      >
        {band ? 'Yuborilmoqda…' : kutilmoqda ? 'Qayta yuborish' : 'Ariza yuborish'}
      </button>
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
