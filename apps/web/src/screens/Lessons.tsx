import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOrqaga, orqagaYozuvi } from '../orqaga';
import OrqagaTugma from '../components/OrqagaTugma';
import { Menu, ChevronLeft, Play, Video, Clock, Lock, RotateCcw } from 'lucide-react';

import { api, lessonVideoUrl, lessonPosterUrl, canManageQuestions, hasAdmin, tarifniYangila, type Lesson } from '../api';
import { tarifTaklif, useTarif, IMKONIYAT_DARAJA, NAMUNA_SONIYA } from '../tarif/holat';
import '../tarif/tarif.css';
import { NAZARIY, TOIFALAR, TOIFA_IZOH, hajm, sana } from '../lessons';
import ToifaKodlari from '../toifa/ToifaKodlari';
import AppSidebar from '../components/AppSidebar';
import { mobilIlova } from '../native';
import { useXavfsizEkran } from '../ilova/xavfsizEkran';
import '../dashboard.css';

/** Bo'sh qiymat — "Hammasi", ya'ni barcha toifadagi darslar bir sahifada. */
const HAMMASI = '';

/**
 * Amaliy mashg'ulotlar — toifa (A, B, C, E...) bo'yicha video darsliklar.
 * Boshida hamma dars bitta to'rda ko'rinadi (toifa tartibida); chip esa filtr.
 * Foydalanuvchi faqat ko'radi; joylash /amaliy/boshqaruv da (admin).
 * nazariy — O'rganish → "Video darsliklar" (/video-darsliklar, 2026-12-10, @Hisobchi: "«Video darsliklar» alohida
 * papka qilib turamiz"): admin "Nazariy" toifasida joylagan videolar; toifa chiplari yo'q. Tarif — avtodromdagidek.
 */
export default function Lessons({ nazariy }: { nazariy?: boolean }) {
  const nav = useNavigate();
  const orqaga = useOrqaga();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Lesson[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [toifa, setToifa] = useState<string>(HAMMASI);
  const [ochilgan, setOchilgan] = useState<number | null>(null); // qaysi video ijro etilyapti
  // Dars videosi ochiq turganda ekran yozuvi va skrinshot taqiqlanadi (2026-12-03)
  useXavfsizEkran(ochilgan !== null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  // Ilovada admin paneli yo'q — "Video joylash" tugmasi ham ko'rinmaydi
  const admin = !mobilIlova() && (canManageQuestions() || hasAdmin());
  // Avtodrom amaliy mashg'ulotlari — Premium tarifda. 2026-11-30 (@Hisobchi: "oddiy tarifda berk bo'lishi
  // kerak, 30 sekund ko'rsatib keyin tarif sotib olishni taklif qilsak"; 2026-12-01 — "20 sekunda bepul"):
  // Premium bo'lmaganlarga server har darsning 20 soniyalik namunasini beradi; tugagach — tarif taklifi.
  const tarif = useTarif();
  const premium = tarif.daraja >= IMKONIYAT_DARAJA.avtodrom;
  useEffect(() => { tarifniYangila(); }, []);
  // Namunasi tugagan dars (ustida tarif taklifi) va "Qayta ko'rish" uchun video kaliti
  const [tugadi, setTugadi] = useState<number | null>(null);
  const [qayta, setQayta] = useState(0);

  useEffect(() => {
    // Hamma darsni bir marta olamiz va toifani brauzerda filtrlaymiz —
    // har chip bosilganda serverga qayta bormaymiz.
    api.lessons(nazariy ? NAZARIY : '')
      .then((r: any) => {
        // Eski server toifasiz so'rovga nazariy darslarni ham qaytaradi — avtodrom ro'yxatiga kirmasin
        setList((r?.list || []).filter((l: Lesson) => (l.category === NAZARIY) === !!nazariy));
        setCounts(r?.counts || {});
      })
      .catch((e: any) => setErr(e?.message || 'Darslarni yuklab bo‘lmadi'))
      .finally(() => setLoading(false));
  }, []);

  const korinadigan = useMemo(() => {
    const tanlangan = toifa === HAMMASI ? list : list.filter((l) => l.category === toifa);
    // Bir toifadagi darslar yonma-yon tursin — to'r bitta bo'lgani uchun
    // kartochkalar qatorni to'ldirib, keyin pastga o'tadi.
    const tartib = (k: string) => {
      const i = (TOIFALAR as readonly string[]).indexOf(k);
      return i < 0 ? TOIFALAR.length : i;
    };
    return [...tanlangan].sort((a, b) => tartib(a.category) - tartib(b.category));
  }, [list, toifa]);

  // Bo'sh toifalar ham ko'rsatiladi (0 bilan) — talaba o'z toifasini topa olsin
  const chiplar = nazariy ? [] : TOIFALAR.filter((t) => t !== NAZARIY && (counts[t] || t === toifa));

  const karta = (l: Lesson) => {
    return (
    <article className="am-card" key={l.id}>
      {ochilgan === l.id ? (
        <div className="am-video-joy">
          <video
            key={qayta}
            className="am-video"
            src={lessonVideoUrl(l.id)}
            controls
            // Brauzer menyusidagi "Yuklab olish" bandi ko'rinmaydi
            controlsList="nodownload"
            // O'ng tugmadagi "Videoni saqlash" ham yopiq
            onContextMenu={(e) => e.preventDefault()}
            autoPlay
            playsInline
            preload="metadata"
            // Namuna: 20 soniyadan keyin to'xtaydi (server baribir faqat shuncha beradi)
            onTimeUpdate={(e) => {
              if (!premium && e.currentTarget.currentTime >= NAMUNA_SONIYA) { e.currentTarget.pause(); setTugadi(l.id); }
            }}
            // Daraja tizimi: dars oxirigacha ko'rildi — +10 ball (har dars uchun bir marta; namunaga berilmaydi)
            onEnded={() => (premium ? api.ballVideo(l.id).catch(() => {}) : setTugadi(l.id))}
          />
          {!premium && tugadi === l.id && (
            <div className="am-namuna-tugadi" role="dialog" aria-label="Namuna tugadi">
              <Lock aria-hidden="true" />
              <b>{NAMUNA_SONIYA} soniyalik namuna tugadi</b>
              <span>Davomini ko‘rish uchun Premium tarifini oling</span>
              <button type="button" className="am-nt-tarif" onClick={() => tarifTaklif('avtodrom')}>Tariflarni ko‘rish</button>
              <button type="button" className="am-nt-qayta" onClick={() => { setTugadi(null); setQayta((n) => n + 1); }}>
                <RotateCcw aria-hidden="true" /> Qayta ko‘rish
              </button>
            </div>
          )}
        </div>
      ) : (
        <button className="am-poster" onClick={() => { setTugadi(null); setOchilgan(l.id); }} aria-label={l.title + (premium ? ' — ko‘rish' : ` — ${NAMUNA_SONIYA} soniyalik namuna`)}>
          {/* Muqova — kichik rasm; video faqat bosilganda yuklanadi (4K asl faylning kadri sekin ochilardi) */}
          <img className="am-poster-v" src={lessonPosterUrl(l.id)} alt="" loading="lazy" decoding="async"
            onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden'; }} />
          <span className="am-play"><Play size={26} fill="currentColor" /></span>
          {!nazariy && <span className="am-badge"><ToifaKodlari matn={l.category} /></span>}
          {!premium && <span className="tf-qulf am-qulf am-namuna">{NAMUNA_SONIYA} soniya namuna</span>}
        </button>
      )}
      <div className="am-body">
        <h3 className="am-title">{l.title}</h3>
        {l.description && <p className="am-desc">{l.description}</p>}
        <div className="am-meta">
          <span><Clock size={13} /> {sana(l.createdAt)}</span>
          {l.sizeBytes > 0 && <span>{hajm(l.sizeBytes)}</span>}
        </div>
      </div>
    </article>
    );
  };

  return (
    <div className="db">
      <AppSidebar active="/amaliy" open={open} onClose={() => setOpen(false)} />
      <div className="db-main">
        <header className="db-top">
          <button className="db-burger" onClick={() => setOpen(true)}><Menu size={22} /></button>
          <OrqagaTugma className="adm-back" onClick={orqaga} />
        </header>

        <div className="db-content">
          {err && <div className="adm-err">{err}</div>}

          <div className="adm-head">
            <div className="adm-head-l">
              <span className="am-ic"><Video size={20} /></span>
              <h1 className="adm-title">{nazariy ? 'Video darsliklar' : 'Amaliy mashg‘ulotlar'}</h1>
            </div>
            {admin && (
              <div className="adm-head-btns">
                <button className="adm-btn sec" onClick={() => nav('/amaliy/boshqaruv')}>
                  Video joylash
                </button>
              </div>
            )}
          </div>

          {nazariy ? (
            <p className="xt-lead">Yo‘l harakati qoidalari mavzulari bo‘yicha <b>nazariy video darsliklar</b>.</p>
          ) : (
            <p className="xt-lead">
              Barcha toifalar uchun tayyorlangan <b>video darsliklar</b> — toifalar bo‘yicha
              tartiblangan. Bitta toifani ko‘rish uchun uni tanlang.
            </p>
          )}

          {!nazariy && <div className="am-tabs">
            <button
              className={'am-tab' + (toifa === HAMMASI ? ' on' : '')}
              onClick={() => { setToifa(HAMMASI); setOchilgan(null); }}
            >
              <b>Hammasi</b>
              <span>Barcha toifalar</span>
              <i>{list.length}</i>
            </button>
            {chiplar.map((t) => (
              <button
                key={t}
                className={'am-tab' + (toifa === t ? ' on' : '')}
                onClick={() => { setToifa(t); setOchilgan(null); }}
              >
                <b><ToifaKodlari matn={t} /></b>
                <span>{TOIFA_IZOH[t] || t}</span>
                <i>{counts[t] || 0}</i>
              </button>
            ))}
          </div>}

          {loading && <div className="adm-empty">Yuklanmoqda…</div>}

          {!loading && list.length === 0 && (
            <div className="adm-empty">
              {nazariy ? 'Video darsliklar tez orada joylanadi.' : 'Hozircha video dars joylanmagan.'}
              {admin && <> Birinchisini <b onClick={() => nav('/amaliy/boshqaruv')} className="am-link">shu yerda</b> qo‘shing{nazariy ? ' («Nazariy» toifasini tanlang)' : ''}.</>}
            </div>
          )}

          {!loading && list.length > 0 && korinadigan.length === 0 && (
            <div className="adm-empty">«{toifa}» toifasi uchun hali dars yo‘q. «Hammasi»ni tanlang.</div>
          )}

          <div className="am-grid">{korinadigan.map(karta)}</div>
        </div>
      </div>
    </div>
  );
}
