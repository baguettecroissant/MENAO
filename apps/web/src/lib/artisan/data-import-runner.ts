"use client";

import {
  IMPORT_FILE_TYPES,
  IMPORT_MAX_FILE_BYTES,
  IMPORT_MAX_FILES,
  importExtension,
  isHiddenEntry,
  nearBase,
} from "@menao/core";
import { FunctionsHttpError } from "@supabase/supabase-js";
import type { QueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import type { LocalRejection } from "@/i18n/reprise";
import { resizeImage } from "@/lib/upload/client";
import { readZip } from "@/lib/upload/plan-zip";
import type { AgendaClient } from "./agenda-data";
import { fetchImportFile, type ImportFile, importKeyOf, patchFiles } from "./data-import";

/**
 * Dépôt et lecture des fichiers d'une reprise (F-519). Hors des écrans : l'artisan peut ouvrir une
 * autre page de MENAO, l'envoi et le tri continuent. Les fichiers déjà déposés se lisent au retour,
 * même après avoir tout fermé.
 */
export type ImportContext = { supabase: AgendaClient; queryClient: QueryClient; artisanId: string };

/** Un fichier choisi : une archive en contient plusieurs. */
export type LotProgress = {
  /** Un dossier ZIP s'ouvre. */
  opening: boolean;
  total: number;
  sent: number;
  failed: { name: string; why: LocalRejection }[];
};
type State = {
  lots: Record<string, LotProgress>;
  /** Fichiers en lecture ; pour un grand PDF, les pages déjà lues. */
  reading: Record<string, { done: number; total: number } | null>;
  /** Lectures arrêtées : « Réessayer ». */
  stuck: Record<string, "lecture" | "quota">;
  /** Devis dont les lignes se lisent, ou n'ont pas pu se lire. */
  details: Record<string, "lit" | "lecture" | "quota">;
};

const EMPTY: State = { lots: {}, reading: {}, stuck: {}, details: {} };
let state = EMPTY;
const listeners = new Set<() => void>();
function set(change: Partial<State>) {
  state = { ...state, ...change };
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useImportRunner = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => EMPTY,
  );
/** Une autre reprise commence : rien ne reste de la précédente. */
export const resetRunner = () => set(EMPTY);

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** Quelques tâches à la fois, dans l'ordre. */
function pool(size: number) {
  const queue: (() => Promise<void>)[] = [];
  let running = 0;
  const next = () => {
    while (running < size) {
      const task = queue.shift();
      if (!task) return;
      running++;
      void task()
        .catch(() => undefined)
        .finally(() => {
          running--;
          next();
        });
    }
  };
  return (task: () => Promise<void>) => {
    queue.push(task);
    next();
  };
}
const sendLater = pool(4);
const readLater = pool(6);

const PHOTO_SIDE = 2400;
const clip = (text: string) => text.slice(-300);

type Entry = { name: string; open: () => Promise<File | null> };

/** Dépose les fichiers choisis, dossiers ZIP ouverts, puis les fait lire. */
export async function depositFiles(
  ctx: ImportContext,
  importId: string,
  present: readonly ImportFile[],
  files: readonly File[],
): Promise<void> {
  let room = IMPORT_MAX_FILES - present.length;
  const lots = files.map((file) => ({ file, lot: clip(file.name) }));
  const fresh = Object.fromEntries(
    lots.map(({ file, lot }) => [
      lot,
      { opening: importExtension(file.name) === "zip", total: 1, sent: 0, failed: [] },
    ]),
  );
  set({ lots: { ...state.lots, ...fresh } });
  for (const { file, lot } of lots) {
    const update = (change: (l: LotProgress) => Partial<LotProgress>) => {
      const now = state.lots[lot];
      if (now) set({ lots: { ...state.lots, [lot]: { ...now, ...change(now) } } });
    };
    const fail = (name: string, why: LocalRejection) =>
      update((l) => ({ sent: l.sent + 1, failed: [...l.failed, { name, why }] }));
    let entries: Entry[] = [{ name: lot, open: async () => file }];
    if (importExtension(file.name) === "zip") {
      const zip = await readZip(file);
      if (!zip) {
        update(() => ({ opening: false }));
        fail(file.name, "zip");
        continue;
      }
      entries = zip.names
        .filter((name) => !isHiddenEntry(name))
        .map((name) => ({ name: clip(name), open: () => zip.extract(name) }));
      update(() => ({ opening: false, total: entries.length }));
    }
    // Le même fichier choisi deux fois ne se dépose qu'une fois.
    const known = new Set(present.filter((f) => f.lot === lot).map((f) => f.name));
    for (const entry of entries) {
      if (known.has(entry.name)) {
        update((l) => ({ sent: l.sent + 1 }));
        continue;
      }
      if (--room < 0) {
        fail(entry.name, "trop");
        continue;
      }
      sendLater(async () => {
        const why = await send(ctx, importId, lot, entry);
        if (why) fail(entry.name, why);
        else update((l) => ({ sent: l.sent + 1 }));
      });
    }
  }
}

/** Un fichier : prêt à envoyer, sa ligne, son dépôt, puis sa lecture. Rend le motif d'un refus. */
async function send(
  { supabase, queryClient, artisanId }: ImportContext,
  importId: string,
  lot: string,
  entry: Entry,
): Promise<LocalRejection | null> {
  const name = entry.name.toLowerCase();
  if (/\.xls$/.test(name)) return "ancien_excel";
  if (/\.(docx?|odt|rtf|pages)$/.test(name)) return "word";
  const photo = /\.(jpe?g|png|heic|heif|webp)$/.test(name);
  const ext = photo ? "jpg" : importExtension(name);
  if (!ext || ext === "zip") return "type";
  const source = await entry.open();
  if (!source || source.size === 0) return "envoi";
  // Le dépôt se fie au type du fichier : une archive n'en donne aucun, Windows se trompe sur les CSV.
  let blob: Blob = new Blob([source], { type: IMPORT_FILE_TYPES[ext] });
  if (photo) {
    // Une photo d'iPhone pèse trop et penche parfois : réduite et redressée.
    const reduced = await resizeImage(source, PHOTO_SIDE, { quality: 0.88 }).catch(() => null);
    if (!reduced) return "photo";
    blob = reduced;
  }
  if (blob.size > IMPORT_MAX_FILE_BYTES) return "trop_lourd";

  const id = crypto.randomUUID();
  const path = `${artisanId}/${importId}/${id}.${ext}`;
  const row = {
    id,
    import_id: importId,
    artisan_id: artisanId,
    path,
    name: entry.name,
    lot,
    size_bytes: blob.size,
  };
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await pause(1500 * attempt);
    const { error } = await supabase.from("data_import_files").insert(row);
    // Déjà inscrit par l'essai d'avant, dont la réponse s'est perdue.
    if (error && error.code !== "23505") continue;
    const sent = await supabase.storage
      .from("data-imports")
      .upload(path, blob, { contentType: IMPORT_FILE_TYPES[ext], upsert: false });
    if (sent.error && !/exist/i.test(sent.error.message)) continue;
    const file: ImportFile = {
      id,
      name: entry.name,
      lot,
      path,
      sizeBytes: blob.size,
      kind: null,
      status: "depose",
      reason: null,
      reading: null,
      answers: {},
      doneLines: [],
      createdAt: new Date().toISOString(),
    };
    patchFiles(queryClient, artisanId, (files) => [...files, file]);
    readFiles({ supabase, queryClient, artisanId }, [file]);
    return null;
  }
  await supabase.from("data_import_files").delete().eq("id", id);
  return "envoi";
}

const without = <T>(record: Record<string, T>, id: string) =>
  Object.fromEntries(Object.entries(record).filter(([key]) => key !== id));

/** Fait lire les fichiers déposés ; ceux déjà en route ne repartent pas. */
export function readFiles(ctx: ImportContext, files: readonly ImportFile[]): void {
  const fresh = files.filter((f) => f.status === "depose" && !(f.id in state.reading));
  if (fresh.length === 0) return;
  let { stuck } = state;
  for (const { id } of fresh) stuck = without(stuck, id);
  set({
    reading: { ...state.reading, ...Object.fromEntries(fresh.map(({ id }) => [id, null])) },
    stuck,
  });
  for (const file of fresh) {
    readLater(async () => {
      const why = await read(ctx, file).catch(() => "lecture" as const);
      set({
        reading: without(state.reading, file.id),
        ...(why ? { stuck: { ...state.stuck, [file.id]: why } } : {}),
      });
    });
  }
}

/** Appel de la fonction de lecture ; son statut, même quand elle refuse. */
export async function callImport(
  supabase: AgendaClient,
  body: Record<string, unknown>,
): Promise<{ status: string; message?: string | null; done?: number; total?: number }> {
  const { data, error } = await supabase.functions.invoke<{ status: string }>(
    nearBase("data-import"),
    { method: "POST", body },
  );
  if (error instanceof FunctionsHttpError) {
    return (
      ((await error.context.json().catch(() => null)) as { status: string } | null) ?? {
        status: "error",
      }
    );
  }
  return data ?? { status: "error" };
}

async function read(
  { supabase, queryClient, artisanId }: ImportContext,
  file: ImportFile,
): Promise<"lecture" | "quota" | null> {
  for (let tries = 0; tries < 4;) {
    const answer = await callImport(supabase, { action: "read", fileId: file.id });
    if (answer.status === "ok") {
      const fresh = await fetchImportFile(supabase, file.id);
      if (!fresh || fresh.reason === "decoupe") {
        // Un grand PDF est devenu plusieurs documents.
        await queryClient.invalidateQueries({ queryKey: importKeyOf(artisanId) });
      } else {
        patchFiles(queryClient, artisanId, (files) =>
          files.map((f) => (f.id === fresh.id ? fresh : f)),
        );
      }
      return null;
    }
    if (answer.status === "progress") {
      set({
        reading: {
          ...state.reading,
          [file.id]: { done: answer.done ?? 0, total: answer.total ?? 0 },
        },
      });
      continue;
    }
    if (answer.status === "rate_limited") return "quota";
    if (answer.status === "missing" || answer.status === "not_found") {
      // L'envoi s'était arrêté en route : le fichier est à choisir à nouveau.
      if (answer.status === "missing") {
        await supabase.from("data_import_files").delete().eq("id", file.id);
        const lot = state.lots[file.lot] ?? { opening: false, total: 1, sent: 1, failed: [] };
        set({
          lots: {
            ...state.lots,
            [file.lot]: { ...lot, failed: [...lot.failed, { name: file.name, why: "envoi" }] },
          },
        });
      }
      patchFiles(queryClient, artisanId, (files) => files.filter((f) => f.id !== file.id));
      return null;
    }
    tries++;
    await pause(2000 * tries);
  }
  return "lecture";
}

/** Lit les lignes d'un devis ; un devis déjà lu, ou en train, ne repart pas. */
export async function readQuote(
  { supabase, queryClient, artisanId }: ImportContext,
  file: ImportFile,
): Promise<void> {
  if (file.reading?.quote || state.details[file.id] === "lit") return;
  set({ details: { ...state.details, [file.id]: "lit" } });
  const answer = await callImport(supabase, { action: "detail", fileId: file.id }).catch(() => ({
    status: "error",
  }));
  const fresh =
    answer.status === "ok" ? await fetchImportFile(supabase, file.id).catch(() => null) : null;
  if (fresh?.reading?.quote) {
    patchFiles(queryClient, artisanId, (files) =>
      files.map((f) => (f.id === fresh.id ? { ...f, reading: fresh.reading } : f)),
    );
    set({ details: without(state.details, file.id) });
  } else {
    const why = answer.status === "rate_limited" ? "quota" : "lecture";
    set({ details: { ...state.details, [file.id]: why } });
  }
}

/** Retire un fichier choisi, avec tout ce qu'il contenait. */
export async function removeLot(
  { supabase, queryClient, artisanId }: ImportContext,
  files: readonly ImportFile[],
  lot: string,
): Promise<boolean> {
  const ids = files.filter((f) => f.lot === lot && f.status !== "repris").map((f) => f.id);
  for (let from = 0; from < ids.length; from += 100) {
    const { error } = await supabase
      .from("data_import_files")
      .delete()
      .in("id", ids.slice(from, from + 100));
    if (error) return false;
  }
  set({ lots: without(state.lots, lot) });
  const gone = new Set(ids);
  patchFiles(queryClient, artisanId, (all) => all.filter((f) => !gone.has(f.id)));
  return true;
}
