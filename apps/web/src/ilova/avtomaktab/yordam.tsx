import { useEffect } from 'react';
import { ChevronLeft } from 'lucide-react';
import { avtEkrani } from '../../native';
import { DARAJALAR } from '../darajalar';
import { Avatar } from '../avatarlar';
import { raqam } from '../Tanga';
import type { OquvchiBatafsil } from '../../api';
import ToifaKodlari from '../../toifa/ToifaKodlari';
import './avtomaktab.css';

/**
 * Avtomaktab ekranlarining umumiy bo'laklari (2026-12-04): o'quvchi sahifasi (ustoz ko'radi) va "Guruhim"
 * (o'quvchi o'zinikini ko'radi) bir xil ko'rinishda — maket 1-rasm.
 */

/** Tayyorlik chegaralari — server bilan bir xil (routes/avtomaktab.ts) */
export const TAYYOR_FOIZ = 95;
export const YAQIN_FOIZ = 70;
export const tayyorlikToifa = (f: number) => (f >= TAYYOR_FOIZ ? 'tayyor' : f >= YAQIN_FOIZ ? 'yaqin' : 'qolgan');
/**
 * Mavzudagi to'g'ri javoblar ulushi rangi (qiynalayotgan mavzular): imtihonda 20 savoldan 2 xato mumkin — 90%+ yashil,
 * 70%+ sariq, qolgani qizil
 */
export const foizRang = (f: number) => (f >= 90 ? 'yashil' : f >= 70 ? 'sariq' : 'qizil');

const OYLAR = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
/** Toshkent vaqti bo'yicha kun kaliti "YYYY-MM-DD" */
const tkKun = (d: Date) => new Date(d.getTime() + 5 * 3600_000).toISOString().slice(0, 10);

/** "29-oktabrdan beri" */
export function qachondanBeri(iso?: string | null) {
  if (!iso) return '';
  const [, oy, kun] = tkKun(new Date(iso)).split('-').map(Number);
  return `${kun}-${OYLAR[oy - 1]}dan beri`;
}

/** "9-dekabr, 14:05" (Toshkent vaqti) */
export function sanaVaqt(iso: string) {
  const t = new Date(new Date(iso).getTime() + 5 * 3600_000).toISOString();
  const [, oy, kun] = t.slice(0, 10).split('-').map(Number);
  return `${kun}-${OYLAR[oy - 1]}, ${t.slice(11, 16)}`;
}

/** "+998911088668" → "+998 91 108 86 68"; boshqa ko'rinish — o'zicha */
export function telKorinish(t: string | null | undefined) {
  const d = String(t || '').replace(/\D/g, '');
  const n = d.length === 9 ? '998' + d : d;
  return n.length === 12 && n.startsWith('998')
    ? `+998 ${n.slice(3, 5)} ${n.slice(5, 8)} ${n.slice(8, 10)} ${n.slice(10)}`
    : String(t || '');
}

/** Oxirgi 3 kunda faol (server bilan bir xil — FAOL_KUN) */
export const FAOL_KUN = 3;
export const faolmi = (iso?: string | null) => !!iso && Date.now() - new Date(iso).getTime() <= FAOL_KUN * 86400_000;

/** Oxirgi faollik: "bugun" / "kecha" / "3 kun oldin" / "hali yo'q" */
export function faollikMatn(iso?: string | null) {
  if (!iso) return 'hali yo‘q';
  const a = Date.parse(tkKun(new Date()));
  const b = Date.parse(tkKun(new Date(iso)));
  const kun = Math.round((a - b) / 86400_000);
  if (kun <= 0) return 'bugun';
  if (kun === 1) return 'kecha';
  return `${kun} kun oldin`;
}

/** To'q ekran (maketdagidek): o'z skrolli, tizim chiziqlari ham to'q; telefonning "orqaga" tugmasi umumiy (useOrqaga) */
export function AvtEkran({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.querySelector('.avt')?.scrollTo(0, 0);
    avtEkrani(true);
    return () => avtEkrani(false);
  }, []);
  return <div className="ilv avt">{children}</div>;
}

/** Tepa qator (maket): chapda orqaga, o'rtada sarlavha, o'ngda amal tugmasi (bo'lmasa — bo'sh joy) */
/** Guruh nomi ("8-guruh (BC toifa)") — toifa kodi kirillchada ham lotincha qoladi (ToifaKodlari). Bitta span ichida:
 *  inline-flex chipda bo'laklar alohida flex element bo'lib, bo'shliqlar yo'qolmasin ("B toifa" → "Btoifa") */
export function GuruhNomi({ nom }: { nom: string }) {
  return <span className="guruh-nomi"><ToifaKodlari matn={nom} /></span>;
}

export function AvtTepa({ sarlavha, orqaga, children }: { sarlavha: React.ReactNode; orqaga: () => void; children?: React.ReactNode }) {
  return (
    <header className="avt-tepa">
      <button type="button" className="avt-tepa-tugma" onClick={orqaga} aria-label="Orqaga">
        <ChevronLeft aria-hidden="true" />
      </button>
      <h1>{sarlavha}</h1>
      {children || <span aria-hidden="true" />}
    </header>
  );
}

/** Tayyorlik halqasi (maket: 73% sariq halqa) */
export function Halqa({ foiz, size = 132 }: { foiz: number; size?: number }) {
  const r = 52;
  const l = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(100, foiz));
  return (
    <div className={'avt-halqa ' + tayyorlikToifa(f)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r={r} className="avt-halqa-iz" />
        {f > 0 && <circle cx="60" cy="60" r={r} className="avt-halqa-yoy" strokeDasharray={`${(l * f) / 100} ${l}`} transform="rotate(-90 60 60)" />}
      </svg>
      <div className="avt-halqa-matn">
        <b>{f}%</b>
        <span>tayyorlik</span>
      </div>
    </div>
  );
}

/**
 * O'quvchi sahifasining tanasi: ism va chiplar, tayyorlik kartasi, savollar holati, to'rtta ko'rsatkich.
 * kimsiz — ism/avatar qatori chiqmaydi ("Mening sahifam"da sahifaning o'z sarlavhasi bor), chiplar alohida qatorda.
 */
/** sonlarsiz — pastdagi to'rtta ko'rsatkichsiz ("Mening sahifam": ularning o'rnida guvohnoma, 2026-12-10, @Hisobchi #50) */
export function OquvchiTana({ o, chiplar, kimsiz, sonlarsiz }: { o: OquvchiBatafsil; chiplar: React.ReactNode; kimsiz?: boolean; sonlarsiz?: boolean }) {
  const d = DARAJALAR.find((x) => x.nom === o.daraja);
  const s = o.savollar;
  const ulush = (n: number) => (s.jami ? (n / s.jami) * 100 : 0);
  return (
    <>
      {kimsiz ? (
        <div className="avt-chiplar avt-chiplar-alohida">{chiplar}</div>
      ) : (
        <div className="avt-kim">
          <Avatar url={o.av} ism={o.ism} className="avt-kim-av" />
          <div className="avt-kim-t">
            <b className="avt-kim-ism">{o.ism}</b>
            <div className="avt-chiplar">{chiplar}</div>
          </div>
        </div>
      )}

      <section className="avt-karta avt-tayyor">
        <Halqa foiz={o.tayyorlik} />
        <div className="avt-tayyor-t">
          <b className="avt-daraja">
            <i style={{ background: d?.rang[1] || '#7c8a99' }} aria-hidden="true" />
            {o.daraja}
          </b>
          <span>{o.tarif === 'Xodim' ? 'Xodim — hammasi ochiq' : o.tarif ? `${o.tarif} tarifi` : 'Bepul tarif'}</span>
          <span>Faollik: {faollikMatn(o.oxirgi)}</span>
        </div>
      </section>

      <section className="avt-karta">
        <div className="avt-karta-bosh">
          <h2>Savollar holati</h2>
          <span>{raqam(s.jami)} savol</span>
        </div>
        <div className="avt-chiziq" role="img"
          aria-label={`O‘zlashtirilgan ${s.ozl}, takrorlashda ${s.takror}, o‘rganilmoqda ${s.organ}, ko‘rilmagan ${s.korilmagan}`}>
          <i className="ozl" style={{ width: ulush(s.ozl) + '%' }} />
          <i className="takror" style={{ width: ulush(s.takror) + '%' }} />
          <i className="organ" style={{ width: ulush(s.organ) + '%' }} />
        </div>
        <ul className="avt-izoh">
          <li><i className="ozl" /><span>o‘zlashtirilgan</span><b>{raqam(s.ozl)}</b></li>
          <li><i className="takror" /><span>takrorlashda</span><b>{raqam(s.takror)}</b></li>
          <li><i className="organ" /><span>o‘rganilmoqda</span><b>{raqam(s.organ)}</b></li>
          <li><i className="korilmagan" /><span>ko‘rilmagan</span><b>{raqam(s.korilmagan)}</b></li>
        </ul>
      </section>

      {!sonlarsiz && (
      <div className="avt-sonlar">
        <div className="avt-son"><b>{raqam(o.yechgan)}</b><span>savol yechgan</span></div>
        <div className="avt-son"><b>{o.imtihon.otdi}<small>/{o.imtihon.jami}</small></b><span>imtihondan o‘tgan</span></div>
        <div className="avt-son"><b>{o.bilet.yechilgan}<small>/{o.bilet.jami}</small></b><span>bilet yechilgan</span></div>
        <div className="avt-son"><b className={o.ochiqXato > 0 ? 'qizil' : undefined}>{raqam(o.ochiqXato)}</b><span>ochiq xato</span></div>
      </div>
      )}
    </>
  );
}
