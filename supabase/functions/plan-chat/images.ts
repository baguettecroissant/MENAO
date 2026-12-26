// Plans regardés pendant une question (F-388, ADR 0557) : la page demandée, ou une partie agrandie,
// envoyée au modèle en image. Les fichiers viennent du dossier, lu avec le jeton de l'utilisateur.
import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlanZone } from "../../../packages/core/src/plan-chat-tools.ts";
import { planView } from "../../../packages/core/src/plan-chat-view.ts";
import type { PlanFileRef } from "./dossier.ts";

/** Images d'une même question : au-delà, la réponse coûterait trop cher et tarderait. */
const MAX_VIEWS = 4;
/** Un PDF sans page rendue s'envoie entier : seulement s'il est léger. */
const MAX_PDF_BYTES = 6 * 1024 * 1024;

export type PlanImages = (
  file: number,
  page: number,
  zone: PlanZone,
) => Promise<
  | { ok: true; blocks: (Anthropic.TextBlockParam | Anthropic.ImageBlockParam)[]; name: string }
  | { ok: true; document: Anthropic.DocumentBlockParam; name: string }
  | { ok: false; error: string }
>;

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function planImages(admin: SupabaseClient, files: readonly PlanFileRef[]): PlanImages {
  const seen = new Set<string>();
  return async (number, page, zone) => {
    const file = files[number - 1];
    if (!file) {
      return {
        ok: false,
        error: files.length
          ? `fichier ${number} inconnu : il y en a ${files.length}`
          : "ce dossier n'a pas de plan à regarder",
      };
    }
    const view = planView(file, page, zone);
    if (!view) return { ok: false, error: `page ${page} inconnue dans ce fichier` };
    if (seen.has(view.path)) return { ok: false, error: "image déjà montrée plus haut" };
    if (seen.size >= MAX_VIEWS) {
      return {
        ok: false,
        error: `${MAX_VIEWS} images par question au plus : réponds avec ce que tu as`,
      };
    }
    const { data } = await admin.storage.from("tender-files").download(view.path);
    if (!data) return { ok: false, error: "plan illisible pour le moment" };
    seen.add(view.path);
    const bytes = new Uint8Array(await data.arrayBuffer());
    if (view.kind === "pdf") {
      return bytes.length > MAX_PDF_BYTES
        ? { ok: false, error: "ce fichier est trop lourd pour être montré ici" }
        : {
            ok: true,
            name: file.name,
            document: {
              type: "document",
              source: { type: "base64", media_type: "application/pdf", data: base64(bytes) },
            },
          };
    }
    return {
      ok: true,
      name: file.name,
      blocks: [
        {
          type: "text",
          text: `Fichier ${number}, page ${page}, ${view.part === "zone" ? `partie agrandie (${zone})` : "page entière"}. Ce que tu lis ici est à vérifier par l'artisan.`,
        },
        {
          type: "image",
          source: {
            type: "base64",
            media_type: view.path.endsWith(".png") ? "image/png" : "image/jpeg",
            data: base64(bytes),
          },
        },
      ],
    };
  };
}
