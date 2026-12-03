import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import OrqagaTugma from '../../components/OrqagaTugma';
import { useOrqaga } from '../../orqaga';
import { api, type OquvchiBatafsil } from '../../api';
import { AvtEkran, OquvchiTana, qachondanBeri } from '../../ilova/avtomaktab/yordam';
import { TasdiqOyna } from '../../ilova/avtomaktab/oynalar';

/** Ilova: o'quvchi sahifasi — ustoz ko'radi (/guruhlar/:id/oquvchi/:uid, maket 1-rasm). Savat — guruhdan chiqarish */
export default function Oquvchi() {
  const { id, uid } = useParams();
  const gid = Number(id);
  const oid = Number(uid);
  const orqaga = useOrqaga('/guruhlar/' + gid);
  const [d, setD] = useState<{ guruh: { id: number; nom: string; soni: number }; qoshilgan: string; orin: number; oquvchi: OquvchiBatafsil } | null>(null);
  const [xato, setXato] = useState('');
  const [ochir, setOchir] = useState(false);

  useEffect(() => {
    api.guruhOquvchi(gid, oid).then(setD).catch((e: any) => setXato(e?.message || 'Yuklab bo‘lmadi'));
  }, [gid, oid]);

  return (
    <AvtEkran>
      <header className="avt-tepa">
        <OrqagaTugma onClick={orqaga} />
        {d && (
          <button type="button" className="avt-tepa-tugma qizil" onClick={() => setOchir(true)} aria-label="Guruhdan chiqarish">
            <Trash2 aria-hidden="true" />
          </button>
        )}
      </header>
      <h1 className="avt-sarlavha">O‘quvchi</h1>
      {xato && <div className="avt-xato">{xato}</div>}
      {!d && !xato && <div className="avt-yuklanmoqda">Yuklanmoqda…</div>}
      {d && (
        <OquvchiTana
          o={d.oquvchi}
          chiplar={
            <>
              <span className="avt-chip kok">{d.guruh.nom}</span>
              <span className="avt-chip">{qachondanBeri(d.qoshilgan)}</span>
              {d.orin > 0 && <span className="avt-chip">Guruhda {d.orin}-o‘rin</span>}
            </>
          }
        />
      )}
      {ochir && d && (
        <TasdiqOyna
          title="Guruhdan chiqarish"
          tugma="Chiqarish"
          matn={<>{d.oquvchi.ism} «{d.guruh.nom}» guruhidan chiqariladi. Uning o‘z natijalari saqlanib qoladi, kod bilan qayta qo‘shilishi mumkin.</>}
          onClose={() => setOchir(false)}
          onHa={async () => { await api.guruhdanOchir(gid, oid); orqaga(); }}
        />
      )}
    </AvtEkran>
  );
}
