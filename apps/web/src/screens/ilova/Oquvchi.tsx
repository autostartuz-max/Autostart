import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { useOrqaga } from '../../orqaga';
import { api } from '../../api';
import { AvtEkran, AvtTepa, GuruhNomi, OquvchiTana, qachondanBeri } from '../../ilova/avtomaktab/yordam';
import { TasdiqOyna } from '../../ilova/avtomaktab/oynalar';
import Tahlil from '../../ilova/avtomaktab/Tahlil';

/**
 * Ilova: o'quvchi sahifasi — ustoz ko'radi (/guruhlar/:id/oquvchi/:uid, maket 1-rasm). Savat — guruhdan chiqarish.
 * 2026-12-10: ostida tahlil — qiynalayotgan mavzular, shablon testlari, xato savollari, oxirgi 7 kun, imtihonlar.
 */
export default function Oquvchi() {
  const { id, uid } = useParams();
  const gid = Number(id);
  const oid = Number(uid);
  const orqaga = useOrqaga('/guruhlar/' + gid);
  const [d, setD] = useState<Awaited<ReturnType<typeof api.guruhOquvchi>> | null>(null);
  const [xato, setXato] = useState('');
  const [ochir, setOchir] = useState(false);

  useEffect(() => {
    api.guruhOquvchi(gid, oid).then(setD).catch((e: any) => setXato(e?.message || 'Yuklab bo‘lmadi'));
  }, [gid, oid]);

  return (
    <AvtEkran>
      <AvtTepa sarlavha="O‘quvchi" orqaga={orqaga}>
        {d && (
          <button type="button" className="avt-tepa-tugma qizil" onClick={() => setOchir(true)} aria-label="Guruhdan chiqarish">
            <Trash2 aria-hidden="true" />
          </button>
        )}
      </AvtTepa>
      {xato && <div className="avt-xato">{xato}</div>}
      {!d && !xato && <div className="avt-yuklanmoqda">Yuklanmoqda…</div>}
      {d && (
        <OquvchiTana
          o={d.oquvchi}
          chiplar={
            <>
              <span className="avt-chip kok"><GuruhNomi nom={d.guruh.nom} /></span>
              <span className="avt-chip">{qachondanBeri(d.qoshilgan)}</span>
              {d.orin > 0 && <span className="avt-chip">Guruhda {d.orin}-o‘rin</span>}
            </>
          }
        />
      )}
      {/* Qaysi mavzu va testlarda qiynalayotgani (2026-12-10; eski serverda yo'q) */}
      {d?.tahlil && <Tahlil t={d.tahlil} />}
      {ochir && d && (
        <TasdiqOyna
          title="Guruhdan chiqarish"
          tugma="Chiqarish"
          matn={<>{d.oquvchi.ism} «<GuruhNomi nom={d.guruh.nom} />» guruhidan chiqariladi. Uning o‘z natijalari saqlanib qoladi, kod bilan qayta qo‘shilishi mumkin.</>}
          onClose={() => setOchir(false)}
          onHa={async () => { await api.guruhdanOchir(gid, oid); orqaga(); }}
        />
      )}
    </AvtEkran>
  );
}
