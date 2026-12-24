import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { CallbackLink } from "./callback-link";
import { SHOTS } from "../decors/page/shots";
import "./landing.css";

const t = fr.pro.landing;

const shot = SHOTS.roomEvening;

/** Bouton blanc sur la nuit. */
export const FINAL_BUTTON =
  "group inline-flex min-h-13 items-center justify-center gap-2 rounded-button bg-white px-7 text-base font-bold whitespace-nowrap text-[#14226b] transition hover:bg-[#eef2ff] focus-visible:ring-4 focus-visible:ring-white/50 focus-visible:outline-none";

/**
 * Appel final des pages Pro (F-348) : la pièce du chantier, terminée, le soir. La photo garde ses
 * proportions en bas du bloc ; au-dessus, la couleur du mur continue.
 */
export function FinalScene({
  id,
  action,
}: {
  id: string;
  /** Bouton d'inscription à la place du lien simple (code suivi des campagnes, ADR 0266). */
  action?: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      data-head="light"
      className="relative isolate overflow-clip rounded-t-[2rem] bg-[#232b36] text-white sm:rounded-t-[3rem]"
    >
      <picture>
        <source media="(min-width: 48rem)" srcSet={shot.wide.src} />
        <img
          src={shot.tall.src}
          alt=""
          loading="lazy"
          decoding="async"
          className="pl-parallax absolute inset-0 -z-10 size-full object-cover object-bottom max-md:top-auto max-md:h-[max(44rem,100svh)] max-md:mask-t-from-72%"
        />
      </picture>
      <div className="mx-auto flex min-h-[max(60rem,234vw)] max-w-5xl flex-col items-center gap-5 px-5 pt-20 text-center md:min-h-[58rem] lg:min-h-[max(50rem,min(70vw,128svh))] lg:gap-7 lg:pt-24">
        <h2
          id={id}
          className="pl-rise text-[clamp(2.375rem,10.4vw,3.25rem)] leading-[1.02] font-bold tracking-[-0.04em] text-balance lg:text-[clamp(3.75rem,5.6vw,5.5rem)]"
        >
          {frenchSpacing(t.finalTitle)}
        </h2>
        <p className="max-w-2xl text-lg leading-snug text-balance lg:text-[1.375rem]">
          {frenchSpacing(t.finalText)}
        </p>
        <div className="mt-2 flex flex-col items-center gap-3 sm:flex-row">
          {action ?? (
            <Link href="/pro/inscription" className={FINAL_BUTTON}>
              {t.hero.signUp}
              <ArrowRight
                aria-hidden="true"
                className="size-4 transition-transform group-hover:translate-x-0.5"
              />
            </Link>
          )}
          <CallbackLink tone="dark" />
        </div>
        <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 font-medium">
          {t.finalReassurance.map((item) => (
            <li key={item} className="flex items-center gap-2">
              <Check aria-hidden="true" strokeWidth={3} className="size-4 text-[#8ff0c2]" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
