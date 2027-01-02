// Edge Function data-import (F-519, ADR 0676) : reprendre les données d'un autre logiciel. Les
// fichiers sont dans l'espace privé « data-imports/<entreprise>/<reprise>/… » ; ils sont lus avec le
// jeton du patron (la base décide de l'accès). Trois gestes :
// - « read » : dit ce qu'est un fichier et le lit ; un grand PDF avance par étapes (« progress »), la
//   page rappelle tant qu'il en reste ;
// - « detail » : relève les lignes d'un devis, quand l'artisan l'ouvre ;
// - « quote » : dépose l'original d'un devis signé, puis reprend le devis (artisan_import_quote).
// « clean » vide la corbeille après une annulation. Aucune donnée personnelle dans les journaux.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { PDFDocument } from "pdf-lib";
import {
  gridKind,
  IMPORT_FILE_TYPES,
  IMPORT_MAX_PDF_PAGES,
  IMPORT_PAGES_PER_READ,
  priceListKind,
  recognizeClientColumns,
  type SheetCell,
} from "../../../packages/core/src/data-import.ts";
import {
  keepEveryPage,
  mergeSorted,
  pagesToReread,
  type SortedDocument,
} from "../../../packages/core/src/data-import-documents.ts";
import { detectFileType } from "../../../packages/core/src/files.ts";
import { MAX_IMPORT_ROWS, recognizeColumns } from "../../../packages/core/src/library-import.ts";
import { llmConfig } from "../_shared/ai.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";
import { readGrid } from "../_shared/spreadsheet.ts";
import { emptyTrash } from "../_shared/trash.ts";
import { reader, type Source } from "./reader.ts";

// Une archive entière se trie en une fois ; les devis, lus par un modèle plus cher, à leur ouverture.
const MAX_PER_HOUR = { read: 2500, detail: 120, quote: 400, clean: 60 } as const;
type Action = keyof typeof MAX_PER_HOUR;
/** Un devis se lit par paquets de pages : au-delà, la réponse serait trop longue. */
const PAGES_PER_QUOTE_PART = 5;
/** Documents découpés par appel, et signatures : 10 Mo au plus. */
const SPLITS_PER_CALL = 15;
const MAX_SIGNED_BYTES = 10 * 1024 * 1024;
const UUID = /^[0-9a-f-]{36}$/;

type FileRow = {
  id: string;
  import_id: string;
  artisan_id: string;
  path: string;
  name: string;
  lot: string;
  kind: string | null;
  status: string;
  reading: Record<string, unknown> | null;
};
type Sorted = SortedDocument & { suite: boolean };
/** Un grand PDF en cours : pages triées, puis documents à découper. */
type Progress = {
  pages: number;
  next: number;
  parts: Sorted[];
  /** Pages oubliées à la première lecture, à relire à part. */
  again?: { from: number; to: number }[];
  docs?: SortedDocument[];
  cut?: number;
};

const KIND_OF = {
  devis: { kind: "devis", reason: null },
  facture: { kind: "factures", reason: null },
  avoir: { kind: "factures", reason: null },
  facture_achat: { kind: "autre", reason: "achat" },
  liste_prix: { kind: "autre", reason: "prix_pdf" },
  liste_clients: { kind: "autre", reason: "clients_pdf" },
  autre: { kind: "autre", reason: "autre" },
} as const;

const loadPdf = (bytes: Uint8Array) =>
  PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
async function pagesOf(source: PDFDocument, from: number, to: number): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  const pages = await out.copyPages(
    source,
    Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i),
  );
  for (const page of pages) out.addPage(page);
  return await out.save();
}

Deno.serve(
  withCors(async (req) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const authorization = req.headers.get("Authorization") ?? "";
    const admin = adminClient();
    const token = authorization.replace(/^Bearer\s+/i, "");
    const { data: userData } = token ? await admin.auth.getUser(token) : { data: null };
    const user = userData?.user;
    if (!user) return json({ status: "forbidden" }, 401);

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const action = Object.keys(MAX_PER_HOUR).find((a) => a === body?.action) as Action | undefined;
    if (!action) return json({ status: "invalid" }, 400);
    const { data: allowed } = await admin.rpc("consume_rate_limit", {
      p_key: `data-import:${action}:${user.id}`,
      p_max: MAX_PER_HOUR[action],
      p_window_seconds: 3600,
    });
    if (allowed !== true) return json({ status: "rate_limited" }, 429);

    if (action === "clean") {
      // Une archive annulée compte jusqu'à quelques milliers de fichiers.
      for (let i = 0; i < 20 && (await emptyTrash(admin)) === 200; i++);
      return json({ status: "ok" });
    }

    const fileId = typeof body?.fileId === "string" && UUID.test(body.fileId) ? body.fileId : null;
    if (!fileId) return json({ status: "invalid" }, 400);
    const supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: authorization } },
    });
    // Ligne et fichier lus avec le jeton du patron : son entreprise seulement.
    const { data: row } = await supabase
      .from("data_import_files")
      .select(
        "id, import_id, artisan_id, path, name, lot, kind, status, reading, data_imports!inner(status)",
      )
      .eq("id", fileId)
      .eq("data_imports.status", "en_cours")
      .maybeSingle();
    if (!row) return json({ status: "not_found" }, 404);
    const file = row as unknown as FileRow;
    if (file.status === "repris") return json({ status: "ok" });
    if (action === "read" && file.status !== "depose") return json({ status: "ok" });

    const { data: blob } = await supabase.storage.from("data-imports").download(file.path);
    if (!blob) return json({ status: "missing" }, 404);
    const bytes = new Uint8Array(await blob.arrayBuffer());

    if (action === "quote") return await takeQuote(supabase, admin, file, bytes, body?.quote);

    const llm = llmConfig();
    if (!llm) return json({ status: "unavailable" }, 503);
    const { data: artisan } = await admin
      .from("artisans")
      .select("raison_sociale, siret, assujetti_tva")
      .eq("id", file.artisan_id)
      .single();
    const ai = reader(admin, llm, {
      name: artisan?.raison_sociale ?? null,
      siren: artisan?.siret ? String(artisan.siret).slice(0, 9) : null,
    });
    const save = async (values: Record<string, unknown>) => {
      const { error } = await admin.from("data_import_files").update(values).eq("id", file.id);
      if (error) throw new Error(`enregistrement impossible ${error.code}`);
    };
    const done = async (values: Record<string, unknown>) => {
      await save({ status: "lu", ...values });
      return json({ status: "ok" });
    };
    const sheet = /\.(xlsx|csv)$/.test(file.path);

    if (action === "detail") {
      if (file.kind !== "devis") return json({ status: "invalid" }, 400);
      if (file.reading?.quote) return json({ status: "ok" });
      const parts: Source[] = [];
      if (sheet) {
        const read = await readGrid(bytes.buffer as ArrayBuffer, file.path.endsWith(".csv"));
        if (read) parts.push({ type: "sheet", rows: filledRows(read.grid).slice(0, 600) });
      } else {
        const type = detectFileType(bytes);
        if (type === "pdf") {
          const pdf = await loadPdf(bytes).catch(() => null);
          const count = Math.min(pdf?.getPageCount() ?? 0, IMPORT_PAGES_PER_READ * 2);
          if (pdf && count > PAGES_PER_QUOTE_PART) {
            for (let from = 1; from <= count; from += PAGES_PER_QUOTE_PART) {
              const part = await pagesOf(
                pdf,
                from,
                Math.min(count, from + PAGES_PER_QUOTE_PART - 1),
              );
              parts.push({ type, bytes: part });
            }
          } else parts.push({ type, bytes });
        } else if (type) parts.push({ type, bytes });
      }
      if (!parts.length) return json({ status: "unreadable" });
      const quote = await ai.quote(parts, artisan?.assujetti_tva === false);
      if (quote === "echec") return json({ status: "unavailable" }, 503);
      await save({ reading: { ...file.reading, quote: quote ?? "illisible" } });
      return json({ status: quote ? "ok" : "unreadable" });
    }

    // ——— « read »
    if (sheet) {
      const read = await readGrid(bytes.buffer as ArrayBuffer, file.path.endsWith(".csv"));
      const grid = read
        ? read.grid.map((r) => r.map((c) => (typeof c === "string" ? c.slice(0, 1000) : c)))
        : [];
      if (filledRows(grid).length < 2) return await done({ kind: "autre", reason: "illisible" });
      const prices = recognizeColumns(grid, "ouvrages");
      let kind: "clients" | "prix" | "devis" | "liste" | "autre" | null = gridKind(
        grid,
        prices.complete,
      );
      let headerRow = -1;
      let roles: string[] = [];
      let priceKind: "ouvrages" | "fournitures" = "ouvrages";
      if (kind === "clients") ({ headerRow, roles } = recognizeClientColumns(grid));
      else if (kind === "prix") {
        headerRow = prices.headerRow;
        priceKind = priceListKind(grid[headerRow] ?? [], file.name);
        roles = priceKind === "ouvrages" ? prices.roles : recognizeColumns(grid, priceKind).roles;
      } else if (kind === null) {
        const width = Math.min(
          40,
          grid.slice(0, 50).reduce((w, r) => Math.max(w, r.length), 0),
        );
        const guess = await ai.sheet(grid, width, file.name);
        if (!guess) return json({ status: "unavailable" }, 503);
        headerRow = guess.headerRow;
        if (guess.type === "ouvrages" || guess.type === "fournitures") {
          kind = "prix";
          priceKind = guess.type;
          roles = guess.roles.map((r) => (r === "non" ? "ignore" : r));
        } else {
          kind = guess.type;
          roles = guess.roles;
        }
      }
      if (kind === "liste" || kind === "autre") return await done({ kind: "autre", reason: kind });
      if (kind === "devis") return await done({ kind, reading: { sheet: true } });
      return await done({
        kind,
        reading: {
          grid: grid.slice(0, MAX_IMPORT_ROWS + headerRow + 1),
          headerRow,
          roles,
          tooLong: grid.length - headerRow - 1 > MAX_IMPORT_ROWS,
          ...(kind === "prix" ? { priceKind } : {}),
        },
      });
    }

    const type = detectFileType(bytes);
    if (!type) return await done({ kind: "autre", reason: "illisible" });
    if (type !== "pdf") {
      const docs = await ai.sort({ type, bytes }, 0, 1);
      if (!docs) return json({ status: "unavailable" }, 503);
      return await one(mergeSorted(docs)[0]);
    }

    const pdf = await loadPdf(bytes).catch(() => null);
    const pages = pdf?.getPageCount() ?? 0;
    if (!pdf || pages === 0) return await done({ kind: "autre", reason: "illisible" });
    if (pages > IMPORT_MAX_PDF_PAGES) return await done({ kind: "autre", reason: "trop_de_pages" });
    const state = (file.reading?.progress as Progress | undefined) ?? { pages, next: 1, parts: [] };
    if (!state.docs) {
      const again = state.again?.[0];
      const from = again?.from ?? state.next;
      const to = again?.to ?? Math.min(pages, from + IMPORT_PAGES_PER_READ - 1);
      const whole = from === 1 && to === pages;
      const part = whole ? bytes : await pagesOf(pdf, from, to);
      const docs = await ai.sort({ type: "pdf", bytes: part }, from - 1, to - from + 1);
      if (!docs) return json({ status: "unavailable" }, 503);
      if (again) {
        state.again = state.again?.slice(1);
        state.parts = state.parts.filter((d) => d.type !== "autre" || d.to < from || d.from > to);
      } else state.next = to + 1;
      state.parts.push(...docs);
      if (state.next > pages) {
        state.again ??= pagesToReread(mergeSorted(state.parts), pages, IMPORT_PAGES_PER_READ);
      }
      if (state.next <= pages || state.again?.length) {
        await save({ reading: { progress: state } });
        return json({ status: "progress", done: state.next - 1, total: pages });
      }
      const all = mergeSorted(state.parts);
      const real = keepEveryPage(all, pages);
      state.docs = real.length ? real : all.slice(0, 1);
      state.cut = 0;
      if (state.docs.length <= 1) return await one(state.docs[0]);
    }

    // Toutes les factures dans un seul PDF : chacune devient son propre fichier.
    const docs = state.docs;
    const batch = docs.slice(state.cut ?? 0, (state.cut ?? 0) + SPLITS_PER_CALL);
    const rows = [];
    for (const doc of batch) {
      const part = await pagesOf(pdf, doc.from, Math.min(doc.to, pages));
      const path = `${file.artisan_id}/${file.import_id}/${crypto.randomUUID()}.pdf`;
      const { error } = await admin.storage
        .from("data-imports")
        .upload(path, part, { contentType: IMPORT_FILE_TYPES.pdf, upsert: false });
      if (error) return json({ status: "unavailable" }, 503);
      rows.push({
        import_id: file.import_id,
        artisan_id: file.artisan_id,
        path,
        name: file.name,
        lot: file.lot,
        size_bytes: part.byteLength,
        status: "lu",
        ...KIND_OF[doc.type],
        reading: { doc },
      });
    }
    const { error: insertError } = await admin.from("data_import_files").insert(rows);
    if (insertError) return json({ status: "unavailable" }, 503);
    state.cut = (state.cut ?? 0) + batch.length;
    if (state.cut < docs.length) {
      await save({ reading: { progress: state } });
      return json({ status: "progress", done: pages, total: pages });
    }
    return await done({ kind: "autre", reason: "decoupe", reading: null });

    /** Un fichier qui ne contient qu'un document. */
    async function one(doc: SortedDocument | undefined) {
      if (!doc) return await done({ kind: "autre", reason: "illisible", reading: null });
      return await done({ ...KIND_OF[doc.type], reading: { doc } });
    }
  }),
);

const filledRows = (grid: SheetCell[][]) =>
  grid.filter((r) => r.some((c) => c !== null && c !== ""));

/** Reprend un devis. Signé : son original (une photo devient un PDF) est déposé d'abord. */
async function takeQuote(
  supabase: SupabaseClient,
  admin: SupabaseClient,
  file: FileRow,
  bytes: Uint8Array,
  quote: unknown,
): Promise<Response> {
  if (file.kind !== "devis" || !quote || typeof quote !== "object") {
    return json({ status: "invalid" }, 400);
  }
  const signed = (quote as { state?: unknown }).state === "signe";
  const path = `reprises/${file.artisan_id}/${file.id}.pdf`;
  if (signed) {
    const type = detectFileType(bytes);
    if (!type) return json({ status: "invalid" }, 400);
    let pdf = bytes;
    if (type !== "pdf") {
      const doc = await PDFDocument.create();
      const image = type === "png" ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      // Une photo sur une page A4, entière.
      const scale = Math.min(595 / image.width, 842 / image.height);
      const size = { width: image.width * scale, height: image.height * scale };
      const page = doc.addPage([595, 842]);
      page.drawImage(image, { ...size, x: (595 - size.width) / 2, y: (842 - size.height) / 2 });
      pdf = await doc.save();
    }
    if (pdf.byteLength > MAX_SIGNED_BYTES) return json({ status: "too_large" }, 413);
    const { error } = await admin.storage
      .from("quote-signatures")
      .upload(path, pdf, { contentType: IMPORT_FILE_TYPES.pdf, upsert: true });
    if (error) return json({ status: "unavailable" }, 503);
  }
  const { data, error } = await supabase.rpc("artisan_import_quote", {
    p_file_id: file.id,
    p_quote: quote,
  });
  if (error) {
    if (signed) await admin.storage.from("quote-signatures").remove([path]);
    console.error("data-import : devis refusé", error.code);
    return json(
      { status: "refused", message: error.code === "22023" ? error.message : null },
      error.code === "42501" ? 403 : 400,
    );
  }
  return json({
    status: "ok",
    chantierId: (data as { chantier_id?: string } | null)?.chantier_id ?? null,
  });
}
