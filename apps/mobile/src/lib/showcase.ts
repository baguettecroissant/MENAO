import {
  canAskShowcase,
  parsePublicShowcases,
  SHOWCASE_COLUMNS,
  SHOWCASE_YES,
  showcaseOf,
  type PublicShowcase,
  type Showcase,
  type ShowcasePhoto,
} from "@menao/core";
import { useCallback, useEffect, useState } from "react";
import { env } from "./env";
import { signedUrlMap } from "./signed-urls";
import { supabase } from "./supabase";
import { useFocusData } from "./use-focus-data";

/**
 * L'avant et l'après d'un chantier (F-490, ADR 0651), chez l'artisan et chez son client, comme sur
 * le site.
 */
const BUCKET = "chantier-photos";
export type ShownPhoto = ShowcasePhoto & { url: string };
export type ShownShowcase = Showcase & { beforeUrl: string | null; afterUrl: string | null };

async function loadShowcase(chantierId: string): Promise<ShownShowcase | null> {
  const { data } = await supabase
    .from("chantier_showcases")
    .select(SHOWCASE_COLUMNS)
    .eq("chantier_id", chantierId)
    .maybeSingle();
  const showcase = showcaseOf(data);
  if (!showcase) return null;
  const urls = await signedUrlMap(BUCKET, [showcase.before, showcase.after]);
  return {
    ...showcase,
    beforeUrl: showcase.before ? (urls.get(showcase.before) ?? null) : null,
    afterUrl: urls.get(showcase.after) ?? null,
  };
}

/** Toutes les photos du chantier : la visite, puis les travaux. */
export async function loadShowcasePhotos(chantierId: string): Promise<ShownPhoto[]> {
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
  const urls = await signedUrlMap(
    BUCKET,
    photos.map((p) => p.path),
  );
  return photos.flatMap((p) => {
    const url = urls.get(p.path);
    return url ? [{ ...p, url }] : [];
  });
}

/** Chez l'artisan : la demande de ce chantier, et ses photos tant qu'elle reste à faire. */
export type ShowcaseBox = { showcase: ShownShowcase | null; photos: ShownPhoto[] };
export function useShowcaseBox(chantierId: string, active: boolean) {
  const load = useCallback(async (): Promise<ShowcaseBox | null> => {
    if (!active) return null;
    const showcase = await loadShowcase(chantierId);
    return {
      showcase,
      photos: canAskShowcase(showcase) ? await loadShowcasePhotos(chantierId) : [],
    };
  }, [chantierId, active]);
  return useFocusData(load, undefined, `avant-apres:${chantierId}`);
}

/** Chez le client : ce que son artisan aimerait montrer. */
export function useClientShowcase(chantierId: string, active: boolean) {
  const load = useCallback(
    async () => (active ? loadShowcase(chantierId) : null),
    [chantierId, active],
  );
  return useFocusData(load, undefined, `avant-apres-client:${chantierId}`);
}

/** `null` : c'est fait ; sinon ce qui a coincé, à montrer tel quel. */
export type ShowcaseFailure = { message: string | null } | null;
const failed = (error: { code?: string; message: string } | null): ShowcaseFailure =>
  error ? { message: error.code === "22023" ? error.message : null } : null;

const upload = async (purpose: string, showcaseId: string): Promise<ShowcaseFailure> => {
  const { data, error } = await supabase.functions.invoke<{ status: string }>("process-upload", {
    body: { purpose, showcaseId },
  });
  return !error && data?.status === "ok" ? null : { message: null };
};

/** Copie les deux photos sur la fiche publique, une fois l'accord donné. */
export const publishShowcase = (id: string) => upload("showcase_publish", id);
/** Les efface de la fiche. */
export const withdrawShowcase = (id: string) => upload("showcase_withdraw", id);

export async function askShowcase(draft: {
  chantierId: string;
  title: string;
  body: string;
  before: string | null;
  after: string;
  message: string;
  /** Client du carnet : l'artisan certifie son accord, et la publication suit. */
  agreed: boolean;
}): Promise<ShowcaseFailure> {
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
  if (error) return failed(error);
  // Copie interrompue : la demande existe, la ligne du chantier propose de réessayer.
  if (draft.agreed) await publishShowcase(data);
  return null;
}

/** Réponse du client. Son oui met les photos en ligne ; le reste se rattrape chez l'artisan. */
export async function answerShowcase(id: string, ok: boolean): Promise<ShowcaseFailure> {
  const { error } = await supabase.rpc("answer_showcase", {
    p_id: id,
    p_ok: ok,
    ...(ok ? { p_message: SHOWCASE_YES } : {}),
  });
  if (error) return failed(error);
  if (ok) await publishShowcase(id);
  return null;
}

/** Ce que tout le monde voit sur la fiche d'un artisan ; vide sans rien à montrer. */
export function usePublicShowcases(artisanId: string): PublicShowcase[] {
  const [items, setItems] = useState<PublicShowcase[]>([]);
  useEffect(() => {
    let kept = true;
    const url = (path: string) => `${env.supabaseUrl}/storage/v1/object/public/portfolio/${path}`;
    void supabase.rpc("artisan_showcases", { p_artisan_id: artisanId }).then(({ data }) => {
      if (!kept) return;
      setItems(
        parsePublicShowcases(data).map((s) => ({
          ...s,
          before: s.before && url(s.before),
          after: url(s.after),
        })),
      );
    });
    return () => {
      kept = false;
    };
  }, [artisanId]);
  return items;
}
