import { FunctionsHttpError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { readDpgfTable } from "@/lib/upload/dpgf-table";
import { attachTenderDocument } from "@/lib/upload/tender-document";
import { priceImportedTender } from "./tender-actions";

const BASE = "/pro/demandes/appels-offres";

/** Pages lues en détail (notes, symboles, tracés) et celles qui restent (`planCoverage`, F-392). */
export type PlanPages = { read: number; total: number; left: number };
type PlanReading = {
  status?: string;
  rooms?: number;
  works?: number;
  /** Mesures du relevé qu'un plan ajouté contredit. */
  revisions?: number;
  warnings?: string[];
  /** Absent tant que la fonction n'a pas F-392 : elle lit tout en une fois. */
  pages?: PlanPages;
};

export type ReadingOptions = {
  /** Un long dossier se lit en plusieurs passages : pages lues avant chacun. */
  onPages?: (pages: PlanPages) => void;
  /** « Continuer plus tard » : le passage en cours finit sans attendre l'écran. */
  signal?: AbortSignal;
};

/** Passages de suite au plus : cinq suffisent au plus long dossier. */
const MAX_PASSES = 8;

async function readTender(body: Record<string, unknown>) {
  try {
    const { data, error } = await createClient().functions.invoke<PlanReading>("tender-sheet", {
      method: "POST",
      body,
    });
    if (error instanceof FunctionsHttpError) {
      const parsed = (await error.context.json().catch(() => null)) as PlanReading | null;
      return { status: parsed?.status ?? "error", data: null };
    }
    return { status: data?.status ?? "error", data };
  } catch {
    return { status: "error", data: null };
  }
}

/**
 * Pages restantes d'un long dossier, six par passage, tant qu'il en reste et que ça avance. Une
 * lecture arrêtée en route garde ce qui est lu : la page de l'appel d'offres propose la suite.
 */
async function readOtherPages(
  tenderId: string,
  from: PlanPages | undefined,
  first: boolean,
  { onPages, signal }: ReadingOptions,
) {
  const added = { works: 0, revisions: 0, status: "ok" };
  const stopped = new Promise<null>((resolve) => {
    signal?.addEventListener("abort", () => resolve(null), { once: true });
  });
  let pages = from;
  for (let i = 0; i < MAX_PASSES && pages && pages.left > 0; i++) {
    onPages?.(pages);
    const pass = await Promise.race([
      readTender({ action: "plan-suite", tenderId, ...(first ? { first } : {}) }),
      stopped,
    ]);
    if (!pass) break;
    added.status = pass.status;
    added.works += pass.data?.works ?? 0;
    added.revisions += pass.data?.revisions ?? 0;
    const next = pass.data?.pages;
    if (pass.status !== "ok" || !next || next.left >= pages.left) break;
    pages = next;
  }
  return added;
}

/**
 * Lecture des plans d'un appel d'offres (F-140), lancée par le navigateur (F-264) : elle dure
 * souvent plus d'une minute, au-delà de ce que le serveur du site peut attendre (Cloudflare coupe
 * à 100 s, et la page restait sans redirection). La fonction tender-sheet vérifie le jeton de
 * l'utilisateur comme avant. Renvoie l'adresse de l'appel d'offres avec le résultat de la lecture.
 */
export async function readPlansInBrowser(
  tenderId: string,
  /** DPGF à relier à ces plans (F-387) : on y revient quand la lecture a réussi. */
  comparedTo?: string,
  options: ReadingOptions = {},
): Promise<string> {
  // Relié avant la lecture : elle peut être quittée en route. Refusé, les plans restent un dossier
  // à part et la lecture s'ouvre dessus.
  const linked =
    comparedTo !== undefined &&
    !(
      await createClient().rpc("artisan_link_tender_plans", {
        p_tender_id: comparedTo,
        p_plan_id: tenderId,
      })
    ).error;
  const { status, data } = await readTender({ action: "plan", tenderId });
  const added = status === "ok" ? await readOtherPages(tenderId, data?.pages, true, options) : null;
  if (linked && status === "ok") return `${BASE}/${comparedTo}?plans=ok#controle`;
  return planReadingHref(
    tenderId,
    status,
    data && { ...data, works: (data.works ?? 0) + (added?.works ?? 0) },
  );
}

/**
 * Suite de la lecture (F-392) : les plans ajoutés après coup (`added`), puis les pages pas encore
 * lues en détail. Renvoie l'adresse du relevé avec ce qui a été ajouté.
 */
export async function readMorePlansInBrowser(
  tenderId: string,
  /** Pages lues et restantes, quand aucun plan n'est à lire en entier. */
  pages: PlanPages | null,
  options: ReadingOptions = {},
): Promise<string> {
  const total = { rooms: 0, works: 0, revisions: 0 };
  let status = "ok";
  let left = pages ?? undefined;
  if (!pages) {
    const { status: read, data } = await readTender({ action: "plan-suite", tenderId });
    status = read;
    left = data?.pages;
    total.rooms = data?.rooms ?? 0;
    total.works = data?.works ?? 0;
    total.revisions = data?.revisions ?? 0;
  }
  if (status === "ok") {
    const rest = await readOtherPages(tenderId, left, false, options);
    total.works += rest.works;
    total.revisions += rest.revisions;
    // Un plan ajouté est lu : une panne sur ses dernières pages ne fait pas dire le contraire.
    if (pages) status = rest.status;
  }
  const query = new URLSearchParams({ etape: "releve" });
  if (status !== "ok") query.set("lecture", status);
  else {
    query.set("lecture", pages ? "suite" : "ajout");
    if (total.rooms) query.set("pieces", String(total.rooms));
    if (total.works) query.set("ouvrages", String(total.works));
    if (total.revisions) query.set("ecarts", String(total.revisions));
  }
  return `${BASE}/${tenderId}?${query}`;
}

/** Adresse du résultat : « lecture=ok&pieces=… », ou le motif de l'échec. */
export function planReadingHref(
  tenderId: string,
  status: string,
  data: { rooms?: number; works?: number; warnings?: string[] } | null,
): string {
  const query = new URLSearchParams({ lecture: status });
  if (status === "ok") {
    query.set("pieces", String(data?.rooms ?? 0));
    if (data?.works) query.set("ouvrages", String(data.works));
    if (data?.warnings?.length) query.set("alertes", data.warnings.join(","));
  }
  return `${BASE}/${tenderId}?${query}`;
}

type DpgfReading = { status?: string; posts?: number; warnings?: string[] };

/**
 * DPGF en PDF lu comme un tableau, sans IA (F-393, ADR 0562) : quelques secondes, quelle que soit
 * sa longueur. Null si le tableau ne se découpe pas sûrement.
 */
async function importDpgfTable(tenderId: string, file: File): Promise<DpgfReading | null> {
  const table = await readDpgfTable(file);
  if (!table) return null;
  const { error } = await createClient().rpc("artisan_import_tender_lines", {
    p_tender_id: tenderId,
    p_sheet: { reader: "table" },
    p_lines: table.rows,
  });
  if (error) return null;
  const posts = table.rows.filter((r) => r.kind === "poste").length;
  return { status: "ok", posts, warnings: table.warnings };
}

/** DPGF lu par la fonction : l'Excel de l'architecte, ou un PDF confié au modèle. */
export async function askTenderSheet<T extends { status?: string }>(body: {
  action: "import" | "read";
  tenderId: string;
  path?: string;
}): Promise<Partial<T>> {
  try {
    const { data, error } = await createClient().functions.invoke<T>("tender-sheet", {
      method: "POST",
      body,
    });
    if (error instanceof FunctionsHttpError) {
      return ((await error.context.json().catch(() => null)) as T | null) ?? {};
    }
    return data ?? {};
  } catch {
    return {};
  }
}

/**
 * Lecture du DPGF de l'architecte (F-384, ADR 0553), lancée par le navigateur comme celle des
 * plans : un PDF long demande plus de temps que le serveur du site ne peut attendre. `file` : le PDF
 * qui vient d'être déposé, lu comme un tableau d'abord ; `onModel` : il part au modèle, plus lent ;
 * `pieces` : cahiers des charges sortis du même ZIP, joints pendant la lecture (F-412).
 * Les prix sont proposés ensuite par le serveur. Renvoie l'adresse de l'appel d'offres avec le
 * résultat.
 */
export async function readDpgfInBrowser(
  tenderId: string,
  {
    file,
    onModel,
    pieces,
  }: {
    file?: File | null;
    onModel?: () => void;
    pieces?: { artisanId: string; files: readonly File[] };
  } = {},
): Promise<string> {
  const attached = Promise.all(
    (pieces?.files ?? []).map((piece) =>
      attachTenderDocument(tenderId, pieces?.artisanId ?? "", piece).catch(() => "upload"),
    ),
  );
  const pdf = file?.name.toLowerCase().endsWith(".pdf") ? file : null;
  const table = pdf ? await importDpgfTable(tenderId, pdf).catch(() => null) : null;
  if (pdf && !table) onModel?.();
  const data = table ?? (await askTenderSheet<DpgfReading>({ action: "import", tenderId }));
  const query = new URLSearchParams({ lecture: data.status ?? "error" });
  if (data.status === "ok") {
    // Prix momentanément introuvables : le DPGF est lu, l'artisan garde ses postes.
    const priced = await priceImportedTender(tenderId).catch(() => 0);
    query.set("postes", String(data.posts ?? 0));
    query.set("prix", String(priced));
    if (data.warnings?.length) query.set("alertes", data.warnings.join(","));
  }
  const missed = (await attached).filter(Boolean).length;
  if (missed) query.set("cctp", String(missed));
  return `${BASE}/${tenderId}?${query}`;
}
