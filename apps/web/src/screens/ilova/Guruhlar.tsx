import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Phone, Plus, Users } from 'lucide-react';
import { useOrqaga } from '../../orqaga';
import { api, type GuruhlarJavob } from '../../api';
import { qolganKun, sanaKaliti } from '../../components/ImtihonSanasi';
import { Avatar } from '../../ilova/avatarlar';
import { AvtEkran, AvtTepa, FAOL_KUN, GuruhNomi, faollikMatn, tayyorlikToifa, telKorinish } from '../../ilova/avtomaktab/yordam';
import { GuruhOchishOyna, UstozArizaOyna } from '../../ilova/avtomaktab/oynalar';

/**
 * Ilova: ustozning guruhlari (/guruhlar, 2026-12-04). Guruh bosilsa — guruh sahifasi (o'quvchilar reytingi).
 * 2026-12-10 (@Hisobchi: "ustoz o'zining tel raqamini qo'shsin"; egasi: "ustozga o'z guruhidagi o'quvchilar natijalari
 * ko'rinishi kerak"): tepada ustoz profili (o'quvchilar shu raqam bo'yicha topadi), har guruhda faollar soni va
 * oxirgi 3 kunda ishlagan o'quvchilar — bosilsa o'quvchi sahifasi (qaysi mavzu va testlarda qiynalayotgani).
 */
export default function Guruhlar() {
  const nav = useNavigate();
  const orqaga = useOrqaga('/men');
  const [d, setD] = useState<GuruhlarJavob | null>(null);
  const [xato, setXato] = useState('');
  const [ustozEmas, setUstozEmas] = useState(false);
  const [oyna, setOyna] = useState<'' | 'yangi' | 'profil'>('');

  const yukla = useCallback(() => {
    api.guruhlar()
      .then((r) => setD({ ...r, list: r.list || [] }))
      .catch((e: any) => {
        if (e?.status === 403) setUstozEmas(true);
        else setXato(e?.message || 'Yuklab bo‘lmadi');
        setD({ list: [] });
      });
  }, []);
  useEffect(() => { yukla(); }, [yukla]);

  const list = d?.list;
  const profil = d?.profil;
  // Eski server profil/hisob bermaydi — karta chiqmaydi
  const profilBor = !!d?.hisob;
  const faollar = d?.faollar || [];
  const yanaFaol = Math.max(0, (d?.faolSoni || 0) - faollar.length);

  return (
    <AvtEkran>
      <AvtTepa sarlavha="Guruhlarim" orqaga={orqaga}>
        {!ustozEmas && (
          <button type="button" className="avt-tepa-tugma yashil" onClick={() => setOyna('yangi')} aria-label="Yangi guruh">
            <Plus aria-hidden="true" />
          </button>
        )}
      </AvtTepa>

      {ustozEmas && (
        <div className="avt-bosh">
          <Users aria-hidden="true" />
          <p>Bu bo‘lim ustozlar uchun. Profil → Avtomaktab → «Ustozlar sahifasi» orqali ariza yuboring.</p>
        </div>
      )}
      {xato && <div className="avt-xato">{xato}</div>}
      {!d && <div className="avt-yuklanmoqda">Yuklanmoqda…</div>}

      {/* Ustoz profili: o'quvchilar shu raqam (yoki ism) bo'yicha topib qo'shiladi */}
      {profilBor && !ustozEmas && (
        profil?.telefon ? (
          <section className="avt-karta avt-profil">
            <span className="avt-profil-t">
              <b>{profil.ism}</b>
              <small>{profil.maktab}</small>
              <span className="avt-tel" data-notr>{telKorinish(profil.telefon)}</span>
              <small>O‘quvchilaringiz sizni shu raqam yoki ismingiz bo‘yicha topib qo‘shiladi</small>
            </span>
            <button type="button" className="avt-tugma kichik ikkinchi" onClick={() => setOyna('profil')}>O‘zgartirish</button>
          </section>
        ) : (
          <section className="avt-karta avt-profil ogoh">
            <span className="avt-profil-t">
              <b>Raqamingizni qo‘shing</b>
              <small>O‘quvchilaringiz sizni telefon raqamingiz yoki ismingiz bo‘yicha topib, guruhingizga o‘zlari qo‘shiladi</small>
            </span>
            <button type="button" className="avt-tugma kichik" onClick={() => setOyna('profil')}><Phone aria-hidden="true" /> Qo‘shish</button>
          </section>
        )
      )}

      {list && list.length === 0 && !ustozEmas && !xato && (
        <div className="avt-bosh">
          <Users aria-hidden="true" />
          <p>Hali guruh yo‘q. Guruh oching — o‘quvchilaringiz qo‘shilgach, har birining imtihonga tayyorligini va qaysi mavzularda qiynalayotganini shu yerda ko‘rasiz.</p>
          <button type="button" className="avt-tugma" onClick={() => setOyna('yangi')}>Guruh ochish</button>
        </div>
      )}

      {list && list.length > 0 && (
        <div className="avt-bolim">
          <b>Guruhlar · {list.length}</b>
          {d?.jami != null && <span>{d.jami} o‘quvchi{d.faolSoni != null ? ` · ${d.faolSoni} faol` : ''}</span>}
        </div>
      )}
      <div className="avt-royxat">
        {(list || []).map((g) => {
          const k = sanaKaliti(g.imtihon);
          const qoldi = k ? qolganKun(k) : -1;
          return (
            <button key={g.id} type="button" className="avt-karta avt-guruh-qator" onClick={() => nav('/guruhlar/' + g.id)}>
              <span className="avt-guruh-t">
                <b><GuruhNomi nom={g.nom} /></b>
                <small>
                  {g.soni} o‘quvchi
                  {g.faol ? ` · ${g.faol} faol` : ''}
                  {qoldi >= 0 ? ` · imtihonga ${qoldi === 0 ? 'bugun' : qoldi + ' kun'}` : ''}
                </small>
              </span>
              {g.soni > 0 && <span className={'avt-foiz ' + tayyorlikToifa(g.ortacha)}>{g.ortacha}%</span>}
              <ChevronRight aria-hidden="true" className="avt-strelka" />
            </button>
          );
        })}
      </div>

      {/* Oxirgi 3 kunda ishlagan o'quvchilar (barcha guruhlardan) — bosilsa o'quvchi sahifasi */}
      {faollar.length > 0 && (
        <>
          <div className="avt-bolim">
            <b>Faol o‘quvchilar</b>
            <span>oxirgi {FAOL_KUN} kun · bosing — natijasi</span>
          </div>
          <div className="avt-royxat">
            {faollar.map((o) => (
              <button key={o.id} type="button" className="avt-karta avt-oquvchi-qator" onClick={() => nav(`/guruhlar/${o.guruhId}/oquvchi/${o.id}`)}>
                <Avatar url={o.av} ism={o.ism} className="avt-qator-av" />
                <span className="avt-guruh-t">
                  <b>{o.ism}</b>
                  <small>{o.guruh} · {faollikMatn(o.oxirgi)}{o.hafta ? ` · haftada ${o.hafta} savol` : ''}</small>
                </span>
                <span className={'avt-foiz ' + tayyorlikToifa(o.tayyorlik)}>{o.tayyorlik}%</span>
              </button>
            ))}
          </div>
          {yanaFaol > 0 && <p className="avt-kod-izoh markaz">Yana {yanaFaol} ta faol o‘quvchi — guruh sahifalarida</p>}
        </>
      )}

      {oyna === 'yangi' && (
        <GuruhOchishOyna onClose={() => setOyna('')} onOchildi={(id) => { setOyna(''); nav('/guruhlar/' + id); }} />
      )}
      {oyna === 'profil' && d?.hisob && (
        <UstozArizaOyna
          profil
          holat={{
            ariza: profil ? { holat: 'tasdiqlandi', ism: profil.ism, maktab: profil.maktab, telefon: profil.telefon } : null,
            telefon: !!d.hisob.telefon,
            hisobTelefon: d.hisob.telefon,
          }}
          ism={profil?.ism || d.hisob.ism}
          onClose={() => setOyna('')}
          onYuborildi={() => { setOyna(''); yukla(); }}
        />
      )}
    </AvtEkran>
  );
}
