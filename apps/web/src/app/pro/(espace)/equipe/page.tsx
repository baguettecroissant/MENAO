import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { fr } from "@/i18n/fr";
import { requireProSpace } from "@/lib/artisan/space";
import { TEAM_KEY } from "@/lib/artisan/space-queries";
import { loadTeamView } from "@/lib/artisan/space-views";
import { Seed } from "@/lib/query/seed";

export const metadata: Metadata = { title: `${fr.pro.team.title} — MENAO` };

/**
 * « Mon équipe » du patron (F-89, ADR 0240), depuis « Mon profil ». Affichée par le navigateur
 * (`TeamScreen`, ADR 0416) : la page vérifie l'accès et envoie l'équipe au cache.
 */
export default async function TeamPage() {
  const space = await requireProSpace();
  if (space.teamPosition !== "patron") redirect("/pro/mon-profil");
  return <Seed queryKey={TEAM_KEY} seed={loadTeamView()} />;
}
