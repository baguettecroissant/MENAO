import type { CommercialCard } from "@menao/validation";
import { ArrowRight, Mail, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { EdgeBands } from "@/components/auth/edge-bands";
import { Logo } from "@/components/brand/logo";
import { Ceiling } from "@/components/pro-landing/edges";
import { SunnyWall } from "@/components/site-decors/wall/sunny-wall";
import { TextLink, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { roleTitle } from "@/lib/commercial/role-title";
import type { AnyRoute } from "@/lib/route";
import symbol from "./assets/symbole-relief.webp";
import { SaveContact } from "./save-contact";

const t = fr.commercialCard;
/** Haut du mur, étendu par l'iPhone derrière l'heure. */
const WALL_TOP = "#e5d2b2";

/**
 * Page profil d'un commercial (F-445, ADR 0608) : la suite de sa carte de visite, sur le même mur
 * enduit, avec le symbole creusé dedans. Le contact d'abord, puis l'inscription à son code.
 */
export function CommercialCardPage({ card }: { card: CommercialCard }) {
  const actions = [
    card.phone && { href: `tel:${card.phone}`, label: t.call, Icon: Phone },
    card.phone && { href: `sms:${card.phone}`, label: t.message, Icon: MessageCircle },
    card.email && { href: `mailto:${card.email}`, label: t.email, Icon: Mail },
  ].filter((a) => !!a);

  return (
    <main
      className="app-nette flex min-h-dvh flex-1 flex-col"
      data-edge-top={WALL_TOP}
      data-edge-bottom="#ffffff"
    >
      <EdgeBands />
      <SunnyWall className="flex flex-1 flex-col md:justify-center">
        <Ceiling color={WALL_TOP} />
        <div className="mx-auto flex w-full max-w-[72rem] flex-1 flex-col md:grid md:flex-none md:grid-cols-[1.15fr_1fr] md:items-center md:gap-12 md:px-10 md:py-16 3xl:max-w-[104rem] 3xl:gap-24">
          <header className="relative flex min-h-[18.5rem] flex-1 flex-col px-6 pt-7 pb-13 md:min-h-[30rem] md:flex-none md:px-0 md:pt-0 md:pb-0">
            <Link href="/" className={`self-start rounded-sm ${focusRing}`}>
              <Logo className="text-[1.375rem] md:text-[1.75rem] 3xl:text-[2.5rem]" />
            </Link>
            {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
            <img
              src={symbol.src}
              alt=""
              width={640}
              height={515}
              className="pointer-events-none absolute top-14 right-6 w-[min(32vw,9rem)] md:static md:mt-14 md:w-[15rem] 3xl:mt-20 3xl:w-[23rem]"
            />
            <div className="mt-auto pt-26 md:pt-12">
              <h1 className="font-display text-[clamp(2.75rem,14.5vw,4.5rem)] leading-[0.94] font-bold tracking-[-0.045em] text-foreground md:text-[clamp(3.5rem,6.4vw,5.75rem)] 3xl:text-[8.75rem]">
                {card.lastName ? (
                  <>
                    <span className="block">{card.firstName}</span>{" "}
                    <span className="block">{card.lastName}</span>
                  </>
                ) : (
                  card.firstName
                )}
              </h1>
              <p className="mt-3 text-lg font-medium text-foreground/85 md:mt-5 md:text-xl 3xl:mt-8 3xl:text-3xl">
                {roleTitle(t, card)}
              </p>
            </div>
          </header>

          <div className="relative -mt-8 flex flex-col gap-3 rounded-t-[2rem] bg-surface px-5 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:mt-0 md:rounded-[2rem] md:p-7 md:shadow-[0_2.5rem_5rem_-2.5rem_rgb(60_40_10/0.6)] 3xl:[zoom:1.4]">
            <SaveContact href={`/p/${card.code}/contact.vcf`} label={t.save} />
            {actions.length > 0 && (
              <ul className="grid auto-cols-fr grid-flow-col gap-2.5">
                {actions.map(({ href, label, Icon }) => (
                  <li key={label}>
                    <a
                      href={href}
                      className={`flex h-19 flex-col items-center justify-center gap-1.5 rounded-[1.375rem] bg-background text-sm font-medium text-foreground transition active:scale-[0.98] ${focusRing}`}
                    >
                      <Icon aria-hidden="true" className="size-5.5" strokeWidth={1.9} />
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href={`/pro/inscription?p=${card.code}` as AnyRoute}
              className={`group flex items-center justify-between gap-4 rounded-[1.625rem] bg-primary-softer px-5 py-4.5 transition active:scale-[0.98] ${focusRing}`}
            >
              <span className="flex flex-col gap-0.5">
                <span className="font-display text-[1.3125rem] leading-tight font-semibold tracking-[-0.02em] text-primary-strong">
                  {t.signUp}
                </span>
                <span className="text-[0.9375rem] text-label">{t.signUpText(card.firstName)}</span>
              </span>
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
                <ArrowRight aria-hidden="true" className="size-5.5" />
              </span>
            </Link>
            <TextLink
              href={`/pro/rejoindre?p=${card.code}` as AnyRoute}
              className="mt-1 self-center py-1.5 text-[0.9375rem]"
            >
              {t.discover}
            </TextLink>
          </div>
        </div>
      </SunnyWall>
    </main>
  );
}
