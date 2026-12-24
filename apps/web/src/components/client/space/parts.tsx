import { tradeDomain } from "@menao/core";
import { tradeColor } from "@menao/ui-tokens";
import { TRADE_IMAGES } from "@/lib/site/images";

/** Photo réduite d'un métier (public/images/metiers), ou null. */
export function tradePhoto(code: string | null | undefined): string | null {
  const image = code ? TRADE_IMAGES[code] : undefined;
  return image ? image.replace(/\.webp$/, "-400.webp") : null;
}

/** Pastille du métier, à sa couleur (F-237) : le domaine (« Plomberie »), sinon le libellé. */
export function TradePill({
  code,
  label,
  small = false,
  className = "",
}: {
  code: string | null | undefined;
  label?: string | null;
  small?: boolean;
  className?: string;
}) {
  const text = tradeDomain(code) ?? label;
  if (!text) return null;
  const { fg, bg } = tradeColor(code);
  return (
    <span
      style={{ color: fg, backgroundColor: bg }}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full font-bold whitespace-nowrap ${
        small ? "px-2 py-0.5 text-[0.71875rem]" : "px-2.5 py-1 text-[0.78125rem]"
      } ${className}`}
    >
      <span aria-hidden="true" className="size-[7px] rounded-full bg-current" />
      {text}
    </span>
  );
}
