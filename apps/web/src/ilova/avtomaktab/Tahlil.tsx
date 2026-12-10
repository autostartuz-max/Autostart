import { useState } from 'react';
import { savolRasmUrl, type OquvchiTahlil } from '../../api';
import { getLang } from '../../i18n';
import { latToCyr } from '../../translit';
import { raqam } from '../Tanga';
import { foizRang, sanaVaqt } from './yordam';
import './avtomaktab.css';

/**
 * O'quvchi tahlili — ustoz ko'radi (2026-12-10, egasi: "ustozga o'z guruhidagi o'quvchilar natijalari ko'rinishi
 * kerak, aynan qaysi testlarda qiynalishmoqda"): oxirgi 7 kun faolligi, qiynalayotgan mavzular, shablon testlari
 * holati, xato qilayotgan savollari (to'g'ri javobi bilan) va haqiqiy imtihonlar.
 */

const HAFTA_KUNI = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];
// Kirillda alohida: avtomatik o'girishda "Sh/Ch/Ya" bitta harf (Ш, Ч, Я) bo'lib qolardi
const HAFTA_KUNI_K = ['Як', 'Ду', 'Се', 'Чо', 'Па', 'Жу', 'Ша'];
/** Mavzular va xato savollar: avval shuncha, qolgani "Yana" bilan */
const MAVZU_BOSH = 6;
const XATO_BOSH = 5;
/** Imtihon qoidasi: 3 ta xato — yiqiladi (server: /imtihon/natija) */
const YIQILISH_XATO = 3;

/** Savol matni ilova tilida (kirillda — bazadagi kirill matni, bo'lmasa o'girilgan) */
const tilda = (lat: string, cyr: string) => (getLang() === 'cyr' ? (cyr?.trim() ? cyr : latToCyr(lat)) : lat);

type ShablonHolat = 'otdi' | 'chala' | 'yiqildi' | 'yoq';
const shablonHolat = (s: OquvchiTahlil['shablonlar'][number]): ShablonHolat =>
  s.javob === 0 ? 'yoq' : s.xato >= YIQILISH_XATO ? 'yiqildi' : s.javob >= s.jami ? 'otdi' : 'chala';

export default function Tahlil({ t }: { t: OquvchiTahlil }) {
  const [mavzuHammasi, setMavzuHammasi] = useState(false);
  const [xatoHammasi, setXatoHammasi] = useState(false);

  // Oxirgi 7 kun
  const eng = Math.max(1, ...t.hafta.map((k) => k.n));
  const haftaJami = t.hafta.reduce((s, k) => s + k.n, 0);
  const haftaTogri = t.hafta.reduce((s, k) => s + k.togri, 0);

  // Mavzular: ochiq xatosi borlari avval (server shunday saralaydi)
  const qiyin = t.mavzular.filter((m) => m.xato > 0);
  const mavzular = mavzuHammasi ? t.mavzular : qiyin.slice(0, MAVZU_BOSH);

  // Shablonlar
  const holatlar = t.shablonlar.map((s) => ({ s, h: shablonHolat(s) }));
  const sanoq = (h: ShablonHolat) => holatlar.filter((x) => x.h === h).length;

  const xatolar = xatoHammasi ? t.xatolar : t.xatolar.slice(0, XATO_BOSH);

  return (
    <>
      <section className="avt-karta">
        <div className="avt-karta-bosh">
          <h2>Oxirgi 7 kun</h2>
          <small>{haftaJami ? `${raqam(haftaJami)} javob · ${Math.round((haftaTogri / haftaJami) * 100)}% to‘g‘ri` : 'test yechmagan'}</small>
        </div>
        <div className="avt-hafta" role="img"
          aria-label={t.hafta.map((k) => `${k.kun}: ${k.n} javob, ${k.togri} to‘g‘ri`).join('; ')}>
          {t.hafta.map((k, i) => (
            <div key={k.kun} className={'avt-hafta-kun' + (i === t.hafta.length - 1 ? ' bugun' : '')}>
              <b>{k.n || ''}</b>
              <div className="avt-hafta-ustun">
                {k.togri > 0 && <i className="togri" style={{ height: (k.togri / eng) * 100 + '%' }} />}
                {k.n - k.togri > 0 && <i className="xato" style={{ height: ((k.n - k.togri) / eng) * 100 + '%' }} />}
              </div>
              <span data-notr>{(getLang() === 'cyr' ? HAFTA_KUNI_K : HAFTA_KUNI)[new Date(k.kun + 'T00:00:00Z').getUTCDay()]}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="avt-karta">
        <div className="avt-karta-bosh">
          <h2>Qiynalayotgan mavzular</h2>
          {t.mavzular.length > 0 && <small>{qiyin.length} / {t.mavzular.length} mavzu</small>}
        </div>
        {t.mavzular.length === 0 ? (
          <p className="avt-xira">Hali mavzular bo‘yicha savol yechmagan.</p>
        ) : (
          <>
            {qiyin.length === 0 && !mavzuHammasi && <p className="avt-xira">Ochiq xatosi yo‘q — yechgan savollarining oxirgi javobi to‘g‘ri.</p>}
            <ul className="avt-mavzular">
              {mavzular.map((m) => (
                <li key={m.id}>
                  <div className="avt-mavzu-bosh">
                    <span>{m.nom}</span>
                    <b className={'avt-rang-' + foizRang(m.foiz)}>{m.foiz}%</b>
                  </div>
                  <div className="avt-chiziq" aria-hidden="true"><i className={foizRang(m.foiz)} style={{ width: m.foiz + '%' }} /></div>
                  <small>{m.javob}/{m.jami} savol yechgan{m.xato ? ` · ${m.xato} ta ochiq xato` : ''}</small>
                </li>
              ))}
            </ul>
            {!mavzuHammasi && t.mavzular.length > mavzular.length && (
              <button type="button" className="avt-tugma ikkinchi avt-yana" onClick={() => setMavzuHammasi(true)}>
                Barcha mavzular ({t.mavzular.length})
              </button>
            )}
          </>
        )}
      </section>

      {t.shablonlar.length > 0 && (
        <section className="avt-karta">
          <div className="avt-karta-bosh">
            <h2>Shablon testlari</h2>
            <small>{sanoq('otdi')} / {t.shablonlar.length} o‘tgan</small>
          </div>
          <div className="avt-shablonlar">
            {holatlar.map(({ s, h }) => (
              <span key={s.n} className={'avt-shablon ' + h} data-notr
                title={`${s.n}-shablon: ${s.javob}/${s.jami} savol, ${s.xato} ta xato`}
                aria-label={`${s.n}-shablon: ${s.javob} / ${s.jami} savol, ${s.xato} ta xato`}>
                {s.n}
              </span>
            ))}
          </div>
          <ul className="avt-izoh qator">
            <li><i className="otdi" /><span>o‘tgan · {sanoq('otdi')}</span></li>
            <li><i className="chala" /><span>chala · {sanoq('chala')}</span></li>
            <li><i className="yiqildi" /><span>{YIQILISH_XATO}+ xato · {sanoq('yiqildi')}</span></li>
            <li><i className="yoq" /><span>boshlanmagan · {sanoq('yoq')}</span></li>
          </ul>
        </section>
      )}

      <section className="avt-karta">
        <div className="avt-karta-bosh">
          <h2>Xato qilayotgan savollari</h2>
          {t.xatolar.length > 0 && <small>{t.xatolar.length >= 20 ? '20+' : t.xatolar.length} ta</small>}
        </div>
        {t.xatolar.length === 0 ? (
          <p className="avt-xira">Ochiq xato yo‘q.</p>
        ) : (
          <>
            <p className="avt-karta-izoh">Oxirgi javobi xato — ko‘p xato qilgani yuqorida</p>
            <div className="avt-xatolar">
              {xatolar.map((x) => (
                <article key={x.id} className="avt-xs">
                  <div className="avt-xs-bosh">
                    <span>{[x.shablon ? `${x.shablon}-shablon` : '', x.mavzu || ''].filter(Boolean).join(' · ') || 'Savol'}</span>
                    <b>{x.xato} marta xato</b>
                  </div>
                  <p data-notr>{tilda(x.matn, x.matnK)}</p>
                  {x.rasm && <img src={savolRasmUrl(x.rasm, { w: 480 })} alt="" loading="lazy" decoding="async" />}
                  {x.togri && (
                    <div className="avt-xs-togri">
                      <span>To‘g‘ri javob</span>
                      <div data-notr>{tilda(x.togri.matn, x.togri.matnK)}</div>
                    </div>
                  )}
                </article>
              ))}
            </div>
            {!xatoHammasi && t.xatolar.length > XATO_BOSH && (
              <button type="button" className="avt-tugma ikkinchi avt-yana" onClick={() => setXatoHammasi(true)}>
                Yana {t.xatolar.length - XATO_BOSH} ta savol
              </button>
            )}
          </>
        )}
      </section>

      {t.imtihonlar.length > 0 && (
        <section className="avt-karta">
          <div className="avt-karta-bosh">
            <h2>Imtihon rejimi</h2>
            <small>oxirgi {t.imtihonlar.length} ta</small>
          </div>
          <ul className="avt-imtihonlar">
            {t.imtihonlar.map((m) => (
              <li key={m.vaqt}>
                <span>{sanaVaqt(m.vaqt)}</span>
                <span><b>{m.jami - m.xato}/{m.jami}</b> to‘g‘ri</span>
                <span className={'avt-natija ' + (m.otdi ? 'otdi' : 'otmadi')}>{m.otdi ? 'O‘tdi' : 'O‘tmadi'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
