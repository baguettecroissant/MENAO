import {
  buildClients,
  buildImportRows,
  classifyImport,
  clientRoleOfHeader,
  type ClientFixes,
  type ClientMatch,
  type ClientRole,
  type ClientToFix,
  columnLetter,
  type ImportClient,
  importClientName,
  type ImportFileKind,
  type ImportKind,
  importKey,
  type ImportPile,
  type ImportRejection,
  type ImportRole,
  type ImportRow,
  type ImportSource,
  importRolesFor,
  invoiceYears,
  isOldQuote,
  type KnownClient,
  knownQuoteClient,
  planClients,
  type QuoteAnswer,
  type QuoteReview,
  type ReadQuote,
  reviewQuote,
  type SheetCell,
  sheetText,
  type SortedDocument,
} from "@menao/core";
import type { CarnetClient } from "@menao/validation";
import type { Database } from "@menao/db";
import type { QueryClient } from "@tanstack/react-query";
import { allRows } from "@/lib/supabase/all-rows";
import type { AgendaClient } from "./agenda-data";
import { PRO_KEY } from "./agenda-queries";
import type { Library } from "./library";

/**
 * Reprise des données d'un autre logiciel (F-519, ADR 0676) : la reprise en cours, ses fichiers, et
 * ce qu'ils donnent une fois rangés en quatre piles. Les règles sont dans packages/core ; ici, on
 * rapproche les lectures du carnet et de la bibliothèque.
 */
export const importKeyOf = (artisanId: string) => [...PRO_KEY, "reprise", artisanId] as const;
export const archivedInvoicesKey = (artisanId: string) =>
  [...PRO_KEY, "factures-avant", artisanId] as const;

type Row = Database["public"]["Tables"];
export type DataImport = {
  id: string;
  source: ImportSource;
  status: "en_cours" | "terminee" | "annulee";
  /** « Prendre les prix du fichier » (vrai) ou « Garder ceux de MENAO » ; absent : pas répondu. */
  answers: { update?: boolean };
  counts: Partial<Record<ImportPile | "completes" | "prix_maj", number>>;
  createdAt: string;
};
/** Tableur lu : sa grille, sa ligne de titres et le rôle de chaque colonne. */
type SheetReading = {
  grid?: SheetCell[][];
  headerRow?: number;
  roles?: string[];
  tooLong?: boolean;
  priceKind?: ImportKind;
};
export type FileReading = SheetReading & {
  doc?: SortedDocument;
  /** Devis fait au tableur : pas d'original à joindre. */
  sheet?: boolean;
  quote?: ReadQuote | "illisible";
};
export type FileAnswers = QuoteAnswer & {
  roles?: string[];
  fixes?: ClientFixes;
  /** Lignes de clients écartées. */
  skip?: number[];
};
export type ImportFile = {
  id: string;
  name: string;
  /** Le fichier choisi : l'archive d'où vient celui-ci, ou lui-même. */
  lot: string;
  path: string;
  sizeBytes: number;
  kind: ImportFileKind | null;
  status: "depose" | "lu" | "repris";
  reason: ImportRejection | null;
  reading: FileReading | null;
  answers: FileAnswers;
  doneLines: number[];
  createdAt: string;
};
export type ImportState = {
  current: DataImport | null;
  /** Reprises finies, la plus récente d'abord. */
  past: DataImport[];
  files: ImportFile[];
};

const IMPORT_COLUMNS = "id, source, status, answers, counts, created_at";
const FILE_COLUMNS =
  "id, name, lot, path, size_bytes, kind, status, reason, reading, answers, done_lines, created_at";

const toImport = (
  row: Pick<
    Row["data_imports"]["Row"],
    "id" | "source" | "status" | "answers" | "counts" | "created_at"
  >,
): DataImport => ({
  id: row.id,
  source: row.source as ImportSource,
  status: row.status as DataImport["status"],
  answers: (row.answers ?? {}) as DataImport["answers"],
  counts: (row.counts ?? {}) as DataImport["counts"],
  createdAt: row.created_at,
});
export const toImportFile = (
  row: Pick<
    Row["data_import_files"]["Row"],
    | "id"
    | "name"
    | "lot"
    | "path"
    | "size_bytes"
    | "kind"
    | "status"
    | "reason"
    | "reading"
    | "answers"
    | "done_lines"
    | "created_at"
  >,
): ImportFile => ({
  id: row.id,
  name: row.name,
  lot: row.lot,
  path: row.path,
  sizeBytes: row.size_bytes,
  kind: row.kind as ImportFile["kind"],
  status: row.status as ImportFile["status"],
  reason: row.reason as ImportFile["reason"],
  reading: row.reading as FileReading | null,
  answers: (row.answers ?? {}) as FileAnswers,
  doneLines: row.done_lines,
  createdAt: row.created_at,
});

export async function fetchImport(supabase: AgendaClient, artisanId: string): Promise<ImportState> {
  const { data, error } = await supabase
    .from("data_imports")
    .select(IMPORT_COLUMNS)
    .eq("artisan_id", artisanId)
    .neq("status", "annulee")
    .order("created_at", { ascending: false })
    .limit(10);
  if (error) throw new Error(error.message);
  const imports = data.map(toImport);
  const current = imports.find((i) => i.status === "en_cours") ?? null;
  const rows = current
    ? await allRows((from, to) =>
        supabase
          .from("data_import_files")
          .select(FILE_COLUMNS)
          .eq("import_id", current.id)
          // Un grand PDF découpé : ses documents ont chacun leur ligne.
          .or("reason.is.null,reason.neq.decoupe")
          .order("created_at")
          .order("id")
          .range(from, to),
      )
    : [];
  return {
    current,
    past: imports.filter((i) => i.status === "terminee"),
    files: rows.map(toImportFile),
  };
}

export async function fetchImportFile(
  supabase: AgendaClient,
  id: string,
): Promise<ImportFile | null> {
  const { data, error } = await supabase
    .from("data_import_files")
    .select(FILE_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data && toImportFile(data);
}

/** Change la reprise en cache, sans la relire. */
export const patchImport = (
  queryClient: QueryClient,
  artisanId: string,
  change: (state: ImportState) => ImportState,
) =>
  queryClient.setQueryData<ImportState>(importKeyOf(artisanId), (state) => state && change(state));
export const patchFiles = (
  queryClient: QueryClient,
  artisanId: string,
  change: (files: ImportFile[]) => ImportFile[],
) => patchImport(queryClient, artisanId, (s) => ({ ...s, files: change(s.files) }));

// ——— Carnet
export const knownClients = (
  carnet: readonly CarnetClient[],
): (KnownClient & { siren: string | null })[] =>
  carnet
    .filter((c) => c.origin === "client")
    .map((c) => ({
      id: c.client_id,
      firstName: c.first_name,
      lastName: c.last_name,
      companyName: c.company_name,
      email: c.email,
      phone: c.phone,
      codePostal: c.code_postal,
      siren: c.siren,
    }));

/** Ce que le fichier ajouterait à une fiche déjà là. */
const completes = (client: ImportClient, card: CarnetClient | undefined) =>
  !card ||
  (!card.email && !!client.email) ||
  (!card.phone && !!client.phone) ||
  (!card.adresse && !!client.adresse) ||
  (!card.code_postal && !!client.codePostal) ||
  (!card.ville_nom && !!client.ville) ||
  (!card.notes && !!client.notes) ||
  (card.kind === "pro" && !card.siren && !!client.siren);

// ——— Tableurs
export type SheetColumn = { title: string; example: string; role: string };
const columnsOf = (
  reading: FileReading,
  roles: readonly string[],
  untitled: (letter: string) => string,
): SheetColumn[] => {
  const grid = reading.grid ?? [];
  const header = reading.headerRow ?? -1;
  return roles.map((role, i) => ({
    role,
    title: (header >= 0 && sheetText(grid[header]?.[i])) || untitled(columnLetter(i)),
    example:
      grid
        .slice(header + 1, header + 40)
        .map((row) => sheetText(row[i]))
        .find(Boolean) ?? "",
  }));
};
/** Colonnes utiles à montrer : celles qui portent quelque chose. */
export const shownColumns = (columns: readonly SheetColumn[]) =>
  columns.map((column, index) => ({ ...column, index })).filter((c) => c.example !== "");

/** Un rôle ne va qu'à une colonne, sauf ceux qui se complètent (fixe et portable, adresse…). */
export function withRole(
  roles: readonly string[],
  index: number,
  role: string,
  repeated: readonly string[],
  none: string,
): string[] {
  return roles.map((r, i) =>
    i === index ? role : r === role && role !== none && !repeated.includes(role) ? none : r,
  );
}
export const REPEATED_CLIENT_ROLES = ["tel", "adresse", "note"] as const;

export type ClientsFile = {
  file: ImportFile;
  roles: ClientRole[];
  ready: ImportClient[];
  toFix: ClientToFix[];
  named: boolean;
};
/** Fiches d'un fichier, corrections et lignes écartées comprises ; celles déjà reprises en moins. */
export function clientsOfFile(file: ImportFile): ClientsFile {
  const { grid = [], headerRow = -1, roles: read = [] } = file.reading ?? {};
  const roles = (file.answers.roles ?? read) as ClientRole[];
  const named = roles.includes("nom") || roles.includes("societe");
  const built = named
    ? buildClients(grid, headerRow, roles, file.answers.fixes)
    : { ready: [], toFix: [] };
  const gone = new Set([...file.doneLines, ...(file.answers.skip ?? [])]);
  return {
    file,
    roles,
    named,
    ready: built.ready.filter((c) => !gone.has(c.line)),
    toFix: built.toFix.filter((c) => !gone.has(c.line)),
  };
}

export type PricesFile = {
  file: ImportFile;
  kind: ImportKind;
  roles: ImportRole[];
  rows: ImportRow[];
  complete: boolean;
};
export function pricesOfFile(file: ImportFile): PricesFile & { skipped: number } {
  const { grid = [], headerRow = -1, roles: read = [], priceKind } = file.reading ?? {};
  const kind = priceKind ?? "ouvrages";
  const roles = (file.answers.roles ?? read) as ImportRole[];
  const complete = roles.includes("designation") && roles.includes("price");
  const { rows, issues } = complete
    ? buildImportRows(grid, headerRow, roles)
    : { rows: [], issues: [] };
  return { file, kind, roles, rows, complete, skipped: issues.length };
}

// ——— Les quatre piles
export type KnownLine = { label: string; by: ClientMatch; completed: boolean };
export type PriceLine = {
  designation: string;
  unit: string;
  cents: number;
  /** Prix différent déjà dans la bibliothèque ; null si rien ne se contredit. */
  here: number | null;
};
export type QuoteItem = {
  file: ImportFile;
  doc: SortedDocument | null;
  title: string | null;
  numero: string | null;
  clientName: string | null;
  issuedOn: string | null;
  totalTtcCents: number | null;
  quote: ReadQuote | "illisible" | null;
  review: QuoteReview | null;
  checked: boolean;
};
export type InvoiceItem = {
  fileId: string;
  kind: "facture" | "avoir";
  numero: string | null;
  clientName: string | null;
  title: string | null;
  issuedOn: string | null;
  totalCents: number | null;
};

export type ImportModel = ReturnType<typeof importModel>;
export function importModel(
  state: ImportState,
  {
    carnet,
    library,
    today,
    untitled,
  }: {
    carnet: readonly CarnetClient[];
    library: Pick<Library, "works" | "supplies">;
    today: string;
    untitled: (letter: string) => string;
  },
) {
  const open = state.files.filter((f) => f.status === "lu");
  const of = (kind: ImportPile) => open.filter((f) => f.kind === kind);

  // Clients : un fichier après l'autre, le second retrouve les fiches du premier.
  const cards = new Map(carnet.map((c) => [c.client_id, c]));
  const known = knownClients(carnet);
  const book: KnownClient[] = [...known];
  const arriving: ImportClient[] = [];
  const clientFiles = of("clients").map((file) => {
    const read = clientsOfFile(file);
    const plan = planClients(read.ready, book);
    for (const c of plan.fresh) book.push({ ...c, id: `${file.id}:${c.line}` });
    arriving.push(...plan.fresh);
    return { ...read, plan, columns: columnsOf(file.reading ?? {}, read.roles, untitled) };
  });
  const knownLines: KnownLine[] = clientFiles.flatMap(({ plan, file }) =>
    plan.known
      .filter((k) => cards.has(k.id))
      .map(({ client, id, by }) => ({
        label: importClientName(client),
        by,
        completed: completes(client, cards.get(id)),
      }))
      // Fichier repris en partie : son doublon a déjà servi, il ne revient pas comme un client de plus.
      .filter((line) => line.completed || file.doneLines.length === 0),
  );
  const toFix = clientFiles.flatMap((f) => f.toFix.map((gap) => ({ ...gap, file: f.file })));
  const unnamed = clientFiles.some((f) => !f.named);
  const clients = {
    files: clientFiles,
    known: knownLines,
    repeated: clientFiles.reduce((sum, f) => sum + f.plan.repeated, 0),
    toFix,
    unnamed,
    ready: arriving.length + knownLines.length,
    count: arriving.length + knownLines.length + toFix.length,
    ok: toFix.length === 0 && !unnamed,
  };

  // Prix
  const here = {
    ouvrages: library.works.map((w) => ({
      ...w,
      cents: w.manual_price_cents ?? w.pricing.priceCents,
    })),
    fournitures: library.supplies.map((x) => ({ ...x, cents: x.purchase_price_cents })),
  };
  const priceFiles = of("prix").map((file) => {
    const read = pricesOfFile(file);
    const cents = new Map(
      here[read.kind].map((w) => [importKey(w.designation, w.unit), w.cents] as const),
    );
    const sorted = classifyImport(read.rows, here[read.kind]);
    const lines: PriceLine[] = [...sorted.existing, ...sorted.fresh].map((r) => {
      const mine = cents.get(importKey(r.designation, r.unit)) ?? null;
      return {
        designation: r.designation,
        unit: r.unit,
        cents: r.priceCents,
        here: mine !== null && mine !== r.priceCents ? mine : null,
      };
    });
    return { ...read, lines, columns: columnsOf(file.reading ?? {}, read.roles, untitled) };
  });
  const priceLines = priceFiles
    .flatMap((f) => f.lines)
    .sort((a, b) => Number(b.here !== null) - Number(a.here !== null));
  const conflicts = priceLines.filter((l) => l.here !== null).length;
  const update = state.current?.answers.update;
  const incomplete = priceFiles.some((f) => !f.complete);
  const prix = {
    files: priceFiles,
    lines: priceLines,
    conflicts,
    update,
    skipped: priceFiles.reduce((sum, f) => sum + f.skipped, 0),
    incomplete,
    count: priceLines.length,
    ok: !incomplete && (conflicts === 0 || update !== undefined),
  };

  // Devis : un client pro déjà connu, ou repris du fichier, a peut-être son SIREN.
  const sirens = new Map<string, boolean>([
    ...known.map((c) => [c.id, Boolean(c.siren)] as const),
    ...clientFiles.flatMap((f) =>
      f.plan.fresh.map((c) => [`${f.file.id}:${c.line}`, Boolean(c.siren)] as const),
    ),
  ]);
  const quotes: QuoteItem[] = of("devis").map((file) => {
    const doc = file.reading?.doc ?? null;
    const quote = file.reading?.quote ?? null;
    const read = quote && quote !== "illisible" ? quote : null;
    const review =
      read &&
      reviewQuote(read, file.answers, {
        fallbackName: doc?.clientName ?? null,
        knownSiren: (client) => sirens.get(knownQuoteClient(client, book) ?? "") ?? false,
        hasOriginal: !file.reading?.sheet,
      });
    return {
      file,
      doc,
      quote,
      review,
      title: read?.title ?? doc?.title ?? null,
      numero: read?.numero ?? doc?.numero ?? null,
      clientName: (review?.client && importClientName(review.client)) || doc?.clientName || null,
      issuedOn: read?.issuedOn ?? doc?.issuedOn ?? null,
      totalTtcCents: review?.totalTtcCents ?? doc?.totalTtcCents ?? null,
      checked: file.answers.checked === true && review !== null && review.blocker === null,
    };
  });
  const isOld = (q: QuoteItem) => !q.file.answers.include && isOldQuote(q.issuedOn, today);
  const active = quotes.filter((q) => !isOld(q));
  const toRead = active.filter((q) => !q.checked);
  const devis = {
    items: active,
    old: quotes.filter(isOld),
    toRead,
    count: active.length,
    ok: toRead.length === 0,
  };

  // Anciennes factures : la plus récente d'abord.
  const invoices: InvoiceItem[] = of("factures")
    .flatMap(({ id, reading }) => {
      const doc = reading?.doc;
      if (!doc) return [];
      return [
        {
          fileId: id,
          kind: doc.type === "avoir" ? ("avoir" as const) : ("facture" as const),
          numero: doc.numero,
          clientName: doc.clientName,
          title: doc.title,
          issuedOn: doc.issuedOn,
          totalCents: doc.totalTtcCents,
        },
      ];
    })
    .sort(
      (a, b) =>
        (b.issuedOn ?? "").localeCompare(a.issuedOn ?? "") ||
        (b.numero ?? "").localeCompare(a.numero ?? ""),
    );
  const factures = {
    items: invoices,
    years: invoiceYears(invoices),
    count: invoices.length,
    ok: true,
  };

  const piles = { clients, prix, devis, factures };
  const todo = (["clients", "prix", "devis", "factures"] as const).filter((k) => !piles[k].ok);
  return {
    ...piles,
    piles,
    todo,
    /** Encore à lire. */
    waiting: state.files.filter((f) => f.status === "depose"),
    aside: open.filter((f) => f.kind === "autre"),
    /** Ce qui peut déjà être repris. */
    ready:
      clients.ready + (prix.ok ? prix.count : 0) + (devis.count - toRead.length) + factures.count,
  };
}

/** Une colonne a-t-elle été reconnue à son titre ? */
export const isRecognized = (column: SheetColumn) => clientRoleOfHeader(column.title) !== null;
export { importRolesFor };
