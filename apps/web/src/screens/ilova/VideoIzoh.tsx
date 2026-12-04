import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Menu, ListChecks, ChevronRight, CheckCircle2, ArrowLeft } from 'lucide-react';
import { useOrqaga } from '../../orqaga';
import OrqagaTugma from '../../components/OrqagaTugma';
import AppSidebar from '../../components/AppSidebar';
import VideoTushuncha from '../../components/VideoTushuncha';
import { api, shablonVideoUrl, tarifniYangila } from '../../api';
import { IMKONIYAT_DARAJA, IMKONIYAT_TARIF, NAMUNA_SONIYA, TARIF_NOMI, tarifTaklif, useTarif } from '../../tarif/holat';
import { belgilanganlar } from '../../ilova/belgilanganlar';
import { shablonTestManzili } from '../ShablonIlova';
import '../../dashboard.css';
import '../../ilova/video-izoh.css';

/** Oxirigacha ko'rilgan video izohlar (shablon raqamlari) — ro'yxatdagi ✓ uchun, shu telefonda */
export const korilganIzohlar = belgilanganlar('video_izoh_korildi');

/** 1-shablon videosi hammaga to'liq ochiq (server ham shunday beradi — darslar.ts), qolgani Silver tarifidan */
export const izohOchiqmi = (shablon: number, daraja: number) => shablon === 1 || daraja >= IMKONIYAT_DARAJA.video;
export const IZOH_TARIFI = TARIF_NOMI[IMKONIYAT_TARIF.video];

/**
 * Testlarga video izohlar: bitta shablonning video izohi (2026-12-05, ilova: O'rganish → Testlarga video izohlar).
 * Test oynasidagi "Video" bilan bir xil: tarifi yetmasa 20 soniyalik namuna, so'ng tarif taklifi; oxirigacha ko'rilsa
 * shablon sharhi coini (har shablon bir marta, server hisoblaydi). Pastda — shu shablon testi va keyingi video.
 */
export default function VideoIzoh() {
  const { n } = useParams();
  const shablon = Number(n);
  const nav = useNavigate();
  const orqaga = useOrqaga('/video-izohlar');
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<{ shablon: number; v: number }[] | null>(null);
  const [err, setErr] = useState('');
  const tarif = useTarif();
  const korilgan = korilganIzohlar.useBelgilar();
  const kontent = useRef<HTMLDivElement>(null);

  useEffect(() => {
    tarifniYangila();
    api.shablonVideolar()
      .then((r) => setList(r.list || []))
      .catch((e: any) => { setErr(e?.message || 'Yuklab bo‘lmadi'); setList([]); });
  }, []);
  // "Keyingi video izoh" — shu sahifaning o'zi qoladi, faqat raqam o'zgaradi: yuqoridan boshlansin
  useEffect(() => { kontent.current?.scrollTo({ top: 0 }); }, [shablon]);

  const i = list ? list.findIndex((x) => x.shablon === shablon) : -1;
  const joriy = i >= 0 ? list![i] : null;
  const keyingi = i >= 0 ? list![i + 1] : undefined;
  const ochiq = izohOchiqmi(shablon, tarif.daraja);

  return (
    <div className="db">
      <AppSidebar active="/video-izohlar" open={open} onClose={() => setOpen(false)} />
      <div className="db-main">
        <header className="db-top">
          <button className="db-burger" onClick={() => setOpen(true)} aria-label="Menyu"><Menu size={22} /></button>
          <OrqagaTugma className="adm-back" onClick={orqaga} />
        </header>
        <div className="db-content vi-sahifa" ref={kontent}>
          <h1 className="vi-nom">{shablon}-shablon video izohi</h1>
          {err && <div className="adm-err">{err}</div>}
          {list === null && <div className="adm-empty">Yuklanmoqda…</div>}
          {list && !joriy && !err && <div className="adm-empty">Bu shablon uchun video izoh hali qo‘shilmagan.</div>}
          {joriy && (
            <>
              <VideoTushuncha
                key={joriy.shablon + ':' + joriy.v}
                src={shablonVideoUrl(joriy.shablon, joriy.v)}
                namuna={ochiq ? undefined : NAMUNA_SONIYA}
                onNamunaTugadi={() => tarifTaklif('video', NAMUNA_SONIYA)}
                onTugadi={() => {
                  korilganIzohlar.belgila(joriy.shablon);
                  api.shablonVideoKorildi(joriy.shablon).catch(() => {});
                }}
              />
              {korilgan.has(joriy.shablon) && (
                <div className="vi-korildi-belgi"><CheckCircle2 size={17} /> Video ko‘rildi</div>
              )}
              <p className="vi-tavsif">
                {shablon}-shablon testidagi savollarning izohi. Videoni ko‘rib bo‘lgach, shu shablon testini yechib
                bilimingizni tekshiring.
                {!ochiq && <> To‘liq video <b>{IZOH_TARIFI}</b> tarifida ochiladi.</>}
              </p>
            </>
          )}

          {list && (
            <div className="vi-oxiri">
              <button type="button" className="vi-tugma asosiy" onClick={() => nav(shablonTestManzili(shablon))}>
                <ListChecks size={22} />
                <span>{shablon}-shablon testini yechish<small>Imtihon tartibida</small></span>
                <ChevronRight size={20} />
              </button>
              {keyingi ? (
                <button type="button" className="vi-tugma" onClick={() => nav('/video-izohlar/' + keyingi.shablon, { replace: true })}>
                  <span>Keyingi video izoh<small>{keyingi.shablon}-shablon</small></span>
                  <ChevronRight size={20} />
                </button>
              ) : (
                <button type="button" className="vi-tugma" onClick={orqaga}>
                  <ArrowLeft size={20} />
                  <span>Video izohlar ro‘yxatiga qaytish</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
