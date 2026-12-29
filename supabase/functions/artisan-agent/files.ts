// Photos, vidéos et documents joints à la discussion (F-466, ADR 0629) : dépôt brut contrôlé comme
// tout fichier, rangé dans « assistant-files », montré au modèle, relu comme ticket ou copié avec
// un geste. Rien n'est journalisé de leur contenu.
import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  AGENT_FILE_ROWS_MAX,
  type AgentFile,
  type AgentOutgoing,
} from "../../../packages/core/src/agent-files.ts";
import {
  detectFileType,
  type DetectedFileType,
  MAX_UPLOAD_BYTES,
  MIME_TYPES,
  stripImageMetadata,
} from "../../../packages/core/src/files.ts";
import type { AgentAction, AgentPiece } from "../../../packages/core/src/space-agent-actions.ts";
import type { AgentCall, AgentRefs } from "../../../packages/core/src/space-agent-tools.ts";
import type { LlmConfig } from "../_shared/ai.ts";
import { expenseFileReadable, readExpenseFile } from "../_shared/expense-reading.ts";
import type { StoredMessage } from "./session.ts";

const BUCKET = "assistant-files";
const EXTENSION: Record<DetectedFileType, string> = { jpeg: "jpg", png: "png", pdf: "pdf" };
/** Poids total montré au modèle : l'appel entier, encodé, doit tenir dans 32 Mo. */
const SHOWN_MAX_BYTES = 18 * 1024 * 1024;
/** Une pièce reste sous les yeux de l'assistante dans les deux dernières demandes qui en portent. */
const RECENT_MS = 24 * 3_600_000;
const RECENT_MESSAGES = 2;

/** Pièce sous les yeux du modèle. */
export type OpenFile = Pick<AgentFile, "id" | "kind" | "clip" | "second" | "name"> & {
  bytes: Uint8Array;
  type: DetectedFileType;
};
export type Piece = { bucket: string; path: string; mime: string };

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

async function download(admin: SupabaseClient, bucket: string, path: string) {
  const { data } = await admin.storage.from(bucket).download(path);
  return data && data.size <= MAX_UPLOAD_BYTES ? new Uint8Array(await data.arrayBuffer()) : null;
}

/**
 * Dépôts bruts contrôlés avant de compter la question : type réel, poids, données cachées des
 * images retirées. « lourd » ou « invalide » : rien n'est posé, l'artisan retire ou reprend la pièce.
 */
export async function takeFiles(
  admin: SupabaseClient,
  list: readonly AgentOutgoing[],
): Promise<OpenFile[] | "lourd" | "invalide"> {
  const files = await Promise.all(
    list.map(async (f): Promise<OpenFile | "lourd" | null> => {
      const bytes = await download(admin, "uploads", f.path);
      const type = bytes && detectFileType(bytes);
      if (!bytes || !type || (type === "pdf") !== (f.kind === "document")) return null;
      if (!expenseFileReadable(bytes, type)) return "lourd";
      try {
        return {
          id: crypto.randomUUID(),
          kind: f.kind,
          clip: f.clip ?? null,
          second: f.second ?? null,
          name: f.name,
          bytes: type === "pdf" ? bytes : stripImageMetadata(bytes, type),
          type,
        };
      } catch {
        return null;
      }
    }),
  );
  const taken = files.filter((f): f is OpenFile => f !== null && f !== "lourd");
  if (files.includes("lourd")) return "lourd";
  if (taken.length < list.length) return "invalide";
  return taken.reduce((sum, f) => sum + f.bytes.length, 0) > SHOWN_MAX_BYTES ? "lourd" : taken;
}

/** Range les pièces avec leur message, puis retire les dépôts bruts. */
export async function keepFiles(
  admin: SupabaseClient,
  files: readonly OpenFile[],
  raw: readonly AgentOutgoing[],
  owner: { messageId: string; userId: string; artisanId: string },
): Promise<void> {
  const rows = files.map((f, at) => ({
    id: f.id,
    message_id: owner.messageId,
    user_id: owner.userId,
    artisan_id: owner.artisanId,
    position: at + 1,
    kind: f.kind,
    clip: f.clip,
    second: f.second,
    name: f.name,
    path: `${owner.userId}/${owner.messageId}/${f.id}.${EXTENSION[f.type]}`,
    mime: MIME_TYPES[f.type],
  }));
  const { error } = await admin.from("assistant_files").insert(rows);
  if (error) throw new Error("pièces non enregistrées");
  await Promise.all(
    rows.map(async (row, at) => {
      const { error: refused } = await admin.storage
        .from(BUCKET)
        .upload(row.path, files[at].bytes, { contentType: row.mime, upsert: false });
      if (refused) throw new Error("pièce non rangée");
    }),
  );
  await admin.storage.from("uploads").remove(raw.map((f) => f.path));
}

/** Pièces des dernières demandes, encore montrées : « et sur la deuxième photo ? ». */
export async function recentFiles(
  admin: SupabaseClient,
  before: readonly StoredMessage[],
  taken: readonly OpenFile[],
  now: Date,
): Promise<Map<string, OpenFile[]>> {
  let room = SHOWN_MAX_BYTES - taken.reduce((sum, f) => sum + f.bytes.length, 0);
  let count = AGENT_FILE_ROWS_MAX - taken.length;
  const open = new Map<string, OpenFile[]>();
  const wanted = before
    .filter((m) => m.fichiers?.length && now.getTime() - Date.parse(m.created_at) < RECENT_MS)
    .slice(-RECENT_MESSAGES)
    .reverse();
  for (const m of wanted) {
    const files = m.fichiers ?? [];
    if (files.length > count) break;
    const read = await Promise.all(
      files.map(async (f): Promise<OpenFile | null> => {
        const bytes = await download(admin, BUCKET, f.path).catch(() => null);
        const type = bytes && detectFileType(bytes);
        return bytes && type ? { ...f, bytes, type } : null;
      }),
    );
    const list = read.filter((f): f is OpenFile => f !== null);
    const weight = list.reduce((sum, f) => sum + f.bytes.length, 0);
    if (weight > room) break;
    room -= weight;
    count -= list.length;
    if (list.length) open.set(m.id, list);
  }
  return open;
}

const LABEL = (f: OpenFile) =>
  f.kind === "video"
    ? `Vidéo ${f.clip}, image à ${f.second} s`
    : f.kind === "photo"
      ? "Photo"
      : `Document « ${f.name} »`;

/** Chaque pièce précédée de son repère. */
export function fileBlocks(
  files: readonly OpenFile[],
  refs: Pick<AgentRefs, "ref">,
): Anthropic.ContentBlockParam[] {
  return files.flatMap((f): Anthropic.ContentBlockParam[] => {
    const data = base64(f.bytes);
    return [
      { type: "text", text: `${LABEL(f)} [${refs.ref("fichier", f.id)}] :` },
      f.type === "pdf"
        ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
        : {
            type: "image",
            source: {
              type: "base64",
              media_type: f.type === "png" ? "image/png" : "image/jpeg",
              data,
            },
          },
    ];
  });
}

/** Pièces ouvertes pendant une question : lues comme ticket, copiées avec un geste. */
export function filesDesk(input: {
  admin: SupabaseClient;
  llm: LlmConfig;
  artisanId: string;
  refs: Pick<AgentRefs, "id" | "ref">;
  fresh: readonly OpenFile[];
  recent: ReadonlyMap<string, OpenFile[]>;
}) {
  const { admin, refs } = input;
  const files = new Map([...input.recent.values()].flat().map((f) => [f.id, f]));
  for (const f of input.fresh) files.set(f.id, f);
  const fresh = new Set(input.fresh.map((f) => f.id));
  const pieces = new Map<string, AgentPiece>();
  for (const { id, kind, name } of files.values()) {
    // Repère connu avant tout appel, même sans avoir montré la pièce.
    refs.ref("fichier", id);
    pieces.set(id, { id, kind, name, fresh: fresh.has(id) });
  }

  /** Ticket ou facture relu à part, avec ses contrôles de totaux, juste avant de noter la dépense. */
  async function ready(call: AgentCall): Promise<void> {
    if (call.tool !== "noter_depense" || typeof call.input.fichier !== "string") return;
    const id = refs.id("fichier", call.input.fichier);
    const piece = id ? pieces.get(id) : undefined;
    const file = id ? files.get(id) : undefined;
    if (!piece || !file || piece.kind === "video" || piece.reading !== undefined) return;
    const read = await readExpenseFile(admin, input.llm, file.bytes, file.type, "artisan-agent");
    piece.reading = read.status === "ok" ? read.reading : null;
  }

  /** Copies d'un geste, dans l'espace où il range ses pièces. */
  async function copy(action: AgentAction): Promise<Piece[]> {
    if (!action.fichiers) return [];
    const { ids, dossier } = action.fichiers;
    const chantier = String(action.args.chantier_id ?? "");
    const [bucket, folder] =
      dossier === "depense"
        ? ["expense-documents", `${input.artisanId}/${crypto.randomUUID()}`]
        : ["chantier-photos", dossier === "suivi" ? chantier : `${chantier}/visite`];
    const made: Piece[] = [];
    try {
      for (const id of ids) {
        const file = files.get(id);
        if (!file) throw new Error("pièce absente");
        const piece = {
          bucket,
          path: `${folder}/${crypto.randomUUID()}.${EXTENSION[file.type]}`,
          mime: MIME_TYPES[file.type],
        };
        const { error } = await admin.storage
          .from(bucket)
          .upload(piece.path, file.bytes, { contentType: piece.mime, upsert: false });
        if (error) throw new Error("copie impossible");
        made.push(piece);
      }
      return made;
    } catch (error) {
      await drop(made);
      throw error;
    }
  }

  async function drop(made: readonly Piece[]): Promise<void> {
    if (made.length) await admin.storage.from(made[0].bucket).remove(made.map((p) => p.path));
  }

  return { pieces, ready, copy, drop };
}
export type FilesDesk = ReturnType<typeof filesDesk>;

/** Efface les fichiers que la base a notés sans usage (discussion effacée, geste annulé). */
export async function emptyTrash(admin: SupabaseClient): Promise<void> {
  const { data } = await admin
    .from("assistant_trash")
    .select("id, bucket, path")
    .order("id")
    .limit(200);
  const rows = (data ?? []) as { id: number; bucket: string; path: string }[];
  for (const bucket of new Set(rows.map((r) => r.bucket))) {
    const mine = rows.filter((r) => r.bucket === bucket);
    const { error } = await admin.storage.from(bucket).remove(mine.map((r) => r.path));
    if (!error) {
      await admin
        .from("assistant_trash")
        .delete()
        .in(
          "id",
          mine.map((r) => r.id),
        );
    }
  }
}
