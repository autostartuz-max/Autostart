import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Copy, MoreVertical, Share2, Users } from 'lucide-react';
import OrqagaTugma from '../../components/OrqagaTugma';
import { useOrqaga } from '../../orqaga';
import { api, type GuruhBatafsil } from '../../api';
import { qolganKun, sanaKaliti } from '../../components/ImtihonSanasi';
import { Avatar } from '../../ilova/avatarlar';
import { AvtEkran, TAYYOR_FOIZ, YAQIN_FOIZ, faollikMatn, tayyorlikToifa } from '../../ilova/avtomaktab/yordam';
import { GuruhMenyu, MaydonOyna, TasdiqOyna } from '../../ilova/avtomaktab/oynalar';

/**
 * Ilova: ustozning guruh sahifasi (/guruhlar/:id, maket 2-rasm): o'rtacha tayyorlik, imtihongacha qolgan kun,
 * tayyor/yaqin/qolgan, taklif kodi va o'quvchilar tayyorlik bo'yicha (faqat ustozga ko'rinadi).
 */
export default function Guruh() {
  const { id } = useParams();
  const gid = Number(id);
  const nav = useNavigate();
  const orqaga = useOrqaga('/guruhlar');
  const [g, setG] = useState<GuruhBatafsil | null>(null);
  const [xato, setXato] = useState('');
  const [oyna, setOyna] = useState<'' | 'menyu' | 'nom' | 'sana' | 'kod' | 'ochir'>('');
  const [xabar, setXabar] = useState('');

  const yukla = useCallback(() => {
    api.guruh(gid).then(setG).catch((e: any) => setXato(e?.message || 'Yuklab bo‘lmadi'));
  }, [gid]);
  useEffect(() => { yukla(); }, [yukla]);

  const ulash = async () => {
    if (!g) return;
    const matn =
      `Autostart ilovasida «${g.nom}» guruhimga qo‘shiling.\n` +
      `Profil → Avtomaktab → Guruhim bo‘limida shu kodni kiriting: ${g.kod}`;
    setXabar('');
    try {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title: 'Guruh kodi', text: matn, dialogTitle: 'O‘quvchilaringizga yuboring' });
    } catch (e: any) {
      if (/cancel/i.test(String(e?.message || ''))) return;
      try { await navigator.clipboard.writeText(matn); setXabar('Matn nusxalandi — o‘quvchilaringizga yuboring'); }
      catch { setXabar('Kodni o‘quvchilaringizga ayting: ' + g.kod); }
    }
  };
  const nusxala = async () => {
    if (!g) return;
    try { await navigator.clipboard.writeText(g.kod); setXabar('Kod nusxalandi'); } catch { setXabar('Kod: ' + g.kod); }
  };

  const n = g?.oquvchilar.length || 0;
  const k = sanaKaliti(g?.imtihon);
  const qoldi = k ? qolganKun(k) : -1;
  const qolgan = g ? n - g.tayyor - g.yaqin : 0;

  return (
    <AvtEkran>
      <header className="avt-tepa">
        <OrqagaTugma onClick={orqaga} />
        {g && (
          <button type="button" className="avt-tepa-tugma" onClick={() => setOyna('menyu')} aria-label="Guruh sozlamalari">
            <MoreVertical aria-hidden="true" />
          </button>
        )}
      </header>
      <h1 className="avt-sarlavha">{g?.nom || 'Guruh'}</h1>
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
              <button type="button" className={'avt-kun' + (qoldi < 0 ? ' bosh' : '')} onClick={() => setOyna('sana')}>
                {qoldi >= 0 ? <><b>{qoldi}</b><span>{qoldi === 0 ? 'imtihon bugun' : 'kun qoldi'}</span></> : <span>Imtihon sanasi</span>}
              </button>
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
          </section>

          <section className="avt-karta avt-kod-karta">
            <div className="avt-kod-t">
              <span className="avt-xira">Guruh kodi</span>
              <button type="button" className="avt-kod" onClick={nusxala} aria-label={`Guruh kodi ${g.kod} — nusxalash`} data-notr>
                {g.kod} <Copy aria-hidden="true" />
              </button>
            </div>
            <button type="button" className="avt-tugma kichik" onClick={ulash}><Share2 aria-hidden="true" /> Ulashish</button>
            <p className="avt-kod-izoh">O‘quvchilar ilovada Profil → Avtomaktab → «Guruhim»da shu kodni kiritadi.</p>
            {xabar && <div className="avt-xabar" role="status">{xabar}</div>}
          </section>

          <div className="avt-bolim">
            <b>O‘quvchilar · {n}</b>
            <span>tayyorlik bo‘yicha · faqat sizga ko‘rinadi</span>
          </div>
          {n === 0 && (
            <div className="avt-bosh">
              <Users aria-hidden="true" />
              <p>Hali hech kim qo‘shilmagan. Guruh kodini o‘quvchilaringizga yuboring.</p>
            </div>
          )}
          <div className="avt-royxat">
            {g.oquvchilar.map((o, i) => (
              <button key={o.id} type="button" className="avt-karta avt-oquvchi-qator" onClick={() => nav(`/guruhlar/${g.id}/oquvchi/${o.id}`)}>
                <span className="avt-orin">{i + 1}</span>
                <Avatar url={o.av} ism={o.ism} className="avt-qator-av" />
                <span className="avt-guruh-t">
                  <b>{o.ism}</b>
                  <small>{faollikMatn(o.oxirgi)}</small>
                </span>
                <span className={'avt-foiz ' + tayyorlikToifa(o.tayyorlik)}>{o.tayyorlik}%</span>
              </button>
            ))}
          </div>
        </>
      )}

      {oyna === 'menyu' && <GuruhMenyu onClose={() => setOyna('')} onTanla={(b) => setOyna(b)} />}
      {oyna === 'nom' && g && (
        <MaydonOyna title="Guruh nomi" yozuv="Nomi" boshQiymat={g.nom} onClose={() => setOyna('')}
          onSaqla={async (q) => { await api.guruhTahrir(g.id, { nom: q }); yukla(); }} />
      )}
      {oyna === 'sana' && g && (
        <MaydonOyna title="Imtihon sanasi" yozuv="Guruhning imtihon kuni" turi="date" boshQiymat={k || ''} bosh="Sanani olib tashlash"
          onClose={() => setOyna('')}
          onSaqla={async (q) => { await api.guruhTahrir(g.id, { imtihon: q || null }); yukla(); }} />
      )}
      {oyna === 'kod' && g && (
        <TasdiqOyna title="Yangi taklif kodi" tugma="Kodni almashtirish" onClose={() => setOyna('')}
          matn={<>Hozirgi <b>{g.kod}</b> kodi bilan endi hech kim qo‘shila olmaydi. Guruhdagi o‘quvchilar qoladi.</>}
          onHa={async () => { await api.guruhTahrir(g.id, { yangiKod: true }); yukla(); }} />
      )}
      {oyna === 'ochir' && g && (
        <TasdiqOyna title="Guruhni o‘chirish" tugma="O‘chirish" onClose={() => setOyna('')}
          matn={<>«{g.nom}» guruhi o‘chiriladi, o‘quvchilar guruhdan chiqadi. Ularning o‘z natijalari saqlanib qoladi.</>}
          onHa={async () => { await api.guruhOchir(g.id); nav('/guruhlar', { replace: true }); }} />
      )}
    </AvtEkran>
  );
}
