import type { Metadata } from "next";
import { communeName, parseSoftware } from "@menao/core";
import type { Database } from "@menao/db";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PlanStep } from "@/app/pro/onboarding/formule/plan-step";
import { SoftwarePlan } from "@/components/pro/software-plan";
import { SettingsFrame } from "@/components/pro/settings-frame";
import { fr } from "@/i18n/fr";
import { requireTeamPermission } from "@/lib/artisan/space";
import { mustRead } from "@/lib/supabase/must-read";

const title = fr.pro.company.planTeam.planNone;

export const metadata: Metadata = { title: `${title} — MENAO` };

/** « Ma formule » de « Mon entreprise » (F-332, ADR 0515) : abonnement, minutes, factures MENAO. */
export default async function CompanyPlanPage({
  searchParams,
}: PageProps<"/pro/entreprise/formule">) {
  const params = await searchParams;
  const space = await requireTeamPermission("subscription");
  if (space.software)
    return <SoftwarePlanPage supabase={space.supabase} artisanId={space.artisanId} />;
  return (
    <SettingsFrame back="company" title={title}>
      <PlanStep params={params} settings />
    </SettingsFrame>
  );
}

/** Logiciel seul (F-515) : ses options et le chemin vers les chantiers, à la place des formules. */
async function SoftwarePlanPage({
  supabase,
  artisanId,
}: {
  supabase: SupabaseClient<Database>;
  artisanId: string;
}) {
  const [access, artisan] = await Promise.all([
    mustRead(() => supabase.rpc("my_software")),
    mustRead(() =>
      supabase.from("artisans").select("adresse_commune").eq("id", artisanId).maybeSingle(),
    ),
  ]);
  const software = parseSoftware(access);
  return (
    <SettingsFrame back="company" title={title} renewals={false}>
      {software && (
        <SoftwarePlan
          access={software}
          commune={artisan?.adresse_commune ? communeName(artisan.adresse_commune) : null}
          now={new Date().toISOString()}
        />
      )}
    </SettingsFrame>
  );
}
