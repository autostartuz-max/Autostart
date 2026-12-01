/** Coin belgisi: oltinrang tanga, ichida "A" (Autostart). Profil, reyting, test oynasi va tabrikda bir xil */
export function Tanga({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#e0a100" />
      <circle cx="12" cy="11.4" r="9.6" fill="#ffd23f" />
      <circle cx="12" cy="11.4" r="7.4" fill="none" stroke="#e8ae00" strokeWidth="1.2" />
      <path d="M12 6.6 15.6 16h-2.1l-.7-2h-1.6l-.7 2H8.4Zm0 3.4-.6 2.3h1.2Z" fill="#9a6400" />
    </svg>
  );
}

/** Minglar bo'sh joy bilan: 1500 → "1 500" */
export const raqam = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
