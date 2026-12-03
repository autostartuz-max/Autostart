import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Plus, Users } from 'lucide-react';
import OrqagaTugma from '../../components/OrqagaTugma';
import { useOrqaga } from '../../orqaga';
import { api, type GuruhQisqa } from '../../api';
import { qolganKun, sanaKaliti } from '../../components/ImtihonSanasi';
import { AvtEkran, tayyorlikToifa } from '../../ilova/avtomaktab/yordam';
import { GuruhOchishOyna } from '../../ilova/avtomaktab/oynalar';

/** Ilova: ustozning guruhlari (/guruhlar, 2026-12-04). Guruh bosilsa — guruh sahifasi (o'quvchilar reytingi) */
export default function Guruhlar() {
  const nav = useNavigate();
  const orqaga = useOrqaga('/men');
  const [list, setList] = useState<GuruhQisqa[] | null>(null);
  const [xato, setXato] = useState('');
  const [ustozEmas, setUstozEmas] = useState(false);
  const [yangi, setYangi] = useState(false);

  useEffect(() => {
    api.guruhlar()
      .then((r) => setList(r.list || []))
      .catch((e: any) => {
        if (e?.status === 403) setUstozEmas(true);
        else setXato(e?.message || 'Yuklab bo‘lmadi');
        setList([]);
      });
  }, []);

  return (
    <AvtEkran>
      <header className="avt-tepa">
        <OrqagaTugma onClick={orqaga} />
        {!ustozEmas && (
          <button type="button" className="avt-tepa-tugma yashil" onClick={() => setYangi(true)} aria-label="Yangi guruh">
            <Plus aria-hidden="true" />
          </button>
        )}
      </header>
      <h1 className="avt-sarlavha">Guruhlarim</h1>

      {ustozEmas && (
        <div className="avt-bosh">
          <Users aria-hidden="true" />
          <p>Bu bo‘lim ustozlar uchun. Profil → Avtomaktab → «Ustoz bo‘lish» orqali ariza yuboring.</p>
        </div>
      )}
      {xato && <div className="avt-xato">{xato}</div>}
      {list === null && <div className="avt-yuklanmoqda">Yuklanmoqda…</div>}

      {list && list.length === 0 && !ustozEmas && !xato && (
        <div className="avt-bosh">
          <Users aria-hidden="true" />
          <p>Hali guruh yo‘q. Guruh oching — o‘quvchilaringiz uning kodi bilan qo‘shiladi va har birining imtihonga tayyorligini shu yerda ko‘rasiz.</p>
          <button type="button" className="avt-tugma" onClick={() => setYangi(true)}>Guruh ochish</button>
        </div>
      )}

      <div className="avt-royxat">
        {(list || []).map((g) => {
          const k = sanaKaliti(g.imtihon);
          const qoldi = k ? qolganKun(k) : -1;
          return (
            <button key={g.id} type="button" className="avt-karta avt-guruh-qator" onClick={() => nav('/guruhlar/' + g.id)}>
              <span className="avt-guruh-t">
                <b>{g.nom}</b>
                <small>
                  {g.soni} o‘quvchi
                  {qoldi >= 0 ? ` · imtihonga ${qoldi === 0 ? 'bugun' : qoldi + ' kun'}` : ''}
                </small>
              </span>
              {g.soni > 0 && <span className={'avt-foiz ' + tayyorlikToifa(g.ortacha)}>{g.ortacha}%</span>}
              <ChevronRight aria-hidden="true" className="avt-strelka" />
            </button>
          );
        })}
      </div>

      {yangi && <GuruhOchishOyna onClose={() => setYangi(false)} onOchildi={(id) => { setYangi(false); nav('/guruhlar/' + id); }} />}
    </AvtEkran>
  );
}
