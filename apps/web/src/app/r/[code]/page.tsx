import { VISIT_CONFIRMATION_CODE, parisDateTime } from "@menao/core";
import type { Metadata } from "next";
import { z } from "zod";
import { WallCalendar } from "@/components/objects/wall-calendar";
import { LinkShell } from "@/components/project/link-shell";
import { VisitBoard } from "@/components/project/visit-confirmation";
import { TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDayLong, formatTime } from "@/lib/format";
import { solidHyphens } from "@/lib/site/typography";
import { mustRead } from "@/lib/supabase/must-read";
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
  const data = VISIT_CONFIRMATION_CODE.test(code)
    ? await mustRead(() => createPublicClient().rpc("visit_confirmation", { p_code: code }))
    : null;
  const parsed = viewSchema.safeParse(data);

  if (!parsed.success) {
    return (
      <LinkShell wall>
        <div className="mx-auto grid w-full max-w-lg justify-items-center gap-7 md:pt-[5vh]">
          <WallCalendar iso={null} className="w-[min(12rem,48vw)]" />
          <section className="flex w-full flex-col items-center gap-3 rounded-[1.625rem] bg-surface p-6 text-center shadow-[0_1.75rem_3.5rem_-1.75rem_rgb(60_40_10/0.55)] sm:p-8">
            <h1 className="font-display text-[1.75rem] leading-[1.1] font-bold tracking-[-0.03em]">
              {t.goneTitle}
            </h1>
            <p className="text-label">{solidHyphens(t.goneText)}</p>
            <TextLink href="/mon-espace">{t.space}</TextLink>
          </section>
        </div>
      </LinkShell>
    );
  }

  const view = parsed.data;
  const artisan = view.artisan ?? t.someone;
  const day = formatDayLong(parisDateTime(new Date(view.rendez_vous)).date);
  const place = view.commune ? ` ${t.where(view.commune)}` : "";
  return (
    <LinkShell wall>
      <VisitBoard
        code={code}
        artisan={artisan}
        iso={view.rendez_vous}
        title={t.title(artisan)}
        when={`${t.when(day, formatTime(view.rendez_vous))}${place}`}
        state={view.annule ? "annule" : view.ouvert ? "ouvert" : "ferme"}
        initial={view.reponse}
      />
    </LinkShell>
  );
}
