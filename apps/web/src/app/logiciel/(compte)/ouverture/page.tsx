import {
  SOFTWARE_OPENING_PATH,
  homePathForRole,
  parseSoftware,
  parseSoftwareOffer,
  roleFromAppMetadata,
} from "@menao/core";
import type { Metadata, Route } from "next";
import { redirect } from "next/navigation";
import { ClearSignupDraft } from "@/app/pro/(inscription)/bienvenue/clear-signup-draft";
import { RealObject, type ObjectName } from "@/components/objects/objects";
import { SignupFrame } from "@/components/pro/signup/signup-frame";
import { StepTitle } from "@/components/pro/signup/signup-ui";
import { Alert, ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { settingsHref } from "@/lib/artisan/settings-paths";
import { confirmSoftwarePayment } from "@/lib/artisan/software-billing";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";
import { mustRead } from "@/lib/supabase/must-read";
import { ChooseSoftware } from "./choose-software";

const t = fr.pro.software.opening;

export const metadata: Metadata = { title: `${t.metaTitle} — MENAO`, robots: { index: false } };

const REFRESH = `/auth/rafraichir?next=${SOFTWARE_OPENING_PATH}` as AnyRoute;
const FIRST_STEPS: { href: Route; label: string; object: ObjectName }[] = [
  { href: "/pro/devis", label: t.quote, object: "plume" },
  { href: "/pro/depenses/nouvelle", label: t.invoice, object: "recu" },
  { href: "/pro/agenda", label: t.agenda, object: "ephemeride" },
];

/**
 * Arrivée dans le logiciel seul (F-515) : le compte est créé, ses options se choisissent ici ; une
 * fois le premier mois payé, l'espace est ouvert et la page propose par quoi commencer.
 */
export default async function SoftwareOpeningPage({
  searchParams,
}: PageProps<"/logiciel/ouverture">) {
  const { session } = await searchParams;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth || auth.claims.is_anonymous) redirect(`/connexion?next=${SOFTWARE_OPENING_PATH}`);
  const role = roleFromAppMetadata(auth.claims.app_metadata);
  if (role !== "artisan" && role !== "artisan_en_attente")
    redirect(homePathForRole(role) as AnyRoute);

  // Retour du paiement : l'espace s'ouvre, puis la session prend le rôle « artisan ».
  const unconfirmed =
    typeof session === "string" && !(await confirmSoftwarePayment(supabase, session));
  if (typeof session === "string" && !unconfirmed) redirect(REFRESH);

  const access = parseSoftware(await mustRead(() => supabase.rpc("my_software")));
  if (access?.active) {
    // Ouvert dans un autre onglet : la session porte encore l'ancien rôle.
    if (role !== "artisan") redirect(REFRESH);
    return (
      <SignupFrame scene="open">
        <ClearSignupDraft />
        <StepTitle title={t.title} lead={t.lead} />
        <ul className="flex flex-col gap-2.5">
          {FIRST_STEPS.map((step) => (
            <li key={step.href}>
              <ButtonLink
                href={step.href}
                variant="outline"
                size="lg"
                block
                className="justify-start gap-4 rounded-card bg-surface text-left"
              >
                <RealObject name={step.object} className="size-10 shrink-0" />
                {step.label}
              </ButtonLink>
            </li>
          ))}
        </ul>
        <ButtonLink href="/pro/tableau-de-bord" size="lg" block className="rounded-full">
          {t.home}
        </ButtonLink>
      </SignupFrame>
    );
  }
  // Un impayé se règle avec une nouvelle carte, pas avec un second abonnement.
  if (access?.unpaid) redirect(settingsHref("formule"));
  if (!access && role === "artisan") redirect("/pro/tableau-de-bord");

  const offer = parseSoftwareOffer(await mustRead(() => supabase.rpc("software_offer")));
  return (
    <SignupFrame scene="key">
      <ClearSignupDraft />
      <StepTitle title={access ? t.againTitle : t.almostTitle} lead={t.almostLead} />
      {unconfirmed && <Alert tone="error">{t.errors.session_expired}</Alert>}
      {offer && <ChooseSoftware offer={offer} />}
    </SignupFrame>
  );
}
