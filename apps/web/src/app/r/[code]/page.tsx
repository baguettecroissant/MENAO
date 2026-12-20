import { VISIT_CONFIRMATION_CODE, parisDateTime } from "@menao/core";
import type { Metadata } from "next";
import { z } from "zod";
import { LinkShell } from "@/components/project/link-shell";
import { VisitConfirmationAnswer } from "@/components/project/visit-confirmation";
import { sheetCard } from "@/components/pro/sheet";
import { TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDayLong, formatTime } from "@/lib/format";
import { createPublicClient } from "@/lib/supabase/public";

const t = fr.visitConfirmation;

// Lien personnel : jamais indexé, jamais mis en cache.
export const metadata: Metadata = {
  title: `${t.metaTitle} — MENAO`,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

/** Ce que la base montre du rendez-vous (visit_confirmation) : le strict nécessaire. */
const viewSchema = z.object({
  artisan: z.string().nullable(),
  rendez_vous: z.string(),
  commune: z.string().nullable(),
  reponse: z.enum(["confirme", "a_decaler"]).nullable(),
  ouvert: z.boolean(),
  annule: z.boolean(),
});

/**
 * Lien du rappel de la veille (F-333, ADR 0516), sans connexion : l'artisan, le jour, l'heure et la
 * commune, puis « Je confirme » ou « Je dois décaler ». Hors coque du site, rien d'indexé.
 */
export default async function VisitConfirmationPage({ params }: PageProps<"/r/[code]">) {
  const { code } = await params;
  const { data } = VISIT_CONFIRMATION_CODE.test(code)
    ? await createPublicClient().rpc("visit_confirmation", { p_code: code })
    : { data: null };
  const parsed = viewSchema.safeParse(data);

  if (!parsed.success) {
    return (
      <LinkShell>
        <section className={`${sheetCard} mx-auto w-full max-w-lg text-center`}>
          <h1 className="text-xl font-bold">{t.goneTitle}</h1>
          <p className="text-sm text-label">{t.goneText}</p>
          <TextLink href="/mon-espace">{t.space}</TextLink>
        </section>
      </LinkShell>
    );
  }

  const view = parsed.data;
  const artisan = view.artisan ?? t.someone;
  const day = formatDayLong(parisDateTime(new Date(view.rendez_vous)).date);
  return (
    <LinkShell>
      <section className={`${sheetCard} mx-auto w-full max-w-lg`}>
        <header className="flex flex-col gap-1.5">
          <h1 className="font-display text-[1.75rem] leading-tight font-bold tracking-[-0.02em]">
            {t.title(artisan)}
          </h1>
          <p className="text-lg text-label first-letter:uppercase">
            {t.when(day, formatTime(view.rendez_vous))}
            {view.commune ? ` ${t.where(view.commune)}` : ""}
          </p>
        </header>
        {view.annule ? (
          <div className="flex flex-col gap-1.5">
            <h2 className="text-lg font-bold">{t.cancelledTitle}</h2>
            <p className="text-sm text-label">{t.cancelledText}</p>
            <TextLink href="/mon-espace">{t.space}</TextLink>
          </div>
        ) : view.ouvert ? (
          <VisitConfirmationAnswer code={code} artisan={artisan} initial={view.reponse} />
        ) : (
          <div className="flex flex-col gap-1.5">
            <h2 className="text-lg font-bold">{t.closedTitle}</h2>
            <p className="text-sm text-label">{t.closedText}</p>
            <TextLink href="/mon-espace">{t.space}</TextLink>
          </div>
        )}
      </section>
    </LinkShell>
  );
}
