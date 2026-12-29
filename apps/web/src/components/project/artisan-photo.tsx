import { companyInitials, isLogoImagePath, tradeImageOf } from "@menao/core";
import { LogoMark } from "@/components/brand/logo";
import { fr } from "@/i18n/fr";

/** Photo de l'artisan en grand (cartes et fiche) ; à défaut, dégradé MENAO et initiales. */
export function ArtisanPhoto({
  url,
  name,
  className = "",
  initialsClassName = "text-4xl",
}: {
  url: string | null;
  name: string;
  className?: string;
  initialsClassName?: string;
}) {
  // Image de son métier (F-471) : dite d'illustration dès que le cadre est assez grand pour le lire.
  if (url && tradeImageOf(url)) {
    return (
      <div className={`@container relative overflow-hidden bg-primary-softer ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- images non optimisées par Vercel (spec §4.4) */}
        <img src={url} alt="" className="size-full object-cover" />
        <span className="absolute right-2 bottom-2 hidden rounded-md bg-black/60 px-2 py-1 text-[0.6875rem] font-semibold text-white @min-[8rem]:block">
          {fr.tradeCover.mark}
        </span>
      </div>
    );
  }
  if (url) {
    // Logo (ADR 0357) : en entier sur fond blanc, avec assez de marge pour tenir dans un rond.
    const fit = isLogoImagePath(url) ? "bg-white object-contain p-[14%]" : "object-cover";
    // eslint-disable-next-line @next/next/no-img-element -- images non optimisées par Vercel (spec §4.4)
    return <img src={url} alt="" className={`${fit} ${className}`} />;
  }
  const initials = companyInitials(name);
  // Dans un grand cadre (cartes, fiche) : initiales dans un médaillon blanc et toit du logo en
  // filigrane ; dans une pastille (messages, menus), les initiales seules.
  return (
    <div
      aria-hidden="true"
      className={`@container relative flex items-center justify-center overflow-hidden bg-[linear-gradient(135deg,#dfe6fe_0%,#b9c7fc_55%,#8ea4fb_100%)] ${className}`}
    >
      <LogoMark
        tone="white"
        className="absolute -right-[6%] -bottom-[14%] hidden w-1/2 opacity-30 @min-[8rem]:block"
      />
      <span
        className={`relative flex items-center justify-center font-medium tracking-tight text-primary-strong @min-[8rem]:size-24 @min-[8rem]:rounded-full @min-[8rem]:bg-white/80 @min-[8rem]:shadow-card @min-[8rem]:ring-8 @min-[8rem]:ring-white/30 ${initialsClassName}`}
      >
        {initials}
      </span>
    </div>
  );
}
