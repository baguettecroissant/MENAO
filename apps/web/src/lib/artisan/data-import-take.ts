import {
  clientIdByName,
  importedQuote,
  type ImportPile,
  type ImportSource,
  knownQuoteClient,
  planClients,
} from "@menao/core";
import type { Json } from "@menao/db";
import type { AgendaClient } from "./agenda-data";
import { PRO_KEY } from "./agenda-queries";
import { fetchCarnet } from "./clients-data";
import {
  clientsOfFile,
  type FileAnswers,
  fetchImport,
  type ImportFile,
  type ImportModel,
  importKeyOf,
  type ImportState,
  knownClients,
  patchFiles,
  patchImport,
} from "./data-import";
import { callImport, type ImportContext } from "./data-import-runner";
import { finishPriceImport } from "./data-import-actions";
import { libraryQuery } from "./library-queries";

/** Reprendre, annuler, répondre (F-519) : ce qui écrit dans l'entreprise de l'artisan. */

const json = (value: unknown) => value as NonNullable<Json>;
/** Une lecture ou une écriture refusée arrête la reprise ; ce qui est fait le reste. */
function must<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

/** La reprise en cours, ouverte au besoin ; son logiciel peut changer. */
export async function openImport(
  { supabase, queryClient, artisanId }: ImportContext,
  state: ImportState,
  source: ImportSource,
): Promise<boolean> {
  const { error } = state.current
    ? await supabase.from("data_imports").update({ source }).eq("id", state.current.id)
    : await supabase.from("data_imports").insert({ artisan_id: artisanId, source });
  if (error) return false;
  const fresh = await fetchImport(supabase, artisanId).catch(() => null);
  if (!fresh) return false;
  queryClient.setQueryData(importKeyOf(artisanId), fresh);
  return true;
}

/** Réponse sur les prix déjà là : à l'écran tout de suite, puis enregistrée. */
export async function answerPrices(
  { supabase, queryClient, artisanId }: ImportContext,
  importId: string,
  update: boolean,
): Promise<boolean> {
  patchImport(queryClient, artisanId, (s) => ({
    ...s,
    current: s.current && { ...s.current, answers: { ...s.current.answers, update } },
  }));
  const { error } = await supabase
    .from("data_imports")
    .update({ answers: { update } })
    .eq("id", importId);
  return !error;
}

/** Enregistrements d'un même fichier, l'un après l'autre : le dernier écrit est le dernier tapé. */
const saving = new Map<string, Promise<unknown>>();
export function answerFile(
  { supabase, queryClient, artisanId }: ImportContext,
  file: ImportFile,
  change: FileAnswers,
): Promise<boolean> {
  let answers: FileAnswers = { ...file.answers, ...change };
  patchFiles(queryClient, artisanId, (files) =>
    files.map((f) => {
      if (f.id !== file.id) return f;
      answers = { ...f.answers, ...change };
      return { ...f, answers };
    }),
  );
  const save = (saving.get(file.id) ?? Promise.resolve()).then(async () => {
    const { error } = await supabase
      .from("data_import_files")
      .update({ answers: json(answers) })
      .eq("id", file.id);
    return !error;
  });
  saving.set(
    file.id,
    save.catch(() => undefined),
  );
  return save.catch(() => false);
}

/** Un devis que l'artisan ne reprend pas. */
export async function dropFile(
  { supabase, queryClient, artisanId }: ImportContext,
  file: ImportFile,
): Promise<boolean> {
  const { error } = await supabase.from("data_import_files").delete().eq("id", file.id);
  if (error) return false;
  patchFiles(queryClient, artisanId, (files) => files.filter((f) => f.id !== file.id));
  return true;
}

export type TakeProgress = { pile: ImportPile; done: number; total: number };
export type Refusal = { fileId: string; title: string | null; why: string | null };

const INVOICES_PER_CALL = 500;

/**
 * Range dans l'entreprise tout ce qui est prêt. Une coupure ne perd ni ne double rien : chaque
 * fichier repris est marqué par la base, la suite reprend où elle s'était arrêtée.
 */
export async function takeImport(
  ctx: ImportContext,
  state: ImportState,
  model: ImportModel,
  onProgress: (progress: TakeProgress) => void,
): Promise<{ refused: Refusal[] }> {
  const { supabase, artisanId } = ctx;
  const importId = state.current?.id;
  if (!importId) return { refused: [] };
  await Promise.all(saving.values());
  const carnet = async () => knownClients((await fetchCarnet(supabase)).clients);

  const clientFiles = model.clients.files.filter((f) => f.named);
  for (const [i, { file }] of clientFiles.entries()) {
    onProgress({ pile: "clients", done: i, total: clientFiles.length });
    const { ready, toFix } = clientsOfFile(file);
    const plan = planClients(ready, await carnet());
    const rows = [
      ...plan.fresh.map((c) => ({ ...c, clientId: null })),
      ...plan.known.map(({ client, id }) => ({ ...client, clientId: id })),
    ];
    must(
      await supabase.rpc("artisan_import_clients", {
        p_file_id: file.id,
        p_rows: json(rows),
        p_done: toFix.length === 0,
      }),
    );
  }

  if (model.prix.ok && model.prix.files.length > 0) {
    const { files, update } = model.prix;
    for (const [i, { file, kind, rows }] of files.entries()) {
      onProgress({ pile: "prix", done: i, total: files.length });
      must(
        await supabase.rpc("artisan_import_prices", {
          p_file_id: file.id,
          p_kind: kind,
          p_rows: json(rows),
          p_update: update === true,
        }),
      );
    }
    await finishPriceImport();
  }

  const refused: Refusal[] = [];
  const quotes = model.devis.items.filter((q) => q.checked);
  let book = quotes.length || model.factures.count ? await carnet() : [];
  for (const [i, { file, quote, review, title, numero }] of quotes.entries()) {
    onProgress({ pile: "devis", done: i, total: quotes.length });
    if (!quote || quote === "illisible" || !review?.client) continue;
    const clientId = knownQuoteClient(review.client, book);
    const answer = await callImport(supabase, {
      action: "quote",
      fileId: file.id,
      quote: importedQuote(quote, file.answers, review, clientId),
    });
    if (answer.status === "refused" || answer.status === "too_large") {
      refused.push({ fileId: file.id, title: title ?? numero, why: answer.message ?? null });
      await answerFile(ctx, file, { checked: false });
    } else if (answer.status !== "ok") throw new Error(answer.status);
    // Le devis suivant du même client doit retrouver sa fiche.
    else if (!clientId) book = await carnet();
  }

  const invoices = model.factures.items;
  for (let from = 0; from < invoices.length; from += INVOICES_PER_CALL) {
    onProgress({ pile: "factures", done: from, total: invoices.length });
    const rows = invoices.slice(from, from + INVOICES_PER_CALL).map((invoice) => ({
      ...invoice,
      clientId: clientIdByName(invoice.clientName, book),
    }));
    must(
      await supabase.rpc("artisan_archive_invoices", { p_import_id: importId, p_rows: json(rows) }),
    );
  }

  // Plus rien à faire, sinon de vieux devis que l'artisan a laissés : la reprise se ferme.
  const left = await fetchImport(supabase, artisanId);
  const old = new Set(model.devis.old.map((q) => q.file.id));
  const open = left.files.filter((f) => f.status !== "repris" && f.kind !== "autre");
  if (open.every((f) => old.has(f.id))) {
    must(
      await supabase.rpc("artisan_close_import", { p_import_id: importId, p_force: old.size > 0 }),
    );
    void callImport(supabase, { action: "clean" }).catch(() => undefined);
  }
  await refreshSpace(ctx);
  return { refused };
}

/** Le client, le chantier ou le prix repris est là dans tous les écrans. */
async function refreshSpace({ queryClient, artisanId }: ImportContext) {
  await queryClient.invalidateQueries({ queryKey: importKeyOf(artisanId) });
  void queryClient.invalidateQueries({ queryKey: PRO_KEY });
  void queryClient.invalidateQueries({ queryKey: libraryQuery.queryKey });
}

/** Annule une reprise ; rend ce qui reste, parce que modifié depuis. null si c'est refusé. */
export async function cancelImport(
  ctx: ImportContext,
  importId: string,
): Promise<Partial<Record<"clients" | "prix" | "devis", number>> | null> {
  const { data, error } = await ctx.supabase.rpc("artisan_cancel_import", {
    p_import_id: importId,
  });
  if (error) return null;
  void callImport(ctx.supabase, { action: "clean" }).catch(() => undefined);
  await finishPriceImport().catch(() => undefined);
  await refreshSpace(ctx);
  return (data ?? {}) as Partial<Record<"clients" | "prix" | "devis", number>>;
}

/** Adresse signée d'un original, pour le montrer à côté de sa lecture. */
export async function originalUrl(supabase: AgendaClient, path: string): Promise<string | null> {
  const { data } = await supabase.storage.from("data-imports").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}
