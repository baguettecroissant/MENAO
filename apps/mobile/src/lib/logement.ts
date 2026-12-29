import {
  homeWorks,
  logementProgress,
  sortHomes,
  type ChantierStatus,
  type ClientLogement,
  type HomeJob,
  type HomeWork,
  type LogementProgress,
} from "@menao/core";
import { clientHomeSchema } from "@menao/validation";
import { fr } from "@/i18n/fr";
import { supabase } from "./supabase";

const COLUMNS =
  "id, usage, nom, created_at, adresse, code_postal, ville_nom, type, etage, ascenseur, surface_m2, pieces, annee_construction, chauffage, statut";

/** Un bien du particulier : son logement, son usage et son nom (F-477). */
export type Home = ClientLogement & {
  id: string;
  usage: string;
  nom: string | null;
  created_at: string;
};

/** Devis, demande ou chantier rattaché à un bien. */
export type HomeJobRow = HomeJob & {
  id: string;
  chantierId: string | null;
  logementId: string | null;
  title: string;
  artisanName: string | null;
  statusLabel: string;
};

export type HomesView = { homes: Home[]; jobs: HomeJobRow[]; works: HomeWork[] };

/** Les biens du compte (RLS propriétaire), chez soi d'abord. null en cas d'erreur. */
export async function loadHomes(): Promise<Home[] | null> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return null;
  const { data, error } = await supabase
    .from("client_logements")
    .select(COLUMNS)
    .eq("user_id", userId);
  return error ? null : sortHomes(data ?? []);
}

/**
 * « Mon logement » et « Mes logements » (F-237, F-477), comme sur le site : les biens, les devis et
 * chantiers de chacun (dès le deuxième bien), et les travaux réalisés (F-269).
 */
export async function loadHomesView(): Promise<HomesView | null> {
  const [homes, { data: chantiers }] = await Promise.all([
    loadHomes(),
    supabase.rpc("particulier_chantiers"),
  ]);
  if (!homes) return null;
  const rows = chantiers ?? [];
  return {
    homes,
    jobs: homes.length > 1 ? await loadJobs(rows) : [],
    works: homeWorks(rows),
  };
}

type ChantierRows = NonNullable<
  Awaited<ReturnType<typeof supabase.rpc<"particulier_chantiers">>>["data"]
>;

async function loadJobs(chantiers: ChantierRows): Promise<HomeJobRow[]> {
  const [{ data: requests }, { data: links }] = await Promise.all([
    supabase.rpc("particulier_requests"),
    supabase.rpc("particulier_logement_projects"),
  ]);
  const homeOf = new Map((links ?? []).map((l) => [l.project_id, l.logement_id as string | null]));
  return [
    ...chantiers.map((c) => ({
      id: c.chantier_id,
      projectId: c.project_id,
      chantierId: c.chantier_id as string | null,
      chantierStatus: c.status as ChantierStatus | null,
      quoteStatus: c.quote_status as string | null,
      requestStatus: null,
      logementId: homeOf.get(c.project_id) ?? null,
      title: c.title,
      artisanName: c.artisan_name as string | null,
      statusLabel: fr.chantier.clientStatus[c.status],
    })),
    ...(requests ?? [])
      .filter((r) => !r.chantier_id)
      .map((r) => ({
        id: r.request_id,
        projectId: r.project_id,
        chantierId: null,
        chantierStatus: null,
        quoteStatus: null,
        requestStatus: r.status as string | null,
        logementId: homeOf.get(r.project_id) ?? null,
        title: r.summary ?? r.trade_label,
        artisanName: r.artisan_name as string | null,
        statusLabel: fr.myRequests.status[r.status],
      })),
  ];
}

/** Avancement du premier logement et nombre de biens (accueil, « Mon compte »). */
export async function loadLogementProgress(): Promise<LogementProgress & { count: number }> {
  const homes = await loadHomes();
  return { ...logementProgress(homes?.[0] ?? null), count: homes?.length ?? 0 };
}

export type HomeField = keyof ClientLogement | "usage" | "nom";
export type HomeValues = Partial<Record<HomeField, string | number | boolean | null>>;

export type SaveHomeResult =
  | { ok: true; id: string }
  | { ok: false; error?: string; fieldErrors?: Partial<Record<HomeField, string>> };

/**
 * Ajout (`id` null) ou modification d'un bien, après validation par le schéma partagé avec le
 * site. `values` : la fiche complète, rubrique modifiée comprise.
 */
export async function saveHome(id: string | null, values: HomeValues): Promise<SaveHomeResult> {
  const parsed = clientHomeSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<HomeField, string>> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as HomeField | undefined;
      if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
    }
    return { ok: false, fieldErrors };
  }
  const failure = { ok: false, error: fr.clientSpace.logement.error } as const;
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return failure;
  const table = supabase.from("client_logements");
  const { data, error } = await (
    id
      ? table.update(parsed.data).eq("id", id).eq("user_id", userId)
      : table.insert({ ...parsed.data, user_id: userId })
  )
    .select("id")
    .maybeSingle();
  return error || !data ? failure : { ok: true, id: data.id };
}

/** Retire un bien ; ses demandes et chantiers restent dans l'espace, sans lien avec lui. */
export async function deleteHome(id: string): Promise<boolean> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return false;
  const { error } = await supabase
    .from("client_logements")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);
  return !error;
}
