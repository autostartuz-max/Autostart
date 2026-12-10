import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Copy, MoreVertical, Share2, Users } from 'lucide-react';
import { useOrqaga } from '../../orqaga';
import { api, type GuruhBatafsil } from '../../api';
import { qolganKun, sanaKaliti } from '../../components/ImtihonSanasi';
import { Avatar } from '../../ilova/avatarlar';
import { AvtEkran, AvtTepa, GuruhNomi, TAYYOR_FOIZ, YAQIN_FOIZ, faollikMatn, foizRang, tayyorlikToifa } from '../../ilova/avtomaktab/yordam';
import { GuruhMenyu, MaydonOyna, TasdiqOyna } from '../../ilova/avtomaktab/oynalar';

/** Ro'yxatda birdaniga ko'rinadigan o'quvchilar ("Yana N ta" bilan qolgani) */
const KORINADI = 25;

/**
 * Ilova: ustozning guruh sahifasi (/guruhlar/:id, maket 2-rasm): o'rtacha tayyorlik, imtihongacha qolgan kun,
 * tayyor/yaqin/qolgan, taklif kodi va o'quvchilar tayyorlik bo'yicha (faqat ustozga ko'rinadi).
 * 2026-12-10: guruh qiynalayotgan mavzular, faollik bo'yicha tartib va haftadagi savollar soni.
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
  // Tartib: tayyorlik (maketdagidek, o'rin bilan) yoki faollik (oxirgi ishlagani yuqorida) — 2026-12-10
  const [tartib, setTartib] = useState<'tayyorlik' | 'faollik'>('tayyorlik');
  const [hammasi, setHammasi] = useState(false);

  const yukla = useCallback(() => {
    api.guruh(gid).then(setG).catch((e: any) => setXato(e?.message || 'Yuklab bo‘lmadi'));
  }, [gid]);
  useEffect(() => { yukla(); }, [yukla]);

  const ulash = async () => {
    if (!g) return;
    const matn =
      `Autostart ilovasida «${g.nom}» guruhimga qo‘shiling.\n` +
      `Profil → Avtomaktab → «Ustozimni guruhiga qo‘shilish» bo‘limida shu kodni kiriting: ${g.kod}`;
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
  // Server tayyorlik bo'yicha beradi (o'rin); faollik — oxirgi javob vaqti, keyin haftadagi savollar
  const orinlar = useMemo(() => new Map((g?.oquvchilar || []).map((o, i) => [o.id, i + 1])), [g]);
  const tartibli = useMemo(() => {
    const l = [...(g?.oquvchilar || [])];
    if (tartib === 'faollik') {
      const t = (s: string | null) => (s ? new Date(s).getTime() : 0);
      l.sort((a, b) => t(b.oxirgi) - t(a.oxirgi) || (b.hafta || 0) - (a.hafta || 0));
    }
    return l;
  }, [g, tartib]);
  const korinadi = hammasi ? tartibli : tartibli.slice(0, KORINADI);

  return (
    <AvtEkran>
      <AvtTepa sarlavha={g?.nom ? <GuruhNomi nom={g.nom} /> : 'Guruh'} orqaga={orqaga}>
        {g && (
          <button type="button" className="avt-tepa-tugma" onClick={() => setOyna('menyu')} aria-label="Guruh sozlamalari">
            <MoreVertical aria-hidden="true" />
          </button>
        )}
      </AvtTepa>
      {xato && <div className="avt-xato">{xato}</div>}
      {!g && !xato && <div className="avt-yuklanmoqda">Yuklanmoqda…</div>}

      {g && (
        <>
          <section className="avt-karta avt-umumiy">
            <div className="avt-umumiy-bosh">
              <div>
                <b className="avt-katta-foiz">{g.ortacha}%</b>
                <span className="avt-xira">o‘rtacha tayyorlik · {n} o‘quvchi{g.faol ? ` · ${g.faol} faol` : ''}</span>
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

          {/* Guruh qiynalayotgan mavzular (2026-12-10): o'quvchilarning ochiq xatolari mavzu bo'yicha */}
          {!!g.qiyinMavzular?.length && (
            <section className="avt-karta">
              <div className="avt-karta-bosh">
                <h2>Qiynalayotgan mavzular</h2>
              </div>
              <p className="avt-karta-izoh">Oxirgi javobi xato bo‘lgan savollar — shu mavzularni darsda qayta tushuntiring</p>
              <ul className="avt-mavzular">
                {g.qiyinMavzular.map((m) => (
                  <li key={m.id}>
                    <div className="avt-mavzu-bosh">
                      <span>{m.nom}</span>
                      <b className={'avt-rang-' + foizRang(m.foiz)}>{m.foiz}%</b>
                    </div>
                    <div className="avt-chiziq" aria-hidden="true"><i className={foizRang(m.foiz)} style={{ width: m.foiz + '%' }} /></div>
                    <small>{m.xato} ta ochiq xato · {m.odam} o‘quvchida</small>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="avt-bolim">
            <b>O‘quvchilar · {n}</b>
            {n > 1 ? (
              <span className="avt-saralash" role="group" aria-label="Tartib">
                <button type="button" className={tartib === 'tayyorlik' ? 'on' : ''} aria-pressed={tartib === 'tayyorlik'} onClick={() => setTartib('tayyorlik')}>Tayyorlik</button>
                <button type="button" className={tartib === 'faollik' ? 'on' : ''} aria-pressed={tartib === 'faollik'} onClick={() => setTartib('faollik')}>Faollik</button>
              </span>
            ) : (
              <span>faqat sizga ko‘rinadi</span>
            )}
          </div>
          {n === 0 && (
            <div className="avt-bosh">
              <Users aria-hidden="true" />
              <p>Hali hech kim qo‘shilmagan. O‘quvchilaringizga raqamingizni yoki guruh kodini yuboring.</p>
            </div>
          )}
          <div className="avt-royxat">
            {korinadi.map((o) => (
              <button key={o.id} type="button" className="avt-karta avt-oquvchi-qator" onClick={() => nav(`/guruhlar/${g.id}/oquvchi/${o.id}`)}>
                {tartib === 'tayyorlik' && <span className="avt-orin">{orinlar.get(o.id)}</span>}
                <Avatar url={o.av} ism={o.ism} className="avt-qator-av" />
                <span className="avt-guruh-t">
                  <b>{o.ism}</b>
                  <small>{faollikMatn(o.oxirgi)}{o.hafta ? ` · haftada ${o.hafta} savol` : ''}</small>
                </span>
                <span className={'avt-foiz ' + tayyorlikToifa(o.tayyorlik)}>{o.tayyorlik}%</span>
              </button>
            ))}
          </div>
          {!hammasi && n > KORINADI && (
            <button type="button" className="avt-tugma ikkinchi avt-yana" onClick={() => setHammasi(true)}>Yana {n - KORINADI} ta o‘quvchi</button>
          )}

          {/* Taklif kodi — maketda yo'q, lekin o'quvchilar shu bilan qo'shiladi: ro'yxat ostida */}
          <section className="avt-karta avt-kod-karta">
            <div className="avt-kod-t">
              <span className="avt-xira">Guruh kodi</span>
              <button type="button" className="avt-kod" onClick={nusxala} aria-label={`Guruh kodi ${g.kod} — nusxalash`} data-notr>
                {g.kod} <Copy aria-hidden="true" />
              </button>
            </div>
            <button type="button" className="avt-tugma kichik" onClick={ulash}><Share2 aria-hidden="true" /> Ulashish</button>
            <p className="avt-kod-izoh">O‘quvchilar ilovada Profil → Avtomaktab → «Ustozimni guruhiga qo‘shilish»da sizni raqamingiz yoki ismingiz bo‘yicha topadi yoki shu kodni kiritadi.</p>
            {xabar && <div className="avt-xabar" role="status">{xabar}</div>}
          </section>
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
          matn={<>«<GuruhNomi nom={g.nom} />» guruhi o‘chiriladi, o‘quvchilar guruhdan chiqadi. Ularning o‘z natijalari saqlanib qoladi.</>}
          onHa={async () => { await api.guruhOchir(g.id); nav('/guruhlar', { replace: true }); }} />
      )}
    </AvtEkran>
  );
}
