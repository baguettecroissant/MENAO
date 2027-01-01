import { skyMoment } from "@menao/core";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignOutForm } from "@/components/auth/sign-out-form";
import { Logo } from "@/components/brand/logo";
import { facadeOf } from "@/components/commercial/street/facades";
import { ShopFront } from "@/components/commercial/street/street";
import { fr } from "@/i18n/fr";
import { appTheme } from "@/lib/fonts";
import { teamContext } from "@/lib/artisan/space";

const t = fr.pro.team.suspended;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

/**
 * Membre d'une équipe (F-89, ADR 0240) dont l'accès est suspendu (formule réduite ou choix du
 * patron) : rien de l'entreprise n'est lisible, le patron peut le réactiver depuis « Mon équipe ».
 */
export default async function SuspendedAccessPage() {
  const team = await teamContext();
  if (!team?.suspended) redirect("/pro/tableau-de-bord");
  return (
    <div className={`${appTheme} flex min-h-dvh flex-col bg-background`}>
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-3xl items-center gap-3 px-4">
          <Logo />
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-12">
        {/* L'atelier de l'entreprise, rideau baissé (F-358). */}
        <section className="flex flex-col items-center gap-5 overflow-clip rounded-[1.625rem] bg-surface pb-8 text-center shadow-card sm:pb-10 [&>:not(:first-child)]:mx-5 [&>:not(:first-child)]:max-w-md">
          <span className="block w-full">
            <ShopFront
              name={team.company ?? ""}
              facade={facadeOf(null)}
              lift={0}
              moment={skyMoment(new Date())}
            />
          </span>
          <h1 className="font-display text-[1.75rem] leading-tight font-bold tracking-tight sm:text-[2rem]">
            {t.heading}
          </h1>
          <p className="text-base leading-relaxed text-label">{t.text(team.company)}</p>
          <p className="rounded-2xl bg-background p-4 text-label">
            {t.contact}{" "}
            <a
              href={`mailto:${t.email}`}
              className="font-semibold text-foreground underline-offset-2 hover:underline"
            >
              {t.email}
            </a>
            .
          </p>
          <SignOutForm>
            <button
              type="submit"
              className="inline-flex min-h-touch items-center rounded-full border border-border bg-surface px-5 font-semibold hover:bg-background"
            >
              {fr.mySpace.signOut}
            </button>
          </SignOutForm>
        </section>
      </main>
    </div>
  );
}
