import tenue from "@/components/objects/assets/tenue.webp";
import { fr } from "@/i18n/fr";

/** Ensemble de chantier MENAO (récompense du niveau 5) : veste et pantalon, logo brodé (F-354). */
export function OutfitIllustration({ className = "h-24" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4)
    <img
      src={tenue.src}
      alt={fr.pro.grade.outfitAlt}
      decoding="async"
      className={`w-auto object-contain drop-shadow-[0_6px_10px_rgb(17_23_40/0.22)] ${className}`}
    />
  );
}
