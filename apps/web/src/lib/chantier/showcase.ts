import {
  parsePublicShowcases,
  SHOWCASE_COLUMNS,
  SHOWCASE_YES,
  showcaseOf,
  type PublicShowcase,
  type Showcase,
  type ShowcasePhoto,
} from "@menao/core";
import { env } from "@/env";
import type { AgendaClient } from "@/lib/artisan/agenda-data";

/** L'avant et l'après d'un chantier (F-490, ADR 0651), chez l'artisan et chez son client. */
export const showcaseKey = (chantierId: string) => ["chantier-showcase", chantierId] as const;
export const showcasePhotosKey = (chantierId: string) =>
  ["chantier-showcase-photos", chantierId] as const;

export type ShownPhoto = ShowcasePhoto & { url: string };

const signedUrls = async (supabase: AgendaClient, paths: string[]) => {
  if (paths.length === 0) return new Map<string, string>();
  const { data } = await supabase.storage.from("chantier-photos").createSignedUrls(paths, 3600);
  return new Map(
    (data ?? []).flatMap((f) => (f.path && f.signedUrl ? [[f.path, f.signedUrl]] : [])),
  );
};

/** La demande de ce chantier, avec ses deux photos ; `null` : jamais faite. */
export async function fetchShowcase(
  supabase: AgendaClient,
  chantierId: string,
): Promise<(Showcase & { beforeUrl: string | null; afterUrl: string | null }) | null> {
  const { data } = await supabase
    .from("chantier_showcases")
    .select(SHOWCASE_COLUMNS)
    .eq("chantier_id", chantierId)
    .maybeSingle();
  const showcase = showcaseOf(data);
  if (!showcase) return null;
  const urls = await signedUrls(
    supabase,
    [showcase.before, showcase.after].filter((p) => p !== null),
  );
  return {
    ...showcase,
    beforeUrl: showcase.before ? (urls.get(showcase.before) ?? null) : null,
    afterUrl: urls.get(showcase.after) ?? null,
  };
}

/** Toutes les photos du chantier : la visite, puis les travaux. */
export async function fetchChantierPhotos(
  supabase: AgendaClient,
  chantierId: string,
): Promise<ShownPhoto[]> {
  const [visit, work] = await Promise.all([
    supabase.from("visit_photos").select("storage_path, created_at").eq("chantier_id", chantierId),
    supabase
      .from("chantier_updates")
      .select("storage_path, created_at")
      .eq("chantier_id", chantierId)
      .eq("kind", "photo"),
  ]);
  const photos = [...(visit.data ?? []), ...(work.data ?? [])].flatMap((p) =>
    p.storage_path ? [{ path: p.storage_path, at: p.created_at }] : [],
  );
  const urls = await signedUrls(
    supabase,
    photos.map((p) => p.path),
  );
  return photos.flatMap((p) => {
    const url = urls.get(p.path);
    return url ? [{ ...p, url }] : [];
  });
}

/** `null` : c'est fait ; sinon ce qui a coincé, à montrer tel quel. */
export type ShowcaseFailure = { message: string | null } | null;
const failed = (error: { code?: string; message: string } | null): ShowcaseFailure =>
  error ? { message: error.code === "22023" ? error.message : null } : null;

const upload = async (supabase: AgendaClient, purpose: string, showcaseId: string) => {
  const { data, error } = await supabase.functions.invoke<{ status: string }>("process-upload", {
    body: { purpose, showcaseId },
  });
  return !error && data?.status === "ok" ? null : { message: null };
};

/** Copie les deux photos sur la fiche publique, une fois l'accord donné. */
export const publishShowcase = (supabase: AgendaClient, id: string) =>
  upload(supabase, "showcase_publish", id);
/** Les efface de la fiche. */
export const withdrawShowcase = (supabase: AgendaClient, id: string) =>
  upload(supabase, "showcase_withdraw", id);

export async function askShowcase(
  supabase: AgendaClient,
  draft: {
    chantierId: string;
    title: string;
    body: string;
    before: string | null;
    after: string;
    message: string;
    /** Client du carnet : l'artisan certifie son accord, et la publication suit. */
    agreed: boolean;
  },
): Promise<ShowcaseFailure> {
  const { data, error } = await supabase.rpc("ask_showcase", {
    p: {
      chantier_id: draft.chantierId,
      titre: draft.title.trim(),
      texte: draft.body.trim(),
      avant: draft.before,
      apres: draft.after,
      message: draft.message,
      accord: draft.agreed,
    },
  });
  if (error || !draft.agreed) return failed(error);
  return publishShowcase(supabase, data);
}

/** Réponse du client. Son oui met les photos en ligne ; le reste se rattrape chez l'artisan. */
export async function answerShowcase(
  supabase: AgendaClient,
  id: string,
  ok: boolean,
): Promise<ShowcaseFailure> {
  const { error } = await supabase.rpc("answer_showcase", {
    p_id: id,
    p_ok: ok,
    ...(ok ? { p_message: SHOWCASE_YES } : {}),
  });
  if (error) return failed(error);
  if (ok) await publishShowcase(supabase, id);
  return null;
}

/**
 * Fiche publique : lue sans session, toujours fraîche, un retrait se voit aussitôt. `own` : aperçu de
 * sa propre fiche, avec sa session, car il la voit avant qu'elle soit publique.
 */
export async function fetchPublicShowcases(
  artisanId: string,
  own = false,
): Promise<PublicShowcase[]> {
  const base = env.NEXT_PUBLIC_SUPABASE_URL;
  const url = (path: string) => `${base}/storage/v1/object/public/portfolio/${path}`;
  const read = async () => {
    if (own) {
      // Chargé ici seulement : la page publique reste légère.
      const { createClient } = await import("@/lib/supabase/client");
      return (await createClient().rpc("artisan_showcases", { p_artisan_id: artisanId })).data;
    }
    const response = await fetch(`${base}/rest/v1/rpc/artisan_showcases`, {
      method: "POST",
      headers: {
        apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_artisan_id: artisanId }),
    });
    return response.ok ? response.json() : null;
  };
  return parsePublicShowcases(await read().catch(() => null)).map((s) => ({
    ...s,
    before: s.before && url(s.before),
    after: url(s.after),
  }));
}
