import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOrqaga } from '../orqaga';
import OrqagaTugma from '../components/OrqagaTugma';
import { Menu, Trophy, ChevronRight } from 'lucide-react';
import { api, canManageQuestions, hasAdmin, type RatingRow, type ReytingDoira } from '../api';
import AppSidebar from '../components/AppSidebar';
import '../dashboard.css';

/**
 * To'liq reyting (sayt). 2026-12-01, @Hisobchi: "200 kishidan ko'pi ko'rinmayapti" — endi 50 tadan
 * "Yana ko'rsatish" bilan hamma; "Dunyo, Uzb, viloyatim, tumanim" bo'limlari; o'z qatorim doim ko'rinadi.
 */
const DOIRALAR: [ReytingDoira, string][] = [['dunyo', 'Dunyo'], ['uzb', 'O‘zbekiston'], ['viloyat', 'Viloyatim'], ['tuman', 'Tumanim']];

export default function Rating() {
  const nav = useNavigate();
  const orqaga = useOrqaga();
  const [open, setOpen] = useState(false);
  const [doira, setDoira] = useState<ReytingDoira>('dunyo');
  const [list, setList] = useState<RatingRow[]>([]);
  const [meId, setMeId] = useState<number | null>(null);
  const [men, setMen] = useState<RatingRow | null>(null);
  const [jami, setJami] = useState<number | null>(null);
  const [keyingi, setKeyingi] = useState(false);
  const [hududYoq, setHududYoq] = useState(false);
  const [loading, setLoading] = useState(true);
  const [band, setBand] = useState(false);
  const [err, setErr] = useState('');
  const joriy = useRef(doira);
  // Talaba sahifasiga faqat Owner va Admin kira oladi
  const huquqli = canManageQuestions() || hasAdmin();

  useEffect(() => {
    joriy.current = doira;
    let faol = true;
    setLoading(true);
    setErr('');
    setList([]);
    api
      .ratingSahifa(doira)
      .then((r) => {
        if (!faol) return;
        setList(r.list || []);
        setMeId(r.meId ?? null);
        setMen(r.men ?? null);
        setJami(r.jami ?? r.list?.length ?? 0);
        setKeyingi(!!r.keyingi);
        setHududYoq(!!r.hududYoq);
      })
      .catch((e: any) => faol && setErr(e?.message || 'Reytingni yuklab bo‘lmadi'))
      .finally(() => faol && setLoading(false));
    return () => { faol = false; };
  }, [doira]);

  const yana = () => {
    if (band || !keyingi) return;
    const d = doira;
    setBand(true);
    api
      .ratingSahifa(d, list.length)
      .then((r) => {
        if (joriy.current !== d) return;
        setList((l) => [...l, ...(r.list || [])]);
        setKeyingi(!!r.keyingi);
      })
      .catch((e: any) => setErr(e?.message || 'Yuklab bo‘lmadi'))
      .finally(() => setBand(false));
  };

  const menRoyxatda = meId != null && list.some((x) => x.userId === meId);
  const qator = (x: RatingRow, alohida = false) => (
    <div
      className={'adm-row rt-row' + (meId === x.userId ? ' me' : '') + (huquqli ? ' rt-ochiladi' : '') + (alohida ? ' rt-alohida' : '')}
      key={(alohida ? 'men-' : '') + x.userId}
      title={huquqli ? 'Batafsil' : ''}
      onClick={huquqli ? () => nav('/foydalanuvchilar/' + x.userId) : undefined}
    >
      <span className={'rt-rank' + (x.rank <= 3 ? ' top' : '')}>{x.rank}</span>
      <span className="rt-av">{(x.firstName || '?')[0].toUpperCase()}</span>
      <div className="adm-u-main">
        <b>{x.firstName}{meId === x.userId ? ' (siz)' : ''}</b>
        <span>{x.correct} ta to‘g‘ri · {x.solved} ta savol</span>
      </div>
      <span className="rt-pct">{x.accuracy}%</span>
      {huquqli && <ChevronRight size={17} className="rt-arrow" />}
    </div>
  );

  return (
    <div className="db">
      <AppSidebar active="/reyting" open={open} onClose={() => setOpen(false)} />
      <div className="db-main">
        <header className="db-top">
          <button className="db-burger" onClick={() => setOpen(true)}><Menu size={22} /></button>
          <OrqagaTugma className="adm-back" onClick={orqaga} />
        </header>

        <div className="db-content">
          {err && <div className="adm-err">{err}</div>}

          <div className="adm-head">
            <div className="adm-head-l">
              <span className="rt-ic"><Trophy size={20} /></span>
              <h1 className="adm-title">To‘liq reyting{jami != null ? ` (${jami})` : ''}</h1>
            </div>
            <div className="ud-seg" role="tablist">
              {DOIRALAR.map(([k, t]) => (
                <button key={k} type="button" role="tab" aria-selected={doira === k}
                  className={'ud-seg-b' + (doira === k ? ' on' : '')} onClick={() => setDoira(k)}>{t}</button>
              ))}
            </div>
          </div>

          <p className="xt-lead">
            Tartib: avval <b>to‘g‘ri javoblar soni</b>, teng bo‘lsa ko‘proq savol yechgani va aniqlik (foiz) yuqori
            turadi. Har savolning oxirgi javobi hisoblanadi. Mehmon hisoblari reytingga kirmaydi.
          </p>

          {hududYoq && (
            <div className="adm-empty">
              {doira === 'tuman' ? 'Tumaningizdagi' : 'Viloyatingizdagi'} o‘rningizni ko‘rish uchun
              {' '}<b className="am-link" onClick={() => nav('/profil')}>profilda</b> manzilingizni kiriting.
            </div>
          )}
          {loading && <div className="adm-empty">Yuklanmoqda…</div>}
          {!loading && !err && !hududYoq && list.length === 0 && (
            <div className="adm-empty">Hali hech kim test yechmagan.</div>
          )}

          <div className="adm-list">
            {list.map((x) => qator(x))}
            {/* O'z qatorim hali yuklanmagan qismda bo'lsa — ro'yxat oxirida */}
            {!loading && !menRoyxatda && men && qator(men, true)}
          </div>
          {keyingi && (
            <button type="button" className="adm-btn sec rt-yana" onClick={yana} disabled={band}>
              {band ? 'Yuklanmoqda…' : `Yana ko‘rsatish (${(jami ?? 0) - list.length} kishi)`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
