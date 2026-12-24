import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";

/**
 * Téléphone (F-348) : l'inscription suit la lecture, dans une pilule comme celle de
 * l'en-tête, à gauche du bouton de l'assistant. À poser en dernier dans le bloc qu'elle accompagne :
 * elle s'arrête avec lui.
 */
export function SignUpPill() {
  return (
    <div className="pointer-events-none sticky bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-20 flex pr-[6.75rem] pb-5 pl-4 sm:hidden">
      <span className="pointer-events-auto w-full max-w-[24rem] rounded-pill border border-white/60 bg-white/70 p-1.5 shadow-raised backdrop-blur-md">
        <ButtonLink
          href="/pro/inscription"
          size="lg"
          block
          className="whitespace-nowrap max-[23.5rem]:px-3 max-[21.5rem]:text-sm max-[21.5rem]:[&_svg]:hidden"
        >
          {fr.pro.landing.hero.signUp}
          <ArrowRight aria-hidden="true" className="size-4" />
        </ButtonLink>
      </span>
    </div>
  );
}
