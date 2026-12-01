import type { Metadata } from "next";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { terrainLoaders } from "@/lib/commercial/views/terrain";
import { Seed } from "@/lib/query/seed";

const t = fr.commercialField.prepare;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

/**
 * « Inscrire un artisan » (F-195, lot 84, ADR 0395) : le conseiller prépare, l'artisan finit
 * lui-même avec son lien. Affiché par le navigateur (ADR 0418) : la page vérifie l'accès et envoie
 * la vue au cache ; depuis un prospect (`?prospect=`), aussi sa fiche, d'où vient son SIRET.
 */
export default async function PrepareSignupPage({
  searchParams,
}: PageProps<"/commercial/inscrire">) {
  const { prospect } = await searchParams;
  const space = await getCommercialSpace("/commercial/inscrire");
  const prospectId =
    typeof prospect === "string" && z.uuid().safeParse(prospect).success ? prospect : null;
  return (
    <>
      <Seed
        queryKey={commercialKey("inscrire")}
        seed={terrainLoaders.inscrire(space)}
        family={COMMERCIAL_KEY}
      />
      {prospectId && space.active && (
        <Seed
          queryKey={commercialKey("prospect", prospectId)}
          seed={terrainLoaders.prospect(space, prospectId)}
          family={COMMERCIAL_KEY}
        />
      )}
    </>
  );
}
