import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { HandFist, Play, Frown, Meh, Trophy, House, Smile, LogOut } from 'lucide-react';
import { oktagon, mediaUrl, OKTAGON_EMOJILAR, type OktagonJang as Jang, type OktagonSavol } from '../../api';
import PastkiOyna from '../../components/PastkiOyna';
import OrqagaTugma from '../../components/OrqagaTugma';
import { useOrqaga } from '../../orqaga';
import { mobilIlova } from '../../native';
import { QIDIRUV_BELGISI } from './Oktagon';
import { MEDAL, NATIJA_MATN, harf, ballMatn, tilda } from './umumiy';
import { jangniEsla, useEscOrqaga } from './SaytQobiq';
import '../../ilova-ekran.css';
import '../../oktagon.css';

/**
 * Oktagon jangi: "vs" sanog'i → 10 ta savol → natija.
 * Raqibning holati (nechta javob bergani, jang tugadimi) soniyada bir so'raladi.
 * To'g'ri javobni server aytadi — savollar to'g'ri javobsiz keladi.
 * Saytda (2026-12-12) ham shu ekran, yon menyusiz — diqqat jangda: tepada "Jangdan chiqish" tugmasi, F1–F5
 * bilan javob berish (test oynasidagi kabi), Esc — chiqish yoki oynani yopish.
 */
const VS_SONIYA = 4;
const YANGI_JANG_SONIYA = 4;

export default function OktagonJangSahifa() {
  const { id } = useParams();
  // key — "Qasos olish" yangi jangga o'tganda holat toza boshlansin
  return <OktagonJang key={id} id={Number(id)} />;
}

type Tanlov = { v: number; togri?: boolean; togriVariant?: number | null };

function OktagonJang({ id }: { id: number }) {
  const nav = useNavigate();
  const loc = useLocation();
  // Orqaga — qayerdan kelgan bo'lsa o'sha joyga (Bellashuv yoki "Mening janglarim"), tarix bo'yicha.
  // 2026-11-30 xato: avval nav('/oktagon') tarixga yangi yozuv qo'shardi — Bellashuv'da "orqaga" bosilsa
  // yana jang/janglarim ochilib, chiqib bo'lmasdi (@Hisobchi: "orqaga qaytib chiqib ketib bo'lmayapti")
  const orqaga = useOrqaga('/oktagon');
  const oktagondan = (loc.state as { oktagondan?: boolean } | null)?.oktagondan === true;
  const yangiJangga = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (oktagondan && idx > 0) {
      try { sessionStorage.setItem(QIDIRUV_BELGISI, '1'); } catch { /* yo'q */ }
      nav(-1);
    } else nav('/oktagon', { replace: true, state: { qidir: true } });
  };
  const [jang, setJang] = useState<Jang | null>(null);
  const [savollar, setSavollar] = useState<OktagonSavol[]>([]);
  const [bosqich, setBosqich] = useState<'yuklanmoqda' | 'vs' | 'jang' | 'natija'>('yuklanmoqda');
  const [vs, setVs] = useState(VS_SONIYA);
  const [idx, setIdx] = useState(0);
  const [tanlov, setTanlov] = useState<Tanlov | null>(null);
  const [chiqishOyna, setChiqishOyna] = useState(false);
  const [korish, setKorish] = useState<{ n: number; men: boolean } | null>(null);
  const [yangiJang, setYangiJang] = useState(YANGI_JANG_SONIYA);
  const [xato, setXato] = useState('');
  // Emoji: panel, ekrandagi pufaklar va allaqachon ko'rsatilganlar (server raqami n)
  const [emojiPanel, setEmojiPanel] = useState(false);
  const [pufaklar, setPufaklar] = useState<{ k: string; men: boolean; e: string }[]>([]);
  const korilgan = useRef(new Set<number>());
  const oxirgiEmoji = useRef(0);
  // Odam bilan qasos: yoq | men (men so'radim) | raqib (raqib so'radi)
  const [qasosHolat, setQasosHolat] = useState<'yoq' | 'men' | 'raqib'>('yoq');

  const pufakQosh = (men: boolean, e: string, k: string) => {
    setPufaklar((p) => [...p, { k, men, e }]);
    window.setTimeout(() => setPufaklar((p) => p.filter((x) => x.k !== k)), 2600);
  };
  const emojilarniOl = (j: Jang) => {
    for (const x of j.emoji || []) {
      if (korilgan.current.has(x.n)) continue;
      korilgan.current.add(x.n);
      // O'zimnikini yuborgan zahoti ko'rsatganmiz — serverdan qaytgani takrorlanmaydi
      if (!x.men) pufakQosh(false, x.e, 'r' + x.n);
    }
  };

  // Birinchi yuklash — savollar bilan. Jang davom etayotgan bo'lsa, to'xtagan joydan
  useEffect(() => {
    oktagon
      .jang(id, true)
      .then((j) => {
        setJang(j);
        setSavollar(j.savollar || []);
        if (j.holat === 'tugadi') return setBosqich('natija');
        setIdx(j.men.javoblar.length);
        setBosqich(j.men.javoblar.length ? 'jang' : 'vs');
      })
      .catch((e) => setXato(e?.message || 'Jang topilmadi'));
  }, [id]);

  // "vs" sanog'i
  useEffect(() => {
    if (bosqich !== 'vs') return;
    if (vs <= 0) {
      setBosqich('jang');
      return;
    }
    const t = setTimeout(() => setVs((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [bosqich, vs]);

  // Jang holati soniyada bir: raqibning javoblari soni, jang tugadimi
  useEffect(() => {
    if (bosqich !== 'vs' && bosqich !== 'jang') return;
    let faol = true;
    let t: number | undefined;
    const sora = () =>
      oktagon
        .jang(id)
        .then(async (j) => {
          if (!faol) return;
          emojilarniOl(j);
          if (j.holat === 'tugadi') {
            const toliq = await oktagon.jang(id, true); // endi to'g'ri javoblar bilan
            if (!faol) return;
            setJang(toliq);
            setSavollar(toliq.savollar || []);
            setBosqich('natija');
            return;
          }
          // O'zimning javoblarim hisobini lokal holatdan olamiz (server bir soniya kechikishi mumkin)
          setJang((eski) => (eski && eski.men.javoblar.length > j.men.javoblar.length ? { ...j, men: eski.men } : j));
          t = window.setTimeout(sora, 1000);
        })
        .catch(() => {
          if (faol) t = window.setTimeout(sora, 2000);
        });
    t = window.setTimeout(sora, 1000);
    return () => {
      faol = false;
      clearTimeout(t);
    };
  }, [bosqich, id]);

  // Telefonning "orqaga" tugmasi jang paytida — avval so'raymiz (chiqish −2 ball)
  const jangda = bosqich === 'vs' || bosqich === 'jang';
  const oynaOchiq = useRef(false);
  oynaOchiq.current = chiqishOyna || !!korish;
  const panelOchiq = useRef(false);
  panelOchiq.current = emojiPanel;
  useEffect(() => {
    if (!jangda) return;
    const orqaga = (e: Event) => {
      if (oynaOchiq.current) return; // ochiq oyna o'zi yopiladi
      e.preventDefault();
      if (panelOchiq.current) setEmojiPanel(false);
      else setChiqishOyna(true);
    };
    window.addEventListener('ilova:orqaga', orqaga);
    return () => window.removeEventListener('ilova:orqaga', orqaga);
  }, [jangda]);

  useEscOrqaga();
  // Sayt: jangdan brauzer tugmasi bilan chiqib qolsa, Bellashuv sahifasidan qaytish mumkin (jang tugagach unutiladi)
  useEffect(() => {
    if (jangda) jangniEsla(id);
    else if (bosqich === 'natija') jangniEsla(null);
  }, [jangda, bosqich, id]);

  // Sayt: F1–F5 (yoki 1–5) — variantni tanlash. Har renderda eng so'nggi holat ref orqali o'qiladi
  const tugmaRef = useRef<(n: number) => boolean>(() => false);
  useEffect(() => {
    if (mobilIlova() || bosqich !== 'jang') return;
    const bosildi = (e: KeyboardEvent) => {
      const m = /^(?:F)?([1-9])$/.exec(e.key);
      if (!m || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      if (tugmaRef.current(Number(m[1]))) e.preventDefault();
    };
    window.addEventListener('keydown', bosildi);
    return () => window.removeEventListener('keydown', bosildi);
  }, [bosqich]);

  // Odam bilan jang natijasi: raqib qasos so'radimi / yangi jang tayyormi — so'rab turamiz
  const botJangi = jang?.raqib.bot;
  useEffect(() => {
    if (bosqich !== 'natija' || botJangi !== false) return;
    let faol = true;
    let t: number | undefined;
    const sora = () =>
      oktagon.qasosHolat(id).then(
        (r) => {
          if (!faol) return;
          if (r.holat === 'tayyor' && r.jangId) return nav(`/oktagon/jang/${r.jangId}`, { replace: true, state: loc.state });
          setQasosHolat(r.holat === 'tayyor' ? 'yoq' : r.holat);
          t = window.setTimeout(sora, 1500);
        },
        () => { if (faol) t = window.setTimeout(sora, 3000); }
      );
    sora();
    return () => {
      faol = false;
      clearTimeout(t);
    };
  }, [bosqich, id, botJangi, nav]);

  // Natijadagi "Yangi jang" — 4 soniyadan keyin ochiladi
  useEffect(() => {
    if (bosqich !== 'natija' || yangiJang <= 0) return;
    const t = setTimeout(() => setYangiJang((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [bosqich, yangiJang]);

  const javobBer = async (v: number) => {
    if (tanlov || !jang) return;
    const i = idx;
    setTanlov({ v });
    try {
      const r = await oktagon.javob(id, i, v);
      if (r.tugadi) return; // jang vaqti tugagan — holat so'rovi natijaga o'tkazadi
      setTanlov({ v, togri: !!r.togri, togriVariant: r.togriVariant ?? null });
      setJang((j) =>
        j && { ...j, men: { ...j.men, javoblar: [...j.men.javoblar, { i, togri: !!r.togri, v }], togri: j.men.togri + (r.togri ? 1 : 0) } }
      );
      window.setTimeout(() => {
        setTanlov(null);
        setIdx(i + 1);
      }, 900);
    } catch (e: any) {
      setTanlov(null);
      // Tartib mos emas (masalan, ikkinchi qurilmada javob berilgan) — serverdagi joydan davom
      if (e?.status === 409) oktagon.jang(id).then((j) => setIdx(j.men.javoblar.length)).catch(() => {});
      else setXato('Aloqa yo‘q — javobni qayta bosing');
    }
  };

  const chiqish = async () => {
    try {
      await oktagon.chiqish(id);
    } catch { /* aloqa yo'q — jang vaqti tugagach baribir yakunlanadi */ }
    jangniEsla(null);
    orqaga();
  };

  const qasos = async () => {
    setXato('');
    // So'rab qo'yganman va raqib hali javob bermadi — qayta bosish bekor qiladi
    if (qasosHolat === 'men') {
      setQasosHolat('yoq');
      oktagon.qasosBekor(id).catch(() => {});
      return;
    }
    try {
      const r = await oktagon.qasos(id);
      if (r.jangId) return nav(`/oktagon/jang/${r.jangId}`, { replace: true, state: loc.state });
      setQasosHolat('men'); // odam bilan — raqib rozi bo'lishini kutamiz
    } catch (e: any) {
      setQasosHolat('yoq');
      setXato(e?.message || 'Qayta urinib ko‘ring');
    }
  };

  const emojiYubor = (e: string) => {
    setEmojiPanel(false);
    if (Date.now() - oxirgiEmoji.current < 1500) return; // server ham 1.5 soniyada bitta qabul qiladi
    oxirgiEmoji.current = Date.now();
    pufakQosh(true, e, 'm' + Date.now());
    oktagon.emoji(id, e).catch(() => {});
  };

  // Saytda jang paytida telefonning "orqaga" tugmasi yo'q — chiqish tugmasi ekranda turadi
  const saytda = !mobilIlova();
  const chiqishTugma = saytda && (
    <button type="button" className="ok-chiq" onClick={() => setChiqishOyna(true)}><LogOut size={16} aria-hidden="true" /> Jangdan chiqish</button>
  );
  // Saytda "Bosh sahifa" emas, qaysi sahifaga qaytishi yoziladi (ilovada — "Orqaga")
  const orqagaYozuv = saytda ? 'Bellashuv' : undefined;
  tugmaRef.current = () => false;

  if (!jang) {
    return (
      <div className="ie ok-ekran">
        <div className="ok-top">
          <OrqagaTugma className={saytda ? 'ok-qoida' : undefined} onClick={orqaga} yozuv={orqagaYozuv} />
        </div>
        <div className="ok-kut">{xato || 'Yuklanmoqda…'}</div>
      </div>
    );
  }

  const n = jang.savolSoni;
  const menSoni = jang.men.javoblar.length;
  const raqibSoni = jang.raqib.javobSoni;

  // ---------- "vs" ----------
  if (bosqich === 'vs') {
    return (
      <div className="ok-vs ok-ekran">
        {chiqishTugma}
        <div className="ok-vs-row">
          <div className="ok-vs-pl">
            <div className="ok-vs-av g">{harf(jang.men.ism)}</div>
            <span>{jang.men.ism}</span>
          </div>
          <div className="ok-vs-txt">vs</div>
          <div className="ok-vs-pl">
            <div className="ok-vs-av r">{harf(jang.raqib.ism)}</div>
            <span>{jang.raqib.ism}</span>
            {jang.raqib.bot && <span className="ok-bot">BOT</span>}
          </div>
        </div>
        <div className="ok-vs-son">{Math.max(vs, 1)}</div>
        <div className="ok-foot">
          <button className="ok-btn yashil" onClick={() => setBosqich('jang')}>
            <Play size={22} /> Jang! {Math.max(vs, 1)}…
          </button>
        </div>
        {chiqishOyna && <ChiqishOyna onChiq={chiqish} onClose={() => setChiqishOyna(false)} />}
      </div>
    );
  }

  // ---------- Natija ----------
  if (bosqich === 'natija' && jang.natija) {
    const holat = jang.natija.holat;
    const Yuz = holat === 'galaba' ? Trophy : holat === 'durang' ? Meh : Frown;
    const katak = (javoblar: { i: number; togri: boolean }[], men: boolean) =>
      Array.from({ length: n }, (_, k) => {
        const j = javoblar.find((x) => x.i === k);
        return (
          <button key={k} className={'ok-cell ' + (!j ? 'b' : j.togri ? 't' : 'x')} onClick={() => setKorish({ n: k, men })}>
            {k + 1}
          </button>
        );
      });
    const kor = korish && savollar[korish.n];
    const menTanlagan = korish?.men ? jang.men.javoblar.find((x) => x.i === korish.n)?.v : undefined;

    return (
      <div className="ie ok-ekran ok-res">
        <div className={'ok-res-top ' + holat}>
          <div className="ok-res-tepa"><OrqagaTugma className={saytda ? 'ok-qoida' : undefined} onClick={orqaga} yozuv={orqagaYozuv} /></div>
          <div className="ok-face"><Yuz size={38} /></div>
          <div className="ok-res-title">{NATIJA_MATN[holat]}</div>
          <div className="ok-res-row">
            <div className="ok-res-pl">
              <span className="ok-ava g">{harf(jang.men.ism)}</span>
              <span>{jang.men.ism}</span>
            </div>
            <div className="ok-res-hisob">
              <span className="m">{jang.men.togri}</span>
              <span className="n">:</span>
              <span className="q">{jang.raqib.togri ?? 0}</span>
            </div>
            <div className="ok-res-pl">
              <span className="ok-ava r">{harf(jang.raqib.ism)}</span>
              <span>{jang.raqib.ism}{jang.raqib.bot ? ' (bot)' : ''}</span>
            </div>
          </div>
          <div className={'ok-pill ' + (jang.natija.ozgarish < 0 ? 'manfiy' : 'musbat')}>{ballMatn(jang.natija.ozgarish)}</div>
        </div>

        <div className="ok-res-h">Natijalar</div>
        <div className="ok-res-s">To‘g‘ri javobni ko‘rish uchun ustiga bosing</div>
        <div className="ok-grids">
          <div className="ok-cells">{katak(jang.men.javoblar, true)}</div>
          <i />
          <div className="ok-cells">{katak(jang.raqib.javoblar || [], false)}</div>
        </div>
        {xato && <div className="ok-izoh" style={{ marginTop: 16 }}>{xato}</div>}

        <div className="ok-res-foot">
          {qasosHolat === 'raqib' && <div className="ok-izoh" style={{ margin: 0, color: 'var(--ok-xato, #ff8a84)' }}>Raqib qasos olmoqchi!</div>}
          <button className={'ok-btn ' + (qasosHolat === 'men' ? 'kut' : 'qizil') + (qasosHolat === 'raqib' ? ' ok-urg' : '')} onClick={qasos}>
            <HandFist size={22} />
            {qasosHolat === 'men' ? 'Raqib javobi kutilmoqda…' : qasosHolat === 'raqib' ? 'Qasosni qabul qilish' : 'Qasos olish'}
          </button>
          <div className="qator">
            <button className="ok-btn kulrang" onClick={() => nav('/')} aria-label="Bosh sahifa"><House size={24} /></button>
            <button
              className={'ok-btn ' + (yangiJang > 0 ? 'kut' : 'yashil')}
              disabled={yangiJang > 0}
              onClick={yangiJangga}
            >
              <HandFist size={20} /> Yangi jang{yangiJang > 0 ? ` (${yangiJang})` : ''}
            </button>
          </div>
        </div>

        {kor && (
          <PastkiOyna title={`${korish!.n + 1}-savol`} onClose={() => setKorish(null)}>
            <div className="ok-ko-q">{tilda(kor)}</div>
            {kor.imageUrl && <div className="ok-ko-img"><img src={mediaUrl(kor.imageUrl)} alt="" /></div>}
            <div className="ok-opts" style={{ padding: 0 }}>
              {kor.options.map((o, k) => (
                <div key={o.id} className={'ok-opt' + (o.isCorrect ? ' ok' : o.id === menTanlagan ? ' no' : '')}>
                  <span className="ok-f">F{k + 1}</span>
                  <span>{tilda(o)}</span>
                </div>
              ))}
            </div>
          </PastkiOyna>
        )}
      </div>
    );
  }

  // ---------- Jang ----------
  const q = savollar[idx];
  tugmaRef.current = (t) => {
    const o = q && idx < n ? q.options[t - 1] : undefined;
    if (!o || tanlov || chiqishOyna) return !!o; // F1 yordam, F3 qidiruv oynasi jang ustiga chiqmasin
    javobBer(o.id);
    return true;
  };
  return (
    <div className="ie ok-ekran">
      <div className="ok-bhead">
        {chiqishTugma}
        <div className="ok-bplayers">
          <div className="ok-pl">
            <span className="ok-ava g">{harf(jang.men.ism)}</span>
            <div>
              <div className="ok-pl-ism">{jang.men.ism}</div>
              <div className="ok-pl-dar">{MEDAL[jang.men.daraja]} {jang.men.daraja}</div>
            </div>
          </div>
          <div className="ok-hisob">
            <span>{menSoni}</span>
            <HandFist size={24} />
            <span>{raqibSoni}</span>
          </div>
          <div className="ok-pl ong">
            <span className="ok-ava r">{harf(jang.raqib.ism)}</span>
            <div>
              <div className="ok-pl-ism">{jang.raqib.ism}</div>
              <div className="ok-pl-dar">{jang.raqib.bot ? 'BOT' : jang.raqib.daraja} {MEDAL[jang.raqib.daraja]}</div>
            </div>
          </div>
        </div>
        <div className="ok-bars">
          <div className="ok-bar chap"><i style={{ width: `${(menSoni / n) * 100}%` }} /></div>
          <div className="ok-bar ong"><i style={{ width: `${(raqibSoni / n) * 100}%` }} /></div>
        </div>
      </div>

      {q && idx < n ? (
        <>
          <div className="ok-q">{tilda(q)}</div>
          {q.imageUrl && <div className="ok-img"><img src={mediaUrl(q.imageUrl)} alt="" /></div>}
          <div className="ok-opts">
            {q.options.map((o, k) => {
              let cls = '';
              if (tanlov?.togri !== undefined) {
                if (o.id === tanlov.togriVariant) cls = ' ok';
                else if (o.id === tanlov.v && !tanlov.togri) cls = ' no';
              }
              return (
                <button key={o.id} className={'ok-opt' + cls} disabled={!!tanlov} onClick={() => javobBer(o.id)}>
                  <span className="ok-f">F{k + 1}</span>
                  <span>{tilda(o)}</span>
                </button>
              );
            })}
          </div>
          {xato && <div className="ok-izoh">{xato}</div>}
        </>
      ) : (
        <div className="ok-kut">
          <b>Barakalla, siz tugatdingiz!</b>
          Raqib javob bermoqda… {raqibSoni}/{n}
        </div>
      )}

      {/* Emoji: o'zimniki chapda (avatarim ostida), raqibniki o'ngda */}
      {pufaklar.map((p) => (
        <span key={p.k} className={'ok-pufak ' + (p.men ? 'chap' : 'ong')}>{p.e}</span>
      ))}
      {emojiPanel && (
        <div className="ok-emoji-panel">
          {OKTAGON_EMOJILAR.map((e) => (
            <button key={e} onClick={() => emojiYubor(e)}>{e}</button>
          ))}
        </div>
      )}
      <button className="ok-emoji-btn" onClick={() => setEmojiPanel((x) => !x)} aria-label="Emoji"><Smile size={28} /></button>

      {chiqishOyna && <ChiqishOyna onChiq={chiqish} onClose={() => setChiqishOyna(false)} />}
    </div>
  );
}

function ChiqishOyna({ onChiq, onClose }: { onChiq: () => void; onClose: () => void }) {
  return (
    <PastkiOyna title="Jangdan chiqasizmi?" subtitle="O‘yinni tugatmasdan chiqsangiz −2 ball" onClose={onClose}>
      <div style={{ display: 'grid', gap: 12 }}>
        <button className="ok-btn yashil" onClick={onClose}>Davom etish</button>
        <button className="ok-btn qizil" onClick={onChiq}>Chiqish</button>
      </div>
    </PastkiOyna>
  );
}
