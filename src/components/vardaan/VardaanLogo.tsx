export const VARDAAN_LOGO_SRC =
  '/assets/aistudio/WhatsApp_Image_2026-09-03_at_02.49.00_8a124f77.jpeg';

interface VardaanLogoProps {
  /**
   * 'header' renders the emblem from the official logo paired with a clean
   * single-line wordmark that stays sharp inside a 64px top bar.
   * 'full' renders the complete uncropped official logo (emblem + full text).
   */
  variant?: 'header' | 'full';
  className?: string;
}

export function VardaanLogo({
  variant = 'header',
  className = '',
}: VardaanLogoProps) {
  if (variant === 'full') {
    return (
      <span className={`inline-flex items-center shrink-0 select-none ${className}`.trim()}>
        <img
          src={VARDAAN_LOGO_SRC}
          alt="Vardaan Health Care – Healing, Caring, Protecting"
          className="h-28 w-28 object-contain mix-blend-multiply"
          decoding="async"
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none ${className}`.trim()}
    >
      <span className="relative h-11 w-11 shrink-0 overflow-hidden">
        <img
          src={VARDAAN_LOGO_SRC}
          alt=""
          aria-hidden="true"
          className="h-full w-full object-contain object-top origin-top scale-[1.72] -translate-y-1 mix-blend-multiply"
          decoding="async"
        />
      </span>
      <span className="text-[19px] inline-flex items-baseline gap-1 leading-none tracking-tight whitespace-nowrap">
        <span className="font-bold text-[#0C4170]">Vardaan</span>
        <span className="font-semibold text-[#0F766E]">Health</span>
      </span>
    </span>
  );
}
