import { clientArtisans, reviewStars, tradeDomain, type ChantierStatus } from "@menao/core";
import {
  artisanAvatar,
  loadMyDocuments,
  type ClientChantier,
  type DocumentSection,
} from "./chantiers";
import { env } from "./env";
import { supabase } from "./supabase";

/**
 * Photo d'un métier (celles du site, personnages fictifs), pour les idées du mois et les cartes
 * sans photo du projet. null pour un métier sans photo.
 */
export function tradePhotoUrl(code: string | null | undefined): string | null {
  return code && tradeDomain(code) ? `${env.siteUrl}/images/metiers/${code}-400.webp` : null;
}

/**
 * Code du métier de chaque projet (`projects.trade_code`), en une lecture : `particulier_chantiers`
 * ne renvoie que le libellé. Le particulier lit ses projets (RLS).
 */
export async function loadTradeCodes(
  projectIds: readonly string[],
): Promise<Record<string, string>> {
  const ids = [...new Set(projectIds)];
  if (ids.length === 0) return {};
  const { data } = await supabase.from("projects").select("id, trade_code").in("id", ids);
  return Object.fromEntries(
    (data ?? []).flatMap((p) => (p.trade_code ? [[p.id, p.trade_code] as const] : [])),
  );
}

/** « Mes documents », chaque chantier avec son métier, comme sur le site (F-237, F-444). */
export async function loadDocumentsWithTrades(): Promise<
  (DocumentSection & { tradeCode: string | null })[] | null
> {
  const sections = await loadMyDocuments();
  if (!sections) return null;
  const codes = await loadTradeCodes(sections.map((s) => s.projectId));
  return sections.map((s) => ({ ...s, tradeCode: codes[s.projectId] ?? null }));
}

/** Métier de chaque chantier du particulier, pour sa liste « Messages ». */
export async function loadChantierTrades(): Promise<Record<string, string>> {
  const { data } = await supabase.rpc("particulier_chantiers");
  const rows = data ?? [];
  const codes = await loadTradeCodes(rows.map((c) => c.project_id));
  return Object.fromEntries(
    rows.flatMap((c) => {
      const code = codes[c.project_id];
      return code ? [[c.chantier_id, code] as const] : [];
    }),
  );
}

export type MyArtisan = {
  artisanId: string;
  name: string;
  avatarUrl: string | null;
  tradeCode: string | null;
  tradeLabel: string | null;
  /** Chantier le plus récent avec cet artisan (titre, état, conversation, nouvelle demande). */
  chantier: ClientChantier;
  /** Photo du projet, pour un métier sans couverture. */
  photoUrl: string | null;
  /** Étoiles du dernier avis laissé à cet artisan, null sans avis. */
  stars: number | null;
};

/**
 * « Mes artisans » (F-237) : les artisans avec qui le particulier a travaillé (`clientArtisans`),
 * chacun avec son chantier le plus récent, sa photo et la note laissée. null en cas d'erreur.
 */
export async function loadMyArtisans(): Promise<MyArtisan[] | null> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return null;
  const [chantiers, reviews] = await Promise.all([
    supabase.rpc("particulier_chantiers"),
    supabase
      .from("reviews")
      .select("artisan_id, score, created_at")
      .eq("particulier_id", userId)
      .order("created_at", { ascending: false }),
  ]);
  if (chantiers.error) return null;
  const artisans = clientArtisans(
    (chantiers.data ?? []).map((c) => ({ ...c, status: c.status as ChantierStatus })),
  );
  const [codes, photos] = await Promise.all([
    loadTradeCodes(artisans.map((a) => a.project_id)),
    signedPhotos(artisans.map((a) => a.photo_path)),
  ]);
  // Avis les plus récents d'abord : le premier de chaque artisan est le dernier laissé.
  const lastScore = new Map<string, number>();
  for (const r of reviews.data ?? []) {
    if (!lastScore.has(r.artisan_id)) lastScore.set(r.artisan_id, r.score);
  }
  return artisans.map((c) => {
    const code = codes[c.project_id] ?? null;
    const score = lastScore.get(c.artisan_id);
    return {
      artisanId: c.artisan_id,
      name: c.artisan_name,
      avatarUrl: artisanAvatar(c.artisan_avatar_path),
      tradeCode: code,
      tradeLabel: c.trade_label,
      chantier: c,
      photoUrl: c.photo_path ? (photos[c.photo_path] ?? null) : null,
      stars: score === undefined ? null : reviewStars(score),
    };
  });
}

/** Liens signés (1 h) des photos de projet, par chemin ; les droits RLS s'appliquent. */
async function signedPhotos(paths: readonly (string | null)[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (unique.length === 0) return {};
  const { data } = await supabase.storage.from("project-photos").createSignedUrls(unique, 3600);
  return Object.fromEntries(
    (data ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])),
  );
}
