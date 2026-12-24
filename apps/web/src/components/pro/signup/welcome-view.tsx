import { ArrowRight, Check, Clock, MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { Alert, ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { suiteHref } from "@/lib/artisan/guide";
import { SignupFrame } from "./signup-frame";
import "./welcome.css";

const t = fr.pro.signUp.welcome;
const b = t.blocks;

/** Initiales de l'entreprise pour l'aperçu de la fiche (« Plomberie des Oliviers » → « PO »). */
function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter((w) => w.length > 2 && !/^(des|les|aux|sur)$/i.test(w))
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join("") || "M"
  );
}

/**
 * « Votre profil est créé » (F-348) : la porte bleue s'ouvre sur la cour, l'enseigne de l'artisan
 * pend devant (sur téléphone, elle est dans la fiche) ; à côté, ce qu'il reste à faire.
 */
export function WelcomeView({
  name,
  trades,
  zone,
  sirene,
  blocks,
  kbisVerified,
}: {
  name: string;
  trades: readonly string[];
  zone: { place: string; km: number } | null;
  sirene: keyof typeof t.sirene | null;
  /** Les trois blocs du parcours guidé (ADR 0373), avec leur durée en minutes. */
  blocks: { charte: number; documents: { count: number; minutes: number }; profil: number };
  kbisVerified: boolean;
}) {
  return (
    <SignupFrame scene="open">
      <div className="flex flex-col gap-3">
        <h1 className="su-title">{t.title}</h1>
        <p className="text-base leading-relaxed text-pretty text-label lg:text-[1.0625rem]">
          {t.lead}
        </p>
      </div>

      {sirene && <Alert tone="info">{t.sirene[sirene]}</Alert>}

      <section className="sw-sign">
        <span aria-hidden="true" className="sw-initials">
          {initials(name)}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="sw-name">{name}</span>
          <span className="sw-trades">{trades.join(" · ")}</span>
          {zone && (
            <span className="sw-zone">
              <MapPin aria-hidden="true" className="size-[1.1em] shrink-0" />
              {t.zone(zone.place, zone.km)}
            </span>
          )}
        </span>
        <span className="sw-tag">
          <Clock aria-hidden="true" className="size-[1.05em]" />
          {t.toVerify}
        </span>
      </section>

      <section className="sw-next">
        <h2>{t.nextTitle}</h2>
        <p className="mt-2 flex items-center gap-2 text-[0.9375rem] font-semibold text-primary-strong">
          <Clock aria-hidden="true" className="size-4 shrink-0" />
          {t.duration}
        </p>
        <ol>
          <Block n={1} title={b.charterTitle} minutes={b.minutes(blocks.charte)}>
            {b.charterText}
          </Block>
          <Block
            n={2}
            title={b.documentsTitle(blocks.documents.count)}
            minutes={b.minutes(blocks.documents.minutes)}
          >
            {b.documentsText}
            {kbisVerified && (
              <span className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-success">
                <Check aria-hidden="true" className="size-4 shrink-0" strokeWidth={3} />
                {b.kbisDone}
              </span>
            )}
          </Block>
          <Block n={3} title={b.profilTitle} minutes={b.minutes(blocks.profil)}>
            {b.profilText}
          </Block>
        </ol>
        <p className="text-[0.9375rem] leading-relaxed text-label">{t.skipHint}</p>
      </section>

      <div className="su-foot">
        <ButtonLink href={suiteHref()} size="lg" block className="rounded-full">
          {t.cta}
          <ArrowRight aria-hidden="true" className="size-5" />
        </ButtonLink>
        <p className="mt-2 text-center text-[0.9375rem] text-label">{t.later}</p>
      </div>
    </SignupFrame>
  );
}

/** Un des trois blocs de la suite : numéro, titre, ce qu'il contient, durée indicative. */
function Block({
  n,
  title,
  minutes,
  children,
}: {
  n: number;
  title: string;
  minutes: string;
  children: ReactNode;
}) {
  return (
    <li className="sw-block">
      <span aria-hidden="true" className="sw-number">
        {n}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-semibold">{title}</span>
        <span className="text-[0.9375rem] leading-relaxed text-label">{children}</span>
      </span>
      <span className="shrink-0 pt-0.5 text-sm font-semibold text-label">{minutes}</span>
    </li>
  );
}
