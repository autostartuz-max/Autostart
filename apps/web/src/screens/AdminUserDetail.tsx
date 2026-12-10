import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft, Menu, ShieldCheck, ClipboardList, GraduationCap, Pencil, Trash2, KeyRound,
  CircleCheck, CircleX, PieChart, CircleHelp, FileText, MessageSquare, X, Check, Eye, EyeOff, Copy,
  User, Phone, Mail, Lock, CalendarDays, CalendarCheck, Bookmark, TrendingUp, Clock, IdCard,
} from 'lucide-react';
import {
  adminApi, hasAdmin, isOwner, clearAdmin, ROLE_LABEL,
  type AdminUserDetail as UserDetail, type AdminUserStats, type Role,
} from '../api';
import AppSidebar from '../components/AppSidebar';
import ToldirilmasInput from '../components/ToldirilmasInput';
import AdminLogin from './AdminLogin';
import '../dashboard.css';

const ROLES: Role[] = ['owner', 'admin', 'user'];
const ROLE_IZOH: Record<Role, string> = {
  owner: 'to‘liq huquq: savollar va rollarni tayinlash',
  admin: 'faqat savollarni ko‘rish, qo‘shish va tahrirlash',
  user: 'oddiy talaba — admin bo‘limlariga kira olmaydi',
};
const ROLE_IC: Record<Role, typeof ShieldCheck> = {
  owner: ShieldCheck, admin: ClipboardList, user: GraduationCap,
};
// Til va alifboni foydalanuvchining o'zi profilida tanlaydi — admin panelida
// ular ko'rsatilmaydi.

const sana = (s: string | null) => {
  if (!s) return '—';
  try { return new Date(s).toLocaleDateString('uz-UZ'); } catch { return '—'; }
};
const sanaVaqt = (s: string | null) => {
  if (!s) return '—';
  try { return new Date(s).toLocaleString('uz-UZ'); } catch { return '—'; }
};
const roleOf = (r: string): Role => (r === 'owner' || r === 'admin' ? r : 'user');

/**
 * Yonma-yon tugmalar (segment). Variantlar 2-3 ta bo'lgani uchun ochiladigan
 * ro'yxat shart emas — u pastdagi qatorlarni yopib qo'yardi va brauzerning
 * o'z oynasi qorong'i mavzuga mos kelmasdi. Bu yerda hammasi bir qarashda.
 */
function Tanlov({
  value, options, bad, onChange,
}: {
  value: string;
  options: { v: string; t: string }[];
  bad?: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <div className={'ud-seg' + (bad ? ' bad' : '')}>
      {options.map((o) => (
        <button
          type="button"
          key={o.v}
          className={'ud-seg-b' + (o.v === value ? ' on' : '')}
          onClick={() => onChange(o.v)}
        >
          {o.t}
        </button>
      ))}
    </div>
  );
}

// Maydon ostida turadigan namuna — qanday yozish kerakligini ko'rsatadi
const NAMUNA: Record<string, string> = {
  tel: 'Namuna: +998901234567 (yoki 901234567)',
  pochta: 'Namuna: ism@example.com',
  parol: 'Bo‘sh qoldirilsa parol o‘zgarmaydi. Kamida 4 ta belgi.',
  imtihon: 'Bo‘sh qoldirilsa sana o‘chiriladi',
};

/** Haydovchilik guvohnomasi (ilovadagi "Mening sahifam"dan, 2026-12-10): toifalar, berilgan sana va
 *  "Autostart ilovasidan foydalanib oldim" belgisi */
function guvohnomaMatn(u: UserDetail) {
  const g = u.guvohnoma;
  if (!g) return '—';
  const sanaN = g.berilgan.split('-').reverse().join('.');
  return `${g.toifalar.join(', ')} · ${sanaN} da berilgan` + (u.autostartBilan ? ' · ✓ Autostart bilan oldi' : '');
}

export default function AdminUserDetailScreen() {
  const nav = useNavigate();
  const { id } = useParams();
  const [sp] = useSearchParams();
  const uid = Number(id);

  const [open, setOpen] = useState(false);
  const [authed, setAuthed] = useState(() => isOwner() || hasAdmin());
  const [data, setData] = useState<{ user: UserDetail; stats: AdminUserStats } | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [meId, setMeId] = useState<number | null>(null);

  // Inline tahrirlash — boshqa sahifaga o'tmasdan, shu yerning o'zida
  const [tahrir, setTahrir] = useState(false);
  const [fIsm, setFIsm] = useState('');
  const [fTel, setFTel] = useState('');
  const [fPochta, setFPochta] = useState('');
  const [fParol, setFParol] = useState('');
  const [fToifa, setFToifa] = useState('B');
  const [fRole, setFRole] = useState<Role>('user');
  const [fImtihon, setFImtihon] = useState('');
  const [toifalar, setToifalar] = useState<string[]>([]);
  // Qaysi maydonda xato va nima deyish kerak — xabar o'sha qator ostida chiqadi
  const [xato, setXato] = useState<{ f: string; m: string } | null>(null);
  const [parolKorin, setParolKorin] = useState(false); // parol ochiq ko'rinsinmi
  const [nusxa, setNusxa] = useState(false);
  // Admin bu sahifani KO'RA oladi (reytingdan kirish uchun), lekin tahrirlash,
  // o'chirish va rol o'zgartirish faqat Owner qo'lida — server ham shunday.
  const ownerHuquqi = isOwner() || hasAdmin();

  // <input type="date"> uchun YYYY-MM-DD
  const sanaInput = (s: string | null) => {
    if (!s) return '';
    try { return new Date(s).toISOString().slice(0, 10); } catch { return ''; }
  };

  const tahrirBoshla = () => {
    if (!data) return;
    setFIsm(data.user.firstName || '');
    setFTel(data.user.phone || '');
    setFPochta(data.user.email || '');
    setFParol('');
    setFToifa(data.user.category || 'B');
    setFRole(roleOf(data.user.role));
    setFImtihon(sanaInput(data.user.examDate));
    setErr('');
    setTahrir(true);
    // Toifalar ro'yxatini bazadan olamiz (bir marta)
    if (!toifalar.length) {
      adminApi.categories()
        .then((c) => setToifalar(c.map((x: any) => x.code)))
        .catch(() => setToifalar(['B', 'C']));
    }
  };
  const tahrirBekor = () => { setTahrir(false); setFParol(''); setErr(''); setXato(null); };

  // Telefon/pochta formatini serverdagi qoidalar bilan bir xil tekshiramiz
  const telOk = (p: string) => {
    const d = p.replace(/\D/g, '');
    return d.length === 9 || (d.length === 12 && d.startsWith('998'));
  };
  const pochtaOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());

  const tahrirSaqla = async () => {
    if (!data) return;
    setErr('');
    setXato(null);

    // Xatoni maydonning yonida ko'rsatamiz — tepadagi umumiy xabar emas
    if (!fIsm.trim()) return setXato({ f: 'ism', m: 'Ismni kiriting' });
    if (!fTel.trim() && !fPochta.trim())
      return setXato({ f: 'tel', m: 'Telefon yoki pochtadan kamida bittasini to‘ldiring' });
    if (fTel.trim() && !telOk(fTel))
      return setXato({ f: 'tel', m: 'Telefon +998 va 9 ta raqamdan iborat bo‘lsin. Namuna: +998901234567' });
    if (fPochta.trim() && !pochtaOk(fPochta))
      return setXato({ f: 'pochta', m: 'Pochtada @ va nuqtali domen bo‘lishi kerak. Namuna: ism@example.com' });
    if (fParol && fParol.length < 4)
      return setXato({ f: 'parol', m: 'Yangi parol kamida 4 ta belgidan iborat bo‘lsin' });

    setBusy(true);
    try {
      const r = await adminApi.updateUser(data.user.id, {
        firstName: fIsm.trim(),
        phone: fTel.trim(),
        email: fPochta.trim(),
        category: fToifa,
        examDate: fImtihon,
        ...(fParol ? { password: fParol } : {}),
      });
      // Role alohida endpoint orqali (o'z cheklovlari bilan: oxirgi Owner,
      // o'z rolini o'zgartirish, mehmon hisobi)
      if (fRole !== roleOf(data.user.role)) {
        const rr = await adminApi.setUserRole(data.user.id, fRole);
        r.user.role = rr.user.role;
      }
      setData((d) => (d ? { ...d, user: { ...d.user, ...r.user } } : d));
      setTahrir(false);
      setFParol('');
    } catch (e: any) {
      // Server xatosini ham tegishli maydonga bog'laymiz
      const m = String(e?.message || 'Saqlab bo‘lmadi');
      const f = /pochta/i.test(m) ? 'pochta' : /telefon|raqam/i.test(m) ? 'tel'
        : /parol/i.test(m) ? 'parol' : /ism/i.test(m) ? 'ism'
          : /toifa/i.test(m) ? 'toifa' : /sana/i.test(m) ? 'imtihon'
            : /role|owner|mehmon/i.test(m) ? 'role' : '';
      if (f) setXato({ f, m });
      else setErr(m);
    } finally {
      setBusy(false);
    }
  };

  const load = () => {
    if (!Number.isInteger(uid)) { setErr('ID noto‘g‘ri'); return; }
    setLoading(true);
    setErr('');
    adminApi
      .user(uid)
      .then(setData)
      .catch((e: any) => {
        if (e?.status === 401) {
          clearAdmin();
          setAuthed(false);
          setErr('Sessiya tugagan. Qaytadan kiring.');
        } else if (e?.status === 403) {
          setErr('Bu bo‘lim faqat Owner uchun.');
        } else {
          setErr(e?.message || 'Ma’lumotni yuklab bo‘lmadi');
        }
      })
      .finally(() => setLoading(false));
    // O'z ID'imizni bilish uchun (o'z rolini o'zgartirishni to'sish)
    adminApi.users('').then((r) => setMeId(r.meId ?? null)).catch(() => {});
  };

  useEffect(() => {
    if (authed) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, uid]);

  // Ro'yxatdagi qalam tugmasi ?tahrir=1 bilan keladi — darhol tahrirlash rejimi
  useEffect(() => {
    if (data && sp.get('tahrir') === '1' && !tahrir) tahrirBoshla();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const ochir = async () => {
    if (!data) return;
    const savol = `${data.user.firstName} o‘chirilsinmi?\n\nUning barcha javoblari, saqlangan savollari va shikoyatlari ham o‘chadi. Buni qaytarib bo‘lmaydi.`;
    if (!window.confirm(savol)) return;
    setBusy(true);
    setErr('');
    try {
      await adminApi.deleteUser(data.user.id);
      nav('/foydalanuvchilar');
    } catch (e: any) {
      setErr(e?.message || 'O‘chirib bo‘lmadi');
      setBusy(false);
    }
  };

  const inpCls = (f: string) => 'ud-inp' + (xato?.f === f ? ' bad' : '');

  const u = data?.user;
  const s = data?.stats;
  const r = u ? roleOf(u.role) : 'user';
  const Ic = ROLE_IC[r];
  const ozi = meId != null && u != null && meId === u.id;
  const mehmon = !!u?.tgId?.startsWith('guest-');

  return (
    <div className="db">
      <AppSidebar active="/foydalanuvchilar" open={open} onClose={() => setOpen(false)} />
      <div className="db-main">
        <header className="db-top">
          <button className="db-burger" onClick={() => setOpen(true)}><Menu size={22} /></button>
          <button className="adm-back" onClick={() => nav('/foydalanuvchilar')}>
            <ChevronLeft size={18} /> Foydalanuvchilar
          </button>
        </header>

        <div className="db-content">
          {err && <div className="adm-err">{err}</div>}

          {!authed ? (
            <AdminLogin onLogin={() => setAuthed(true)} />
          ) : loading ? (
            <div className="adm-empty">Yuklanmoqda…</div>
          ) : !u || !s ? (
            !err && <div className="adm-empty">Foydalanuvchi topilmadi.</div>
          ) : (
            <>
              <div className="adm-head ud-head">
                <div className="ud-id">
                  <span className={'ud-ava ' + r}><Ic size={26} /></span>
                  <div className="ud-id-t">
                    <div className="ud-nom">
                      <h1>{u.firstName}{ozi ? ' (siz)' : ''}</h1>
                      <span className={'adm-badge ' + r}>{ROLE_LABEL[r]}</span>
                    </div>
                    <div className="ud-izoh">{ROLE_LABEL[r]} — {ROLE_IZOH[r]}</div>
                  </div>
                </div>
                <div className="adm-head-btns">
                  {tahrir ? (
                    <>
                      <button className="adm-btn sec" onClick={tahrirBekor} disabled={busy}>
                        <X size={16} /> Bekor qilish
                      </button>
                      <button className="adm-btn primary" onClick={tahrirSaqla} disabled={busy}>
                        <Check size={16} /> {busy ? 'Saqlanmoqda…' : 'Saqlash'}
                      </button>
                    </>
                  ) : ownerHuquqi ? (
                    <>
                      <button className="adm-btn sec" onClick={tahrirBoshla}>
                        <Pencil size={16} /> Tahrirlash
                      </button>
                      <button
                        className="adm-btn danger"
                        disabled={busy || ozi}
                        title={ozi ? 'O‘z hisobingizni o‘chira olmaysiz' : ''}
                        onClick={ochir}
                      >
                        <Trash2 size={16} /> O‘chirish
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
              <div className="adm-d-sec">Faollik</div>
              <div className="ud-stats">
                {[
                  { Ic: ClipboardList, c: 'v', n: s.answered, t: 'Javob berilgan' },
                  { Ic: CircleCheck, c: 'g', n: s.correct, t: 'To‘g‘ri' },
                  { Ic: CircleX, c: 'q', n: s.wrong, t: 'Xato' },
                  { Ic: PieChart, c: 'k', n: s.accuracy + '%', t: 'Aniqlik' },
                  { Ic: CircleHelp, c: 's', n: s.solvedQuestions, t: 'Yechilgan savol' },
                  { Ic: FileText, c: 'p', n: s.bookmarks, t: 'Saqlangan' },
                  { Ic: MessageSquare, c: 'f', n: s.complaints, t: 'Shikoyat' },
                ].map((x) => (
                  <div className="ud-stat" key={x.t}>
                    <span className={'ud-stat-ic ' + x.c}><x.Ic size={20} /></span>
                    <div>
                      <b>{x.n}</b>
                      <span>{x.t}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="ud-card">
                <div className="ud-card-h">Hisob ma’lumotlari</div>
                <div className="ud-grid">
                  {[
                    { Ic: User, k: 'Ism', v: u.firstName, edit: 'ism' },
                    { Ic: Mail, k: 'Pochta', v: u.email || '—', link: u.email ? 'mailto:' + u.email : '', edit: 'pochta' },
                    { Ic: Lock, k: 'Parol', parol: true, edit: 'parol' },
                    { Ic: Phone, k: 'Telefon', v: u.phone || '—', link: u.phone ? 'tel:' + u.phone : '', edit: 'tel' },
                    { Ic: ShieldCheck, k: 'Role', v: ROLE_LABEL[r], edit: 'role' },
                    { Ic: Bookmark, k: 'Toifa', v: u.category || '—', edit: 'toifa' },
                    { Ic: CalendarDays, k: 'Ro‘yxatdan o‘tgan', v: sanaVaqt(u.createdAt) },
                    { Ic: CalendarCheck, k: 'Imtihon sanasi', v: sana(u.examDate), edit: 'imtihon' },
                    { Ic: IdCard, k: 'Guvohnoma', v: guvohnomaMatn(u) },
                    { Ic: TrendingUp, k: 'Birinchi faollik', v: sanaVaqt(s.firstActive) },
                    { Ic: Clock, k: 'Oxirgi faollik', v: sanaVaqt(s.lastActive) },
                  ].map((x: any) => (
                    <div
                      className={'ud-row' + (tahrir && x.edit ? ' ud-editing' : '') + (xato?.f === x.edit ? ' ud-xatoli' : '')}
                      key={x.k}
                    >
                      <span className="ud-k"><x.Ic size={16} /> {x.k}</span>

                      {tahrir && x.edit && (
                        <div className="ud-vwrap">
                          {x.edit === 'ism' && (
                            <ToldirilmasInput className={inpCls('ism')} value={fIsm} placeholder="Ism"
                              onChange={(e) => { setFIsm(e.target.value); setXato(null); }} />
                          )}
                          {x.edit === 'tel' && (
                            <ToldirilmasInput className={inpCls('tel')} type="tel" inputMode="tel" value={fTel}
                              placeholder="+998901234567"
                              onChange={(e) => { setFTel(e.target.value); setXato(null); }} />
                          )}
                          {x.edit === 'pochta' && (
                            <ToldirilmasInput className={inpCls('pochta')} type="email" inputMode="email" value={fPochta}
                              placeholder="ism@example.com"
                              onChange={(e) => { setFPochta(e.target.value); setXato(null); }} />
                          )}
                          {x.edit === 'parol' && (
                            <ToldirilmasInput className={inpCls('parol')} type="password" value={fParol}
                              placeholder="Yangi parol"
                              onChange={(e) => { setFParol(e.target.value); setXato(null); }} />
                          )}
                          {x.edit === 'toifa' && (
                            <Tanlov
                              value={fToifa}
                              bad={xato?.f === 'toifa'}
                              /* Foydalanuvchining hozirgi toifasi ro'yxatda bo'lmasa ham yo'qolmasin */
                              options={[...new Set([...(toifalar.length ? toifalar : ['B', 'C']), fToifa])]
                                .map((c) => ({ v: c, t: c }))}
                              onChange={(v) => { setFToifa(v); setXato(null); }}
                            />
                          )}
                          {x.edit === 'role' && (
                            ozi ? (
                              <span className="ud-v">{ROLE_LABEL[r]}</span>
                            ) : (
                              <Tanlov
                                value={fRole}
                                bad={xato?.f === 'role'}
                                options={ROLES
                                  // Mehmon hisobiga huquq berib bo'lmaydi
                                  .filter((x2) => !mehmon || x2 === 'user')
                                  .map((x2) => ({ v: x2, t: ROLE_LABEL[x2] }))}
                                onChange={(v) => { setFRole(v as Role); setXato(null); }}
                              />
                            )
                          )}
                          {x.edit === 'imtihon' && (
                            <input className={inpCls('imtihon')} type="date" value={fImtihon}
                              onChange={(e) => { setFImtihon(e.target.value); setXato(null); }} />
                          )}

                          {/* Xato — aynan shu maydon ostida; xato bo'lmasa namuna ko'rsatiladi */}
                          {xato && xato.f === x.edit
                            ? <span className="ud-xato">{xato.m}</span>
                            : NAMUNA[x.edit] && <span className="ud-namuna">{NAMUNA[x.edit]}</span>}
                        </div>
                      )}

                      {/* Tahrirlanmaydigan qatorlar (sana, faollik) tahrirlash paytida ham
                          qiymatini ko'rsatib tursin — avval bo'sh bo'lib qolardi */}
                      {(!tahrir || !x.edit) && (
                        x.parol ? (
                          <span className="ud-v ud-parol">
                            {u.parol ? (
                              <>
                                <i className={parolKorin ? 'ochiq' : ''}>
                                  {parolKorin ? u.parol : '•'.repeat(Math.min(u.parol.length, 14))}
                                </i>
                                <button className="adm-mini" title={parolKorin ? 'Yashirish' : 'Ko‘rsatish'}
                                  onClick={() => setParolKorin((v) => !v)}>
                                  {parolKorin ? <EyeOff size={13} /> : <Eye size={13} />}
                                </button>
                                <button className="adm-mini" title="Nusxalash"
                                  onClick={() => { navigator.clipboard?.writeText(u.parol || ''); setNusxa(true); setTimeout(() => setNusxa(false), 1500); }}>
                                  {nusxa ? <Check size={13} /> : <Copy size={13} />}
                                </button>
                              </>
                            ) : (
                              <i title="Bu hisob parol ko'rinishi qo'shilishidan oldin yaratilgan">
                                ko‘rinmaydi
                              </i>
                            )}
                            {ownerHuquqi && (
                              <button className="adm-mini" onClick={tahrirBoshla}>
                                <KeyRound size={13} /> Almashtirish
                              </button>
                            )}
                          </span>
                        ) : x.link ? (
                          <a className="ud-v lnk" href={x.link}>{x.v}</a>
                        ) : (
                          <span className="ud-v">{x.v}</span>
                        )
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="adm-f-hint">
                Parol serverdagi kalit bilan shifrlangan holda saqlanadi va shu sahifada ochiladi —
                bu bo‘lim faqat Owner uchun. Bu sahifadan oldin yaratilgan hisoblarda parol
                «ko‘rinmaydi» deb turadi: eski parollar faqat bir tomonlama hash bo‘lib saqlangan,
                ularni tiklab bo‘lmaydi. «Almashtirish» orqali yangi parol qo‘ysangiz — ko‘rinadi.
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
