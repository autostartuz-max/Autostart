import {
  ChevronRight, ClipboardCheck, BarChart3, TriangleAlert, Swords,
  Volume2, Send, CircleCheck, Bookmark, Star, PhoneCall, Users,
} from 'lucide-react';
import { IMKONIYAT_DARAJA, TARIF_BANDLARI, TARIFLAR_ZAXIRA, narxMatn } from '../tarif/holat';
import { TarifLogo } from '../tarif/Logolar';
import ToifaKodlari from '../toifa/ToifaKodlari';
import { ALOQA_MARKAZI, telHavola } from '../contact';
import { useTelefon } from '../telefon';
import '../landing.css';

const FEATURES = [
  { Icon: ClipboardCheck, title: 'Real imtihon formati', text: 'Haqiqiy imtihondagidek — vaqt, savol soni va o‘tish chegarasi bilan mashq qiling.' },
  { Icon: BarChart3, title: 'Xatolar tahlili', text: 'Xato qilgan savollaringiz alohida yig‘iladi — belgilangan javob va to‘g‘risi ko‘rinadi.' },
  { Icon: TriangleAlert, title: 'Yo‘l belgilari', text: 'Barcha yo‘l belgilari izoh va misollar bilan — mavzu bo‘yicha o‘rganing.' },
  { Icon: Swords, title: 'Oktagon (PvP)', text: 'Boshqa foydalanuvchilar bilan real vaqtda bellashib, bilimingizni sinang.' },
  { Icon: Volume2, title: 'Ovozli tushuncha', text: 'Har savol javobi tabiiy o‘zbek ovozida tushuntiriladi — quloqda ham o‘rganing.' },
  { Icon: Send, title: 'Telegram’da ham', text: 'Ayni ilova Telegram ichida ham ishlaydi — istalgan joyda tayyorlaning.' },
];

/** Bepul karta va tariflar: narx va bandlar Tariflar sahifasi bilan bitta ro'yxatdan (tarif/holat.ts).
 *  Har kartada shu tarif qo'shadigan bandlar, qolgani — "Standartdagi hammasi". */
const BEPUL = ['Barcha testlar va biletlar', 'Xatolar ustida ishlash', 'Har bo‘limdan bittasi namuna sifatida ochiq'];
const TARIFLAR = TARIFLAR_ZAXIRA.map((t, i) => ({
  ...t,
  oldingi: i ? TARIFLAR_ZAXIRA[i - 1].nom : 'Bepul',
  bandlar: TARIF_BANDLARI.filter((b) => b.imkoniyat && IMKONIYAT_DARAJA[b.imkoniyat] === t.daraja),
}));
const DOSTLAR = TARIFLAR_ZAXIRA.find((t) => t.dostlar)?.dostlar;
const faqatSon = (n: number) => narxMatn(n).replace(' so‘m', '');

/** Call-markaz raqami: telefonda qo'ng'iroq, kompyuterda nusxalanadi */
function Qongiroq() {
  const tel = useTelefon();
  return (
    <a className="lp-tel" href={telHavola(ALOQA_MARKAZI.raqam)} onClick={(e) => tel.bos(e, ALOQA_MARKAZI.raqam)}>
      <PhoneCall size={16} aria-hidden="true" /> <span>{tel.nusxa ? 'Raqam nusxalandi' : ALOQA_MARKAZI.raqam}</span>
    </a>
  );
}

/** onTarif — tarif tanlandi: kirish/ro'yxatdan keyin Tariflar sahifasi ochiladi */
export default function Landing({ onStart, onTarif }: { onStart: () => void; onTarif: () => void }) {
  return (
    <div className="lp">
      {/* Nav */}
      <nav className="lp-nav">
        <div className="lp-logo"><img src="/mark.png" className="lp-logo-mark" alt="" /><span className="lp-logo-word" data-notr><span className="la-a">AUTO</span><span className="la-s">START</span></span></div>
        <div className="lp-links">
          <a href="#imkoniyatlar">Imkoniyatlar</a>
          <a href="#tariflar">Tariflar</a>
          <a href="#faq">FAQ</a>
        </div>
        <div className="lp-nav-actions">
          <button className="lp-btn ghost" onClick={onStart}>Kirish</button>
          <button className="lp-btn primary" onClick={onStart}>Boshlash</button>
        </div>
      </nav>

      {/* Hero */}
      <header className="lp-hero">
        <div className="lp-glow" />
        <div className="lp-hero-left">
          <span className="lp-badge">YHQ testlariga zamonaviy tayyorgarlik</span>
          <h1 className="lp-title">Autostart</h1>
          <p className="lp-sub">
            Haydovchilik imtihoniga real testlar, biletlar va xato savollar tahlili orqali ishonchli tayyorlaning.
          </p>
          <div className="lp-cta">
            <button className="lp-btn primary lg" onClick={onStart}>Test boshlash <ChevronRight size={18} /></button>
            <a className="lp-btn outline lg" href="#tariflar">Tariflarni ko‘rish</a>
          </div>
          <div className="lp-stats">
            <div className="lp-stat"><b>1000+</b><span>savollar</span></div>
            <div className="lp-stat"><b>3</b><span>til</span></div>
            <div className="lp-stat"><b>24/7</b><span>onlayn</span></div>
          </div>
        </div>

        <div className="lp-hero-card">
          <span className="lp-card-badge"><Star size={14} /> Real imtihonga yaqin format</span>
          <div className="lp-card-label">Bugungi progress</div>
          <div className="lp-card-pct">84%</div>
          <div className="lp-card-sub">42 ta savol ishlangan</div>
          <div className="lp-card-bar"><span style={{ width: '84%' }} /></div>
          <div className="lp-card-item"><CircleCheck size={18} /> Yo‘l belgilari <em>Tayyor</em></div>
          <div className="lp-card-item"><BarChart3 size={18} /> Xato savollar <em>Qayta ishlash</em></div>
          <div className="lp-card-item"><Bookmark size={18} /> Saqlangan savollar <em>Qayta ko‘rish</em></div>
          <button className="lp-btn light block" onClick={onStart}>Platformaga o‘tish <ChevronRight size={18} /></button>
        </div>
      </header>

      {/* Features */}
      <section className="lp-section" id="imkoniyatlar">
        <h2 className="lp-h2">Imkoniyatlar</h2>
        <p className="lp-lead">Imtihonga to‘liq tayyorlanish uchun kerakli hamma narsa bitta joyda.</p>
        <div className="lp-fgrid">
          {FEATURES.map((f) => (
            <div className="lp-fcard" key={f.title}>
              <div className="lp-fic"><f.Icon size={22} /></div>
              <div className="lp-ft">{f.title}</div>
              <div className="lp-fx">{f.text}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Tariffs */}
      <section className="lp-section" id="tariflar">
        <h2 className="lp-h2">Tariflar</h2>
        <p className="lp-lead">Barcha testlar bepul. Audio va video tushuntirishlar, smart darslar va avtodrom mashg‘ulotlari — tarifda.</p>
        <div className="lp-tariffs">
          <div className="lp-tcard">
            <div className="lp-tname">Bepul</div>
            <div className="lp-tprice">0 <small>so‘m</small></div>
            <div className="lp-t3" />
            <ul>
              {BEPUL.map((b) => <li key={b}><CircleCheck size={16} /> <span>{b}</span></li>)}
            </ul>
            <button className="lp-btn outline block" onClick={onStart}>Boshlash</button>
          </div>
          {TARIFLAR.map((t) => (
            <div className={'lp-tcard' + (t.kod === 'premium' ? ' pro' : '')} key={t.kod}>
              {t.kod === 'premium' && <div className="lp-tbadge">Ommabop</div>}
              <div className="lp-tname"><TarifLogo kod={t.kod} size={28} /> {t.nom}</div>
              <div className="lp-tprice">{faqatSon(t.narx)} <small>so‘m / oy</small></div>
              <div className="lp-t3">3 oy — <b>{narxMatn(t.narx3)}</b></div>
              <ul>
                <li className="hammasi"><CircleCheck size={16} /> <span>{t.oldingi}dagi hammasi</span></li>
                {t.bandlar.map((b) => (
                  <li key={b.nom}>
                    <CircleCheck size={16} />
                    <span>{b.nom}{b.izoh && <small><ToifaKodlari matn={b.izoh} /></small>}</span>
                  </li>
                ))}
              </ul>
              <button className={'lp-btn block ' + (t.kod === 'premium' ? 'primary' : 'outline')} onClick={onTarif}>Tanlash</button>
            </div>
          ))}
        </div>
        {DOSTLAR && (
          <div className="lp-dostlar">
            <span className="lp-fic"><Users size={22} /></span>
            <div className="lp-dostlar-t">
              <b>Do‘stlar tarifi — {DOSTLAR.odam} kishigacha birga Premium</b>
              <span>Oyiga {narxMatn(DOSTLAR.narx)}, 3 oyga {narxMatn(DOSTLAR.narx3)}</span>
            </div>
            <button className="lp-btn outline" onClick={onTarif}>Tanlash</button>
          </div>
        )}
        <p className="lp-savol">Tariflar bo‘yicha savolingiz bo‘lsa, qo‘ng‘iroq qiling: <Qongiroq /></p>
      </section>

      {/* CTA */}
      <section className="lp-band">
        <h2>Bugun tayyorgarlikni boshlang</h2>
        <p>Ro‘yxatdan o‘tish shart emas — bir bosishda kirasiz.</p>
        <button className="lp-btn primary lg" onClick={onStart}>Bepul boshlash <ChevronRight size={18} /></button>
      </section>

      <footer className="lp-footer">
        <div className="lp-f-brend">
          <div className="lp-logo sm"><img src="/mark.png" className="lp-logo-mark" alt="" /><span className="lp-logo-word" data-notr><span className="la-a">AUTO</span><span className="la-s">START</span></span></div>
          <div className="lp-fnote">© 2026 Autostart — YHQ imtihoniga tayyorlov</div>
        </div>
        <div className="lp-f-ust">
          <div className="lp-f-h">Aloqa</div>
          <Qongiroq />
          <a href="/aloqa">Filiallar va manzil</a>
          <a href="https://t.me/Autostartuzbot" target="_blank" rel="noreferrer">Telegram bot</a>
        </div>
        <div className="lp-f-ust">
          <div className="lp-f-h">Hujjatlar</div>
          <a href="/hujjat/oferta">Ommaviy oferta</a>
          <a href="/hujjat/maxfiylik">Maxfiylik siyosati</a>
          <a href="/hujjat/shartlar">Foydalanish shartlari</a>
        </div>
      </footer>
    </div>
  );
}
