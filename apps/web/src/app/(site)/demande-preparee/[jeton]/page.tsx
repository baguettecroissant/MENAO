import { roleFromAppMetadata, signupPending } from "@menao/core";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AccountStep } from "@/app/recherche/[id]/envoyer/account-step";
import { PaperSheet } from "@/components/objects/paper-sheet";
import { LostScene } from "@/components/site-decors/lost/lost-scene";
import { RequestsSoon } from "@/components/site/launch-notice";
import { Alert, ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { appTheme } from "@/lib/fonts";
import { oauthProviders } from "@/lib/auth/oauth";
import { getRequestsOpening } from "@/lib/launch";
import { matchArtisans } from "@/lib/project/artisans";
import { preparedRequestPath, sendPagePath } from "@/lib/project/paths";
import {
  continueWithProviderForPreparedRequest,
  signInForPreparedRequest,
  signUpForPreparedRequest,
} from "@/lib/project/request-actions";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";

const t = fr.search.prepared;
const TOKEN = /^[0-9a-f]{64}$/;

export const metadata: Metadata = {
  title: `${t.metaTitle} — MENAO`,
  robots: { index: false },
  // Le jeton du lien ne part jamais vers un autre site.
  referrer: "no-referrer",
};

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Projet rattaché au compte : la page d'envoi avec les 3 premiers artisans du classement, déjà
 * choisis (modifiables) ; les critères d'abord si la commune ou le métier manque ; la liste des
 * artisans (et la demande à l'équipe) s'il n'y en a aucun.
 */
async function nextStep(supabase: Client, projectId: string): Promise<string> {
  // Lien rouvert après l'envoi : la demande se suit dans l'espace client.
  const { data: project } = await supabase
    .from("projects")
    .select("status")
    .eq("id", projectId)
    .maybeSingle();
  if (project && project.status !== "brouillon" && project.status !== "criteres_valides") {
    return "/mon-espace";
  }
  const { error } = await supabase.rpc("validate_project_criteria", { p_project_id: projectId });
  if (error) return `/recherche/${projectId}`;
  const matches = await matchArtisans(supabase, projectId, 3);
  if (!matches?.length) return `/recherche/${projectId}/artisans`;
  return sendPagePath(
    projectId,
    matches.map((m) => m.artisan_id),
  );
}

function Expired() {
  return (
    <LostScene
      title={t.expiredTitle}
      text={t.expired}
      actions={
        <>
          <ButtonLink href="/">{t.newRequest}</ButtonLink>
          <ButtonLink href="/connexion" variant="secondary">
            {t.signIn}
          </ButtonLink>
        </>
      }
    />
  );
}

/**
 * Demande de travaux préparée au téléphone par Manon (F-77, ADR 0227), ouverte depuis l'e-mail.
 * Compte particulier connecté : le projet lui est rattaché (jeton de transfert), puis la page
 * d'envoi. Sinon : la demande et la création du compte (ou la connexion), pré-remplies avec les
 * coordonnées dictées ; le lien de confirmation ramène ici.
 */
export default async function PreparedRequestPage({
  params,
}: PageProps<"/demande-preparee/[jeton]">) {
  const { jeton } = await params;
  if (!TOKEN.test(jeton)) notFound();
  // Demandes fermées jusqu'à la date d'ouverture (ADR 0387, 0501).
  const opening = await getRequestsOpening();
  if (!opening.open) {
    return (
      <main>
        <RequestsSoon opensAt={opening.opensAt} />
      </main>
    );
  }
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();

  if (auth && !auth.claims.is_anonymous) {
    if (roleFromAppMetadata(auth.claims.app_metadata) !== "particulier") {
      return (
        <main className="mx-auto w-full max-w-xl px-4 py-16">
          <Alert tone="error">{fr.search.request.notParticulier}</Alert>
        </main>
      );
    }
    // Compte Google ou Apple à finaliser (ADR 0108) : CGU d'abord, puis retour ici.
    if (signupPending(auth.claims.app_metadata)) {
      redirect(
        `/finaliser-compte?next=${encodeURIComponent(preparedRequestPath(jeton))}` as AnyRoute,
      );
    }
    const { data: projectId, error } = await supabase.rpc("claim_project", { p_token: jeton });
    if (error || !projectId) return <Expired />;
    redirect((await nextStep(supabase, projectId)) as AnyRoute);
  }

  const { data } = await supabase.rpc("voice_work_request_preview", { p_token: jeton });
  const preview = data?.[0];
  if (!preview) return <Expired />;
  const place = [preview.trade_label, preview.ville_nom].filter(Boolean).join(" · ");
  // Lien de l'e-mail « C'est ouvert » (ADR 0501) : projet gardé sans coordonnées dictées.
  const firstName = (preview.first_name as string | null) ?? null;
  const phone = (preview.phone as string | null) ?? null;

  // Refonte « Nette » (ADR 0257) : la demande à gauche, le compte à droite, polices Inter.
  return (
    <main className={`${appTheme} bg-background`}>
      <div className="mx-auto grid w-full max-w-5xl items-start gap-8 px-4 py-8 sm:px-6 sm:py-14 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <h1 className="text-[2rem] leading-[1.05] font-bold tracking-tight sm:text-[2.75rem]">
              {firstName ? t.title(firstName) : t.titleOpening}
            </h1>
            <p className="text-[0.9375rem] leading-relaxed text-label sm:text-base">
              {firstName ? t.intro : t.introOpening}
            </p>
          </div>
          {(preview.summary || place) && (
            // Ce que Manon a noté au téléphone, sur une feuille.
            <PaperSheet
              as="section"
              className="flex flex-col gap-2 py-7 pr-6 pl-9 sm:py-9 sm:pr-9 sm:pl-14"
            >
              <h2 className="font-display text-xl font-bold tracking-tight">{t.project}</h2>
              {place && <p className="font-semibold">{place}</p>}
              {preview.summary && <p className="leading-relaxed text-label">{preview.summary}</p>}
            </PaperSheet>
          )}
        </div>
        <div className="flex flex-col gap-4">
          <AccountStep
            actions={{
              signUp: signUpForPreparedRequest.bind(null, jeton),
              signIn: signInForPreparedRequest.bind(null, jeton),
              provider: continueWithProviderForPreparedRequest.bind(null, jeton),
            }}
            providers={oauthProviders}
            defaults={{
              firstName: firstName ?? undefined,
              email: (preview.email as string | null) ?? undefined,
              phone: phone ? phone.replace(/^\+33/, "") : undefined,
            }}
          />
        </div>
      </div>
    </main>
  );
}
