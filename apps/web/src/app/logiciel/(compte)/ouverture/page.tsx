import { SOFTWARE_OPENING_PATH, homePathForRole, roleFromAppMetadata } from "@menao/core";
import type { Metadata, Route } from "next";
import { redirect } from "next/navigation";
import { ClearSignupDraft } from "@/app/pro/(inscription)/bienvenue/clear-signup-draft";
import { RealObject, type ObjectName } from "@/components/objects/objects";
import { SignupFrame } from "@/components/pro/signup/signup-frame";
import { StepTitle } from "@/components/pro/signup/signup-ui";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDay } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { OpenSoftware } from "./open-software";

const t = fr.pro.software.opening;

export const metadata: Metadata = { title: `${t.metaTitle} — MENAO`, robots: { index: false } };

const FIRST_STEPS: { href: Route; label: string; object: ObjectName }[] = [
  { href: "/pro/devis", label: t.quote, object: "plume" },
  { href: "/pro/depenses/nouvelle", label: t.invoice, object: "recu" },
  { href: "/pro/agenda", label: t.agenda, object: "ephemeride" },
];

/**
 * Arrivée dans le logiciel seul (F-515) : l'espace est ouvert, par quoi commencer. Si l'ouverture
 * n'a pas pu se faire (lien de l'e-mail, INSEE injoignable), un bouton l'ouvre ici.
 */
export default async function SoftwareOpeningPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth || auth.claims.is_anonymous) redirect(`/connexion?next=${SOFTWARE_OPENING_PATH}`);
  const role = roleFromAppMetadata(auth.claims.app_metadata);
  if (role !== "artisan" && role !== "artisan_en_attente") redirect(homePathForRole(role) as Route);

  const { data: access } = await supabase
    .from("software_access")
    .select("trial_ends_at")
    .maybeSingle();
  if (!access) {
    if (role === "artisan") redirect("/pro/tableau-de-bord");
    return (
      <SignupFrame scene="key">
        <ClearSignupDraft />
        <StepTitle title={t.almostTitle} lead={t.almostLead} />
        <OpenSoftware />
      </SignupFrame>
    );
  }
  // Ouvert dans un autre onglet : la session porte encore l'ancien rôle.
  if (role !== "artisan") redirect(`/auth/rafraichir?next=${SOFTWARE_OPENING_PATH}`);

  return (
    <SignupFrame scene="open">
      <ClearSignupDraft />
      <StepTitle title={t.title} lead={t.lead(formatDay(access.trial_ends_at))} />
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
