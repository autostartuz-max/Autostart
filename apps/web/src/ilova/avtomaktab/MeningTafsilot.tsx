import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronRight } from 'lucide-react';
import { api, type Guruhim } from '../../api';
import { GuruhNomi, OquvchiTana, qachondanBeri } from './yordam';

/**
 * Ilova: "Mening sahifam" (/profil) tepasidagi tafsilot (2026-12-04, egasi: "menga 1-rasmdagi detail kerak" —
 * o'quvchi sahifasi maketi): tayyorlik halqasi, daraja, tarif, faollik, savollar holati va guruh chiplari. To'rtta
 * ko'rsatkich (savol yechgan, imtihon, bilet, ochiq xato) 2026-12-10 da olib tashlandi (@Hisobchi #50: "Shu joyni
 * olib tashlab") — o'rnida Profile.tsx'dagi "Haydovchilik guvohnomam". Guruh chipi bosilsa — guruh sahifasi (Autostart o'quvchisi: ERP guruhi va guruhdoshlar reytingi).
 * Ranglar sahifaning och yashil mavzusida (.avt-och) — to'q blok Profilda rad etilgan (2026-12-04).
 * Yuklab bo'lmasa — null qaytaradi, sahifa avvalgi "Faollik" ko'rsatkichlarini chiqaradi (onXato).
 */
export default function MeningTafsilot({ onXato }: { onXato: () => void }) {
  const nav = useNavigate();
  const [d, setD] = useState<Guruhim | null>(null);

  useEffect(() => {
    // Eski server (2026-12-04 gacha) guruhsiz o'quvchiga natijani qaytarmaydi — unda avvalgi "Faollik"
    api.guruhim().then((r) => (r.men ? setD(r) : onXato())).catch(() => onXato());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bir marta, sahifa ochilganda
  }, []);

  if (!d?.men) return <div className="avt-och avt-och-yuklanmoqda">Yuklanmoqda…</div>;
  const g = d.guruh;

  return (
    <div className="avt-och">
      <OquvchiTana
        o={d.men}
        kimsiz
        sonlarsiz
        chiplar={
          g ? (
            <>
              {d.manba === 'erp' && <span className="avt-chip yashil"><Check aria-hidden="true" /> Autostart o‘quvchisi</span>}
              <button type="button" className="avt-chip kok tugma" onClick={() => nav(d.manba === 'erp' ? '/guruhim/guruh' : '/guruhim')}>
                <GuruhNomi nom={g.nom} /> <ChevronRight aria-hidden="true" />
              </button>
              {d.qoshilgan && <span className="avt-chip">{qachondanBeri(d.qoshilgan)}</span>}
              {d.orin ? <span className="avt-chip kok">Guruhda {d.orin}-o‘rin</span> : null}
            </>
          ) : (
            <button type="button" className="avt-chip tugma" onClick={() => nav('/guruhim')}>
              Guruhga qo‘shilish <ChevronRight aria-hidden="true" />
            </button>
          )
        }
      />
    </div>
  );
}
