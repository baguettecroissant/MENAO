import "server-only";
import { FORMATION_MODULES } from "@menao/core";
import { COMMERCIAL_FORMATION, formationModule } from "@/content/commercial/formation";
import { demoOnboarding, getOnboarding } from "../onboarding";
import type { CommercialLoader, CommercialParam, CommercialSpace } from "./types";

/**
 * Vues du groupe « demarrer » de l'espace commercial (navigation sans serveur, ADR 0418) : mêmes
 * lectures que les anciennes pages. Le guide n'a pas de vue : son texte est dans l'écran.
 */

type Links = { contrat: string | null; urssaf: string | null; rib: string | null };

/** « Bien démarrer » (F-194, ADR 0394) : étapes, pièces déposées (liens signés) et badge. */
async function loadStartView(space: CommercialSpace) {
  if (!space.commercial) return { kind: "missing" } as const;
  if (!space.active) return { kind: "suspended" } as const;
  const view = space.demo ? demoOnboarding() : await getOnboarding(space.supabase);
  if (!view) return { kind: "unavailable" } as const;

  let links: Links = { contrat: null, urssaf: null, rib: null };
  if (!space.demo) {
    const { data: docs } = await space.supabase
      .from("commercial_onboarding")
      .select("contrat_path, urssaf_path, rib_path")
      .eq("commercial_id", space.commercial.id)
      .maybeSingle();
    const paths = [docs?.contrat_path, docs?.urssaf_path, docs?.rib_path].filter((p): p is string =>
      Boolean(p),
    );
    if (paths.length) {
      const { data: signed } = await space.supabase.storage
        .from("commercial-documents")
        .createSignedUrls(paths, 600);
      const url = (path: string | null | undefined) =>
        (path && signed?.find((x) => x.path === path)?.signedUrl) || null;
      links = {
        contrat: url(docs?.contrat_path),
        urssaf: url(docs?.urssaf_path),
        rib: url(docs?.rib_path),
      };
    }
  }

  return {
    kind: "ok",
    view,
    links,
    firstName: space.account.firstName,
    code: space.commercial.code,
    celebrate: view.ready && !view.state.badge_vu_le && !space.demo,
    // À la connexion (`?arrivee=1`) : un conseiller prêt, badge vu, pièces à jour, va droit à
    // « Aujourd'hui ».
    goToday: Boolean(
      view.ready && view.state.badge_vu_le && view.progress.done === view.progress.total,
    ),
    // Titre et durée des modules, sans les quiz : les bonnes réponses restent sur le serveur.
    formation: COMMERCIAL_FORMATION.map((m) => ({ title: m.title, minutes: m.minutes })),
  } as const;
}

/** Un module de formation : la leçon et les questions du quiz, sans leurs réponses. */
async function loadFormationView(space: CommercialSpace, key: string | undefined) {
  const content = key ? formationModule(key) : null;
  if (!content) return { kind: "absent" } as const;
  return {
    kind: "ok",
    key: content.key,
    title: content.title,
    n: FORMATION_MODULES.indexOf(content.key) + 1,
    lesson: content.lesson,
    guideSlug: content.guideSlug,
    questions: content.questions.map((q) => ({ question: q.question, choices: q.choices })),
    active: space.active,
  } as const;
}

/** Simulateur d'entraînement (F-74, ADR 0224) : les séances (notes seulement). */
async function loadTrainingView(space: CommercialSpace) {
  if (!space.commercial) return { kind: "missing" } as const;
  if (!space.active) return { kind: "suspended" } as const;
  const { data: sessions } = await space.supabase
    .from("commercial_trainings")
    .select("id, persona, score, created_at")
    .eq("commercial_id", space.commercial.id)
    .order("created_at", { ascending: false })
    .limit(100);
  return { kind: "ok", demo: space.demo, sessions: sessions ?? [] } as const;
}

export const demarrerLoaders = {
  demarrer: (space) => loadStartView(space),
  formation: (space, key) => loadFormationView(space, key),
  entrainement: (space) => loadTrainingView(space),
} satisfies Record<string, CommercialLoader>;

/** Vues de ce groupe qui prennent un paramètre d'adresse. */
export const demarrerParams: Partial<Record<keyof typeof demarrerLoaders, CommercialParam>> = {
  formation: "slug",
};
