import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import { useOrqaga } from '../../orqaga';
import { api, type ErpGuruhSahifa } from '../../api';
import { qolganKun, sanaKaliti } from '../../components/ImtihonSanasi';
import { Avatar } from '../../ilova/avatarlar';
import { AvtEkran, AvtTepa, GuruhNomi, TAYYOR_FOIZ, YAQIN_FOIZ, faollikMatn, tayyorlikToifa } from '../../ilova/avtomaktab/yordam';

/**
 * Ilova: o'quvchining avtomaktab guruhi (/guruhim/guruh, 2026-12-04, maket 3-rasm — egasi: "1-rasmdagi guruhga
 * bosgandagi holati"). Guruh va guruhdoshlar Autostart ERP'idan (erpautostart.uz): ilovadagilar tayyorlik
 * bo'yicha, ilovaga hali kirmaganlar pastda. Ustozning guruh sahifasidan farqi — faqat ko'rish (kod, tahrir yo'q).
 */
export default function GuruhimGuruh() {
  const orqaga = useOrqaga('/guruhim');
  const [g, setG] = useState<ErpGuruhSahifa | null>(null);
  const [xato, setXato] = useState('');

  useEffect(() => {
    api.guruhimGuruh().then(setG).catch((e: any) => setXato(e?.message || 'Yuklab bo‘lmadi'));
  }, []);

  const n = g?.oquvchilar.length || 0;
  const k = sanaKaliti(g?.tugash);
  const qoldi = k ? qolganKun(k) : -1;
  const qolgan = g ? n - g.tayyor - g.yaqin : 0;

  return (
    <AvtEkran>
      <AvtTepa sarlavha={g?.nom ? <GuruhNomi nom={g.nom} /> : 'Guruhim'} orqaga={orqaga} />
      {xato && <div className="avt-xato">{xato}</div>}
      {!g && !xato && <div className="avt-yuklanmoqda">Yuklanmoqda…</div>}

      {g && (
        <>
          <section className="avt-karta avt-umumiy">
            <div className="avt-umumiy-bosh">
              <div>
                <b className="avt-katta-foiz">{g.ortacha}%</b>
                <span className="avt-xira">o‘rtacha tayyorlik · {n} o‘quvchi</span>
              </div>
              {qoldi > 0 && (
                <div className="avt-kun">
                  <b>{qoldi}</b><span>kun qoldi</span>
                </div>
              )}
            </div>
            <div className="avt-chiziq kichik" aria-hidden="true">
              <i className="ozl" style={{ width: n ? (g.tayyor / n) * 100 + '%' : 0 }} />
              <i className="organ" style={{ width: n ? (g.yaqin / n) * 100 + '%' : 0 }} />
            </div>
            <ul className="avt-izoh qator">
              <li><i className="ozl" /><span>{g.tayyor} tayyor · {TAYYOR_FOIZ}%+</span></li>
              <li><i className="organ" /><span>{g.yaqin} yaqin · {YAQIN_FOIZ}%+</span></li>
              <li><i className="korilmagan" /><span>{qolgan} qolgan</span></li>
            </ul>
            <p className="avt-guruh-izoh">
              {g.ustoz && <>Ustoz: <b>{g.ustoz}</b></>}
              {g.ustoz && g.filial && ' · '}
              {g.filial && <>{g.filial} filiali</>}
              {qoldi > 0 && <><br />O‘qish {qoldi} kundan keyin tugaydi</>}
            </p>
          </section>

          <div className="avt-bolim">
            <b>O‘quvchilar · {n}</b>
            <span>tayyorlik bo‘yicha</span>
          </div>
          {n === 0 && (
            <div className="avt-bosh">
              <Users aria-hidden="true" />
              <p>Guruhdoshlaringiz hali ilovaga kirmagan.</p>
            </div>
          )}
          <div className="avt-royxat">
            {g.oquvchilar.map((o, i) => (
              <div key={o.id} className={'avt-karta avt-oquvchi-qator' + (o.men ? ' men' : '')}>
                <span className="avt-orin">{i + 1}</span>
                <Avatar url={o.av} ism={o.ism} className="avt-qator-av" />
                <span className="avt-guruh-t">
                  <b>{o.ism}{o.men && <em className="avt-siz">Siz</em>}</b>
                  <small>{faollikMatn(o.oxirgi)}</small>
                </span>
                <span className={'avt-foiz ' + tayyorlikToifa(o.tayyorlik)}>{o.tayyorlik}%</span>
              </div>
            ))}
          </div>

          {g.ilovadaYoq.length > 0 && (
            <>
              <div className="avt-bolim">
                <b>Ilovaga kirmagan · {g.ilovadaYoq.length}</b>
                <span>taklif qiling</span>
              </div>
              <div className="avt-karta avt-kirmagan">
                {g.ilovadaYoq.map((o, i) => (
                  <div key={i} className="avt-kirmagan-qator">
                    <Avatar url={null} ism={o.ism} className="avt-qator-av kichik" />
                    <span>{o.ism}</span>
                  </div>
                ))}
              </div>
            </>
          )}
          <p className="avt-kod-izoh markaz">Guruh ro‘yxati Autostart avtomaktabi tizimidan olinadi.</p>
        </>
      )}
    </AvtEkran>
  );
}
