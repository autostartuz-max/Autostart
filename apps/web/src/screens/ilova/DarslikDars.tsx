import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Menu, Lock, ListChecks, ChevronRight, CheckCircle2, ArrowLeft, Bookmark, BookmarkCheck } from 'lucide-react';
import { useOrqaga } from '../../orqaga';
import { mobilIlova } from '../../native';
import OrqagaTugma from '../../components/OrqagaTugma';
import AppSidebar from '../../components/AppSidebar';
import { api, tarifniYangila, type DarslikDars as Dars } from '../../api';
import DarslikBloklar from '../../darslik/DarslikBloklar';
import { oqildiDeb, saralashniAlmashtir, useOqilgan, useSaralangan } from '../../darslik/oqilgan';
import '../../dashboard.css';
import '../../darslik/darslik.css';

/**
 * Darslik: bitta dars (2026-12-04). Matn bloklari (DarslikBloklar), oxirida — shu mavzu bo'yicha test (savollar
 * bankidagi mavzu, bepul) va keyingi dars. Tarifi yetmasa — dastlabki bloklar namuna sifatida, so'ng tarif taklifi.
 * Sahifa oxiri ko'rinsa — dars "o'qildi" (ro'yxatda ✓).
 * 2026-12-10: "Saralash" (☆) — dars Darslikdagi "Saralangan" bo'limiga tushadi; qidiruvdan ochilsa (?q=, ?blok=)
 * topilgan so'zlar belgilanadi va sahifa o'sha joyga suriladi.
 */
export default function DarslikDars() {
  const { id } = useParams();
  const nav = useNavigate();
  const ilovaOrqaga = useOrqaga('/darslik');
  // Saytda (2026-12-10): ro'yxatdan kelingan bo'lsa — o'sha holatiga (qidiruv ?q=, "Saralangan" ?b=) qaytadi;
  // "Keyingi dars" tarixni almashtiradi (replace), shuning uchun bir qadam orqa — doim ro'yxat. Tarix yo'q — ro'yxat boshi.
  const orqaga = mobilIlova()
    ? ilovaOrqaga
    : () => (((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0 ? nav(-1) : nav('/darslik'));
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<Dars | null>(null);
  const [err, setErr] = useState('');
  const kontent = useRef<HTMLDivElement>(null);
  const oxiri = useRef<HTMLDivElement>(null);
  const oqilgan = useOqilgan();
  const saralangan = useSaralangan();
  const [sp] = useSearchParams();
  const qidiruv = sp.get('q') || '';
  const blok = sp.get('blok');
  const sozlar = useMemo(() => qidiruv.split(/\s+/).filter((x) => x.length >= 2), [qidiruv]);

  useEffect(() => {
    tarifniYangila();
    setD(null);
    setErr('');
    kontent.current?.scrollTo({ top: 0 });
    api.darslikDars(Number(id)).then(setD).catch((e: any) => setErr(e?.message || 'Dars topilmadi'));
  }, [id]);

  // Dars oxiri 1,2 soniya ko'rinib tursa — o'qildi (qisqa darsda darrov, uzunida oxirigacha o'qilganda)
  useEffect(() => {
    const el = oxiri.current;
    if (!d || d.qulf || !el || typeof IntersectionObserver === 'undefined') return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(([e]) => {
      clearTimeout(t);
      if (e?.isIntersecting) t = setTimeout(() => oqildiDeb(d.id), 1200);
    });
    io.observe(el);
    return () => { clearTimeout(t); io.disconnect(); };
  }, [d]);

  // Qidiruvdan: topilgan blokka surish va bir zum ajratib ko'rsatish
  useEffect(() => {
    if (!d || blok == null) return;
    const t = setTimeout(() => {
      const el = kontent.current?.querySelector<HTMLElement>(`[data-blok="${CSS.escape(blok)}"]`);
      if (!el) return;
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el.classList.add('dk-blok-topildi');
      setTimeout(() => el.classList.remove('dk-blok-topildi'), 2600);
    }, 120);
    return () => clearTimeout(t);
  }, [d, blok]);

  const testgaOt = () => d?.mavzu && nav(`/test?mode=topic&topicId=${d.mavzu.id}&shuffle=0`);
  const saralanganmi = !!d && saralangan.has(d.id);

  return (
    <div className="db">
      <AppSidebar active="/darslik" open={open} onClose={() => setOpen(false)} />
      <div className="db-main">
        <header className="db-top">
          <button className="db-burger" onClick={() => setOpen(true)} aria-label="Menyu"><Menu size={22} /></button>
          <OrqagaTugma className="adm-back" onClick={orqaga} yozuv={mobilIlova() ? undefined : 'Darslik'} />
        </header>
        <div className="db-content" ref={kontent}>
          {err && <div className="adm-err">{err}</div>}
          {!d && !err && <div className="adm-empty">Yuklanmoqda…</div>}
          {d && (
            <article className="dk-dars">
              <div className="dk-dars-bosh">
                <div className="dk-bob-nom">{d.bob.nom}</div>
                <button type="button" className={'dk-saralash' + (saralanganmi ? ' on' : '')} aria-pressed={saralanganmi}
                  onClick={() => saralashniAlmashtir(d.id)}>
                  {saralanganmi ? <BookmarkCheck size={17} aria-hidden="true" /> : <Bookmark size={17} aria-hidden="true" />}
                  {saralanganmi ? 'Saralangan' : 'Saralash'}
                </button>
              </div>
              <h1 className="dk-nom">{d.nom}</h1>
              {d.tavsif && <p className="dk-tavsif">{d.tavsif}</p>}

              {d.qulf ? (
                <>
                  {d.bloklar.length > 0 && (
                    <div className="dk-namuna"><DarslikBloklar bloklar={d.bloklar} belgilar={d.belgilar} sozlar={sozlar} /></div>
                  )}
                  <div className="sd-qulf-karta dk-qulf-karta">
                    <Lock size={22} aria-hidden="true" />
                    <p>Darsning davomi <b>{d.tarif}</b> tarifida ochiladi</p>
                    <button type="button" className="adm-btn primary" onClick={() => nav('/tariflar')}>Tariflarni ko‘rish</button>
                  </div>
                </>
              ) : (
                <>
                  {d.bloklar.length === 0
                    ? <div className="adm-empty">Dars matni tez orada qo‘shiladi.</div>
                    : <DarslikBloklar bloklar={d.bloklar} belgilar={d.belgilar} sozlar={sozlar} />}
                  <div ref={oxiri} />
                  {oqilgan.has(d.id) && (
                    <div className="dk-oqildi-belgi" style={{ marginTop: 22 }}><CheckCircle2 size={17} /> Dars o‘qildi</div>
                  )}
                </>
              )}

              <div className="dk-oxiri">
                {d.mavzu && !d.qulf && (
                  <button type="button" className="dk-tugma asosiy" onClick={testgaOt}>
                    <ListChecks size={22} />
                    <span>Mavzu bo‘yicha test<small>{d.mavzu.nom}</small></span>
                    <ChevronRight size={20} />
                  </button>
                )}
                {d.keyingi ? (
                  <button type="button" className="dk-tugma" onClick={() => nav('/darslik/' + d.keyingi!.id, { replace: true })}>
                    <span>Keyingi dars<small>{d.keyingi.nom}</small></span>
                    <ChevronRight size={20} />
                  </button>
                ) : (
                  <button type="button" className="dk-tugma" onClick={orqaga}>
                    <ArrowLeft size={20} />
                    <span>Darslar ro‘yxatiga qaytish</span>
                  </button>
                )}
              </div>
            </article>
          )}
        </div>
      </div>
    </div>
  );
}
