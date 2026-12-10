import { useEffect, useState } from 'react';
import { useOrqaga, orqagaYozuvi } from '../orqaga';
import OrqagaTugma from '../components/OrqagaTugma';
import {
  ChevronLeft, Menu, ClipboardList,
  CircleCheck, CircleX, PieChart, CircleHelp, FileText, MessageSquare,
  User, Phone, Mail, CalendarDays, CalendarCheck, Bookmark, Trash2, TriangleAlert, MapPin, Pencil, Crown, LogOut,
  ChevronRight, X,
} from 'lucide-react';
import { api, clearToken, hisobdanChiqish, ROLE_LABEL, type Role } from '../api';
import AppSidebar from '../components/AppSidebar';
import TilMavzuTugmalari from '../components/TilMavzuTugmalari';
import PastkiOyna from '../components/PastkiOyna';
import { mobilIlova } from '../native';
import ImtihonSanasi, { qolganKun, sanaKaliti, sanaNuqtali } from '../components/ImtihonSanasi';
import ToifaTanlash from '../toifa/ToifaTanlash';
import { ToifaIkonka, toifaTop } from '../toifa/toifalar';
import HududTanlash from '../hudud/HududTanlash';
import { hududMatn } from '../hudud/hududlar';
import { Avatar } from '../ilova/avatarlar';
import AvatarTanlash from '../ilova/AvatarTanlash';
import MeningTafsilot from '../ilova/avtomaktab/MeningTafsilot';
import Guvohnoma from '../ilova/guvohnoma/Guvohnoma';
import { sanaMatn, useTarif } from '../tarif/holat';
import { useNavigate } from 'react-router-dom';
import '../dashboard.css';

const roleOf = (r?: string): Role => (r === 'owner' || r === 'admin' ? r : 'user');

/*
 * Akkauntni o'chirish tugmasi ilovadan olib tashlandi (2026-11-23, foydalanuvchi talabi). DIQQAT: Play
 * Market va App Store ilova ichida akkauntni o'chirish imkonini TALAB qiladi — do'konga yuklashdan oldin
 * true qiling (kod va server DELETE /me tayyor).
 */
const AKKAUNT_OCHIRISH = false;

/**
 * Odam shaklidagi avatar (2026-12-01, @Hisobchi: "«o'rganish» ikonkasi bo'lib qolyapti, uni o'rniga odam
 * shaklidagi avatar qo'yilsa"): yashil doira, ichida bosh va yelkalar. Rol yonidagi yorliqda ko'rinadi.
 */
function OdamAvatar() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="pf-av-fon" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6ee69a" />
          <stop offset="1" stopColor="#11924f" />
        </linearGradient>
        <clipPath id="pf-av-doira"><circle cx="32" cy="32" r="32" /></clipPath>
      </defs>
      <circle cx="32" cy="32" r="32" fill="url(#pf-av-fon)" />
      <g clipPath="url(#pf-av-doira)">
        <path d="M8 66c0-14 10.7-24 24-24s24 10 24 24z" fill="#ffffff" opacity=".96" />
        <circle cx="32" cy="25" r="12" fill="#ffffff" />
      </g>
    </svg>
  );
}
const sana = (s?: string | null) => {
  if (!s) return '—';
  try { return new Date(s).toLocaleDateString('uz-UZ'); } catch { return '—'; }
};
const sanaVaqt = (s?: string | null) => {
  if (!s) return '—';
  try { return new Date(s).toLocaleString('uz-UZ'); } catch { return '—'; }
};

export default function Profile() {
  const orqaga = useOrqaga();
  const [open, setOpen] = useState(false);
  const [me, setMe] = useState<any>(null);
  // Akkauntni o'chirish (App Store/Play Market talabi) — ikki bosqichli tasdiq
  const [ochirish, setOchirish] = useState(false);
  const [parol, setParol] = useState('');
  const [ochirXato, setOchirXato] = useState('');
  const [ochirilmoqda, setOchirilmoqda] = useState(false);
  // Ilova: hisobdan chiqish (ikki bosqichli — tasodifan bosilmasin)
  const [chiqishSorov, setChiqishSorov] = useState(false);
  // Ilova: tepadagi chiqish ikonkasi — tasdiq oynasi (2026-12-10, rasm bo'yicha)
  const [chiqishOyna, setChiqishOyna] = useState(false);
  const [chiqilmoqda, setChiqilmoqda] = useState(false);
  const chiqish = async () => {
    setChiqilmoqda(true);
    await hisobdanChiqish();
    // Butun holat tozalansin — ilova boshidan, kirish oynasi bilan ochiladi
    window.location.replace('/');
  };
  // Toifa, imtihon sanasi va hudud — foydalanuvchi o'zi tanlaydi (2026-11)
  const [oyna, setOyna] = useState<'' | 'sana' | 'toifa' | 'hudud' | 'avatar'>('');
  // Ilova: tafsilot (tayyorlik, guruh) yuklanmasa — avvalgi "Faollik" ko'rsatkichlari
  const [tafsilotXato, setTafsilotXato] = useState(false);
  const tarif = useTarif();
  const nav = useNavigate();
  // Ilova (2026-12-10, @Hisobchi): "Hisob ma'lumotlari" — tepadagi ✎ ikonkasi bosilganda ko'rinadi; tarif —
  // "Mening sahifam" yozuvidan keyin; til, ko'rinish, tahrirlash va chiqish — tepada ikonkalar. Saytda sahifa avvalgidek.
  const ilova = mobilIlova();
  const [tahrir, setTahrir] = useState(false);
  const saqla = async (data: Record<string, unknown>) => {
    const r = await api.updateMe(data);
    setMe((m: any) => (m ? { ...m, user: { ...m.user, ...(r?.user || data) } } : m));
    api.me().then(setMe).catch(() => {});
  };

  useEffect(() => {
    api.me().then(setMe).catch(() => {});
  }, []);

  // Alifbo va rolni foydalanuvchi o'zgartira olmaydi (Owner admin panelidan qo'yadi).
  // Toifa, imtihon sanasi va hududni o'zi tanlaydi (pastdagi oynalar).
  async function akkauntniOchir() {
    setOchirXato('');
    setOchirilmoqda(true);
    try {
      await api.deleteMe(parol);
      clearToken();
      // Butun holat tozalansin — sahifani qaytadan ochamiz
      window.location.href = '/';
    } catch (e: any) {
      setOchirXato(e?.message || "Akkauntni o'chirib bo'lmadi");
      setOchirilmoqda(false);
    }
  }

  const u = me?.user;
  const s = me?.stats;
  const r = roleOf(u?.role);
  const toifa = toifaTop(u?.category)?.kod ?? null; // eski (olib tashlangan) toifalar yangisiga o'giriladi
  const sanaK = sanaKaliti(u?.examDate);
  const qoldi = sanaK ? qolganKun(sanaK) : -1;
  const tarifMatni = tarif.joriy
    ? tarif.joriy.doimiy ? `${tarif.joriy.nom} — doimiy` : `${tarif.joriy.nom} — ${sanaMatn(tarif.joriy.tugaydi)} gacha`
    : tarif.daraja >= 3 ? 'Xodim — hammasi ochiq' : 'Bepul (faqat testlar) — tariflarni ko‘rish';
  const hisobKartasi = u && s ? (
    <div className="ud-card">
      <div className="ud-card-h">Hisob ma’lumotlari</div>
      <div className="ud-grid">
        {[
          { Ic: User, k: 'Ism', v: u.firstName || '—' },
          { Ic: Mail, k: 'Pochta', v: u.email || '—' },
          { Ic: Phone, k: 'Telefon', v: u.phone || '—' },
          {
            Ic: Bookmark, k: 'Toifa', tahrir: 'toifa' as const,
            v: toifa ? <span className="ud-toifa"><ToifaIkonka kod={toifa} /> <b data-notr>{toifa}</b> — {toifaTop(toifa)?.nom}</span> : 'Tanlanmagan',
          },
          {
            Ic: CalendarCheck, k: 'Imtihon sanasi', tahrir: 'sana' as const,
            v: sanaK ? `${sanaNuqtali(sanaK)}${qoldi > 0 ? ` (${qoldi} kun qoldi)` : qoldi === 0 ? ' (bugun)' : ''}` : sana(u.examDate),
          },
          { Ic: MapPin, k: 'Hudud', tahrir: 'hudud' as const, v: hududMatn(u.viloyat, u.tuman) || 'Tanlanmagan' },
          { Ic: CalendarDays, k: 'Ro‘yxatdan o‘tgan', v: sanaVaqt(u.createdAt) },
          { Ic: FileText, k: 'Saqlangan savollar', v: (s.bookmarks ?? 0) + ' ta' },
        ].map((x) => (
          <div className="ud-row" key={x.k}>
            <span className="ud-k"><x.Ic size={16} /> {x.k}</span>
            {'tahrir' in x && x.tahrir ? (
              <button type="button" className="ud-v ud-tahrir" onClick={() => setOyna(x.tahrir!)} title="O‘zgartirish">
                {x.v} <Pencil size={13} />
              </button>
            ) : (
              <span className="ud-v">{x.v}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  ) : null;

  return (
    <div className="db">
      <AppSidebar active="/profil" open={open} onClose={() => setOpen(false)} />
      <div className="db-main">
        <header className="db-top">
          <button className="db-burger" onClick={() => setOpen(true)}><Menu size={22} /></button>
          <OrqagaTugma className="adm-back" onClick={orqaga} />
          {/* Ilova (2026-12-10, @Hisobchi rasmi): tepada 🌐 UZ, ko'rinish, ✎ tahrirlash va chiqish ikonkalari */}
          {ilova && (
            <TilMavzuTugmalari>
              <button type="button" className={'ud-tepa-ikon' + (tahrir ? ' on' : '')} aria-expanded={tahrir}
                aria-label={tahrir ? 'Hisob ma’lumotlarini yopish' : 'Hisob ma’lumotlarini tahrirlash'}
                onClick={() => setTahrir((v) => !v)}>
                {tahrir ? <X aria-hidden="true" /> : <Pencil aria-hidden="true" />}
              </button>
              <button type="button" className="ud-tepa-ikon qizil" aria-label="Hisobdan chiqish" onClick={() => setChiqishOyna(true)}>
                <LogOut aria-hidden="true" />
              </button>
            </TilMavzuTugmalari>
          )}
        </header>

        <div className="db-content">
          {!u || !s ? (
            <div className="adm-empty">Yuklanmoqda…</div>
          ) : (
            <>
              <div className="adm-head ud-head">
                <div className="ud-id">
                  {/* Avatar (2026-12-03): bosilsa — o'z rasmi yoki tayyor avatar; tanlanmagan bo'lsa odam belgisi */}
                  <button type="button" className="ud-ava odam ud-ava-tugma" onClick={() => setOyna('avatar')} aria-label="Avatarni o‘zgartirish">
                    {u.avatarUrl ? <Avatar url={u.avatarUrl} ism={u.firstName} className="ud-ava-ichi" /> : <OdamAvatar />}
                    <span className="ud-ava-qalam" aria-hidden="true"><Pencil size={12} /></span>
                  </button>
                  <div className="ud-id-t">
                    <div className="ud-nom">
                      <h1>{u.firstName || 'Foydalanuvchi'}</h1>
                      <span className={'adm-badge ' + r}>{ROLE_LABEL[r]}</span>
                    </div>
                    <div className="ud-izoh">Mening sahifam</div>
                    {/* Ilova: joriy tarif — "Mening sahifam"dan keyin (avval pastda alohida karta edi) */}
                    {ilova && (
                      <button type="button" className="ud-tarif-chip" onClick={() => nav('/tariflar')}>
                        <Crown size={14} aria-hidden="true" />
                        <span>{tarifMatni}</span>
                        <ChevronRight size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Ilova: tepadagi ✎ bosilganda — hisob ma'lumotlari (ism, toifa, imtihon sanasi, hudud...) shu yerda */}
              {ilova && tahrir && hisobKartasi}

              {/* Ilova (2026-12-04): "Faollik" o'rniga o'quvchi sahifasi maketidagi tafsilot; saytda — avvalgidek */}
              {mobilIlova() && !tafsilotXato ? (
                <MeningTafsilot onXato={() => setTafsilotXato(true)} />
              ) : (
              <>
              <div className="adm-d-sec">Faollik</div>
              <div className="ud-stats">
                {[
                  { Ic: ClipboardList, c: 'v', n: s.answered, t: 'Javob berilgan' },
                  { Ic: CircleCheck, c: 'g', n: s.correct, t: 'To‘g‘ri' },
                  { Ic: CircleX, c: 'q', n: s.wrong, t: 'Xato' },
                  { Ic: PieChart, c: 'k', n: s.accuracy + '%', t: 'Aniqlik' },
                  { Ic: CircleHelp, c: 's', n: s.solvedQuestions, t: 'Yechilgan savol' },
                  { Ic: FileText, c: 'p', n: s.bookmarks, t: 'Saqlangan' },
                  { Ic: MessageSquare, c: 'f', n: s.totalQuestions, t: 'Jami savol' },
                ].map((x) => (
                  <div className="ud-stat" key={x.t}>
                    <span className={'ud-stat-ic ' + x.c}><x.Ic size={20} /></span>
                    <div><b>{x.n}</b><span>{x.t}</span></div>
                  </div>
                ))}
              </div>
              </>
              )}

              {/* Ilova (2026-12-10, @Hisobchi #50): "Haydovchilik guvohnomam" — avvalgi to'rtta ko'rsatkich o'rnida */}
              {ilova && (
                <Guvohnoma u={u} onUser={(user) => setMe((m: any) => (m ? { ...m, user: { ...m.user, ...user } } : m))} />
              )}

              {/* Saytda hisob ma'lumotlari doim ko'rinadi */}
              {!ilova && hisobKartasi}

              {!ilova && (
              <div className="ud-card">
                <div className="ud-card-h"><Crown size={16} /> Tarif</div>
                <div className="ud-grid">
                  <div className="ud-row">
                    <span className="ud-k">Joriy tarif</span>
                    <button type="button" className="ud-v ud-tahrir" onClick={() => nav('/tariflar')}>
                      {tarifMatni}
                    </button>
                  </div>
                </div>
              </div>
              )}


              {/* Ilova: hisobdan chiqish. Saytda chiqish bosh sahifadagi foydalanuvchi menyusida */}
              {mobilIlova() && (
                <div className="ud-card ud-chiqish-karta">
                  <div className="ud-card-h"><LogOut size={16} /> Hisobdan chiqish</div>
                  <p className="ud-danger-p">
                    Natijalaringiz serverda saqlanib qoladi — qayta kirganingizda hammasi joyida bo‘ladi.
                  </p>
                  {!chiqishSorov ? (
                    <button className="ud-chiqish" onClick={() => setChiqishSorov(true)}>
                      <LogOut size={16} /> Chiqish
                    </button>
                  ) : (
                    <div className="ud-del-row">
                      <button className="ud-chiqish" disabled={chiqilmoqda} onClick={chiqish}>
                        {chiqilmoqda ? 'Chiqilmoqda…' : 'Ha, chiqish'}
                      </button>
                      <button className="adm-btn sec" disabled={chiqilmoqda} onClick={() => setChiqishSorov(false)}>
                        Bekor qilish
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* App Store va Play Market talabi: foydalanuvchi akkauntini ilovaning o'zida o'chira
                  olishi kerak — hozircha yashirilgan (AKKAUNT_OCHIRISH, yuqorida). Saytda ko'rinmaydi. */}
              {mobilIlova() && AKKAUNT_OCHIRISH && (
              <div className="ud-card ud-danger">
                <div className="ud-card-h"><TriangleAlert size={16} /> Akkauntni o‘chirish</div>
                <p className="ud-danger-p">
                  Akkaunt o‘chirilsa — natijalaringiz, xato qilgan savollaringiz va
                  saqlangan savollar <b>butunlay</b> yo‘qoladi. Buni qaytarib bo‘lmaydi.
                </p>

                {!ochirish ? (
                  <button className="ud-del" onClick={() => setOchirish(true)}>
                    <Trash2 size={16} /> Akkauntni o‘chirish
                  </button>
                ) : (
                  <div className="ud-del-form">
                    {u.hasPassword && (
                      <input
                        className="adm-inp"
                        type="password"
                        placeholder="Tasdiqlash uchun parolingiz"
                        value={parol}
                        onChange={(e) => setParol(e.target.value)}
                        autoFocus
                      />
                    )}
                    {ochirXato && <div className="adm-err">{ochirXato}</div>}
                    <div className="ud-del-row">
                      <button className="ud-del" disabled={ochirilmoqda} onClick={akkauntniOchir}>
                        {ochirilmoqda ? 'O‘chirilmoqda…' : 'Ha, butunlay o‘chirilsin'}
                      </button>
                      <button
                        className="adm-btn sec"
                        disabled={ochirilmoqda}
                        onClick={() => { setOchirish(false); setParol(''); setOchirXato(''); }}
                      >
                        Bekor qilish
                      </button>
                    </div>
                  </div>
                )}
              </div>
              )}
            </>
          )}
        </div>
      </div>
      {chiqishOyna && (
        <PastkiOyna title="Hisobdan chiqish" subtitle="Natijalaringiz serverda saqlanib qoladi — qayta kirganingizda hammasi joyida bo‘ladi."
          ikonka={<LogOut aria-hidden="true" />} className="ud-chiqish-oyna" onClose={() => !chiqilmoqda && setChiqishOyna(false)}>
          <div className="ud-chiqish-tugmalar">
            <button type="button" className="ud-chiqish" disabled={chiqilmoqda} onClick={chiqish}>
              <LogOut size={16} aria-hidden="true" /> {chiqilmoqda ? 'Chiqilmoqda…' : 'Ha, chiqish'}
            </button>
            <button type="button" className="adm-btn sec" disabled={chiqilmoqda} onClick={() => setChiqishOyna(false)}>Bekor qilish</button>
          </div>
        </PastkiOyna>
      )}
      {oyna === 'sana' && <ImtihonSanasi joriy={sanaK} onClose={() => setOyna('')} onSaqla={(x) => saqla({ examDate: x })} />}
      {oyna === 'toifa' && <ToifaTanlash joriy={toifa} onClose={() => setOyna('')} onSaqla={(k) => saqla({ category: k })} />}
      {oyna === 'hudud' && (
        <HududTanlash viloyat={u?.viloyat ?? null} tuman={u?.tuman ?? null} onClose={() => setOyna('')} onSaqla={(v, t) => saqla({ viloyat: v, tuman: t })} />
      )}
      {oyna === 'avatar' && u && (
        <AvatarTanlash
          joriy={u.avatarUrl}
          ism={u.firstName || ''}
          onClose={() => setOyna('')}
          onSaqla={(avatarUrl) => { setMe((m: any) => (m ? { ...m, user: { ...m.user, avatarUrl } } : m)); api.me().then(setMe).catch(() => {}); }}
        />
      )}
    </div>
  );
}
