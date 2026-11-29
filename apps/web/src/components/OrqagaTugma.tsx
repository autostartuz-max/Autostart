import { ChevronLeft } from 'lucide-react';
import { orqagaYozuvi } from '../orqaga';

/**
 * Yagona "‹ Orqaga" tugmasi (2026-11-30, @Hisobchi: "orqaga qaytish ikonkalarini hamma menyuda bir xil
 * qilsak" — namuna Amaliy mashg'ulotlardagi oq tugma). Ilovada hamma ekranda bir xil ko'rinadi
 * (theme.css → html.cap .orqaga-tugma); saytda sahifaning o'z klassi (className: adm-back, back, ...)
 * bilan avvalgidek chiziladi.
 */
export default function OrqagaTugma({ onClick, className, yozuv }: {
  onClick: () => void;
  /** Saytdagi ko'rinish uchun sahifaning eski klassi */
  className?: string;
  /** Standart: ilovada "Orqaga", saytda "Bosh sahifa" */
  yozuv?: string;
}) {
  return (
    <button type="button" className={'orqaga-tugma' + (className ? ' ' + className : '')} onClick={onClick}>
      <ChevronLeft aria-hidden="true" />
      <span>{yozuv ?? orqagaYozuvi()}</span>
    </button>
  );
}
