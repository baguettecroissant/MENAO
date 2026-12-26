import "server-only";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Pièce écrite d'un appel d'offres (F-391) ; son texte se lit à part, dans le navigateur. */
export type TenderDocument = {
  id: string;
  name: string;
  kind: "pdf" | "docx";
  /** Lien signé d'une heure (bucket privé, règle 8). */
  url: string | null;
  /** Déposée dans cet appel d'offres, et non dans celui des plans du même projet. */
  own: boolean;
};

/**
 * Pièces écrites de l'appel d'offres et du relevé de plans relié (F-387) ; null tant que la base
 * n'a pas la table : l'écran ne propose alors rien.
 */
export async function getTenderDocuments(
  supabase: Client,
  tenderId: string,
  planId?: string | null,
): Promise<TenderDocument[] | null> {
  const { data, error } = await supabase
    .from("tender_documents")
    .select("id, tender_id, name, kind, path")
    .in("tender_id", planId ? [tenderId, planId] : [tenderId])
    .order("created_at");
  if (error) return null;
  if (data.length === 0) return [];
  const { data: signed } = await supabase.storage.from("tender-files").createSignedUrls(
    data.map((d) => d.path),
    3600,
  );
  return data.map((d, i) => ({
    id: d.id,
    name: d.name,
    kind: d.kind === "docx" ? "docx" : "pdf",
    url: signed?.[i]?.signedUrl ?? null,
    own: d.tender_id === tenderId,
  }));
}
