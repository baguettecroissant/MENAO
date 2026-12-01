import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formationModule } from "@/content/commercial/formation";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_KEY, commercialKey } from "@/lib/commercial/queries";
import { getCommercialSpace } from "@/lib/commercial/space";
import { demarrerLoaders } from "@/lib/commercial/views/demarrer";
import { Seed } from "@/lib/query/seed";

const t = fr.commercialField.formation;

export async function generateMetadata({
  params,
}: PageProps<"/commercial/demarrer/formation/[module]">): Promise<Metadata> {
  const content = formationModule((await params).module);
  return { title: `${content?.title ?? t.back} — MENAO`, robots: { index: false } };
}

/**
 * Un module de formation des conseillers (F-194, ADR 0394). Affiché par le navigateur
 * (`FormationScreen`, ADR 0418) : la page vérifie l'accès et envoie la leçon et les questions au
 * cache. Les bonnes réponses restent sur le serveur.
 */
export default async function FormationModulePage({
  params,
}: PageProps<"/commercial/demarrer/formation/[module]">) {
  const key = (await params).module;
  if (!formationModule(key)) notFound();
  const space = await getCommercialSpace(`/commercial/demarrer/formation/${key}`);
  return (
    <Seed
      queryKey={commercialKey("formation", key)}
      seed={demarrerLoaders.formation(space, key)}
      family={COMMERCIAL_KEY}
    />
  );
}
