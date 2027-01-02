// Edge Function expense-inbox (F-302, ADR 0495, lot 115 C « Zéro saisie ») : reçoit une pièce
// (facture ou ticket, photo ou PDF) déjà déposée dans « uploads/<user_id>/<uuid> », la vérifie, la
// range dans l'espace privé de l'entreprise, la fait lire par l'IA et la pose dans la boîte
// « À vérifier » du patron (table expense_pieces). Une pièce en attente n'est pas une dépense : elle
// ne compte nulle part tant que le patron ne l'a pas validée.
//  - « depot_groupe » : le patron seul, depuis Dépenses (jusqu'à 20 fichiers, envoyés un par un) ;
//  - « ticket » : un chef d'équipe ou un ouvrier, pour un chantier qu'il voit. La réponse ne dit
//    que « reçu » : jamais ce qui a été lu, aucun montant (l'argent est au patron, ADR 0466).
//  - « ranger » (F-305) : après la validation de pièces par le patron, leur fichier quitte
//    « <artisan>/a-verifier/… » pour le dossier des dépenses saisies, « <artisan>/<dépense>/… »
//    (comme process-upload). Copie, puis chemin mis à jour, puis ancien fichier retiré : un échec
//    laisse au pire une copie en trop, jamais une dépense sans pièce.
// Lecture : même compteur horaire que read-expense, par entreprise. Limite atteinte, lecture en
// échec ou image trop lourde : la pièce arrive quand même, non lue, le patron la complète.
// Aucune donnée de la pièce n'est journalisée (CLAUDE.md règle 11).
import {
  expensePieceColumns,
  type ExpenseReading,
} from "../../../packages/core/src/expense-reading.ts";
import {
  MAX_UPLOAD_BYTES,
  MIME_TYPES,
  detectFileType,
  stripImageMetadata,
  type DetectedFileType,
} from "../../../packages/core/src/files.ts";
import { llmConfig } from "../_shared/ai.ts";
import { adminClient, json, teamArtisanId } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import {
  EXPENSE_READS_PER_HOUR,
  expenseFileReadable,
  expenseReadLimitKey,
  readExpenseFile,
} from "../_shared/expense-reading.ts";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/** Espace pro ouvert (comme requireProSpace) : validé, ou suspendu et radié. */
const PRO_STATUSES = new Set(["valide", "suspendu", "radie"]);
const EXTENSIONS: Record<DetectedFileType, string> = { pdf: "pdf", jpeg: "jpg", png: "png" };
/** Dépôts par heure : trois dépôts groupés de 20 fichiers pour le patron, 20 tickets par membre. */
const DEPOSITS_PER_HOUR = { depot_groupe: 60, ticket: 20 } as const;
const NOTE_MAX_LENGTH = 300;
/** « Tout valider » : 300 pièces au plus en attente (plafond de la boîte). */
const FILE_MAX_EXPENSES = 300;

type Source = keyof typeof DEPOSITS_PER_HOUR;

Deno.serve(
  withCors(async (req) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });

    const admin = adminClient();
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    const { data: userData } = token ? await admin.auth.getUser(token) : { data: null };
    const user = userData?.user;
    if (!user) return json({ status: "forbidden" }, 401);

    const body = (await req.json().catch(() => null)) as {
      path?: unknown;
      source?: unknown;
      chantierId?: unknown;
      note?: unknown;
      action?: unknown;
      expenseIds?: unknown;
    } | null;
    if (body?.action === "ranger")
      return await fileValidatedPieces(admin, user.id, body.expenseIds);
    const path = typeof body?.path === "string" ? body.path : "";
    const source: Source | null =
      body?.source === "depot_groupe" || body?.source === "ticket" ? body.source : null;
    if (!source || !new RegExp(`^${user.id}/${UUID}$`).test(path)) {
      return json({ status: "invalid" }, 400);
    }

    try {
      // Qui dépose, pour quelle entreprise ?
      let artisanId: string | null = null;
      let chantierId: string | null = null;
      if (source === "depot_groupe") {
        // Le patron seul (ADR 0466) : les dépenses sont de l'argent.
        artisanId = await teamArtisanId(admin, user.id, { owner: true });
      } else {
        chantierId = typeof body?.chantierId === "string" ? body.chantierId : "";
        if (!new RegExp(`^${UUID}$`).test(chantierId)) return json({ status: "invalid" }, 400);
        // Chef d'équipe, ou ouvrier attribué à ce chantier (règle en base).
        const { data } = await admin.rpc("expense_ticket_artisan", {
          p_user_id: user.id,
          p_chantier_id: chantierId,
        });
        artisanId = typeof data === "string" ? data : null;
      }
      const { data: artisan } = artisanId
        ? await admin
            .from("artisans")
            .select("status, logiciel, user_id")
            .eq("id", artisanId)
            .maybeSingle()
        : { data: null };
      if (
        !artisanId ||
        !artisan ||
        !(artisan.logiciel || PRO_STATUSES.has(artisan.status as string))
      ) {
        return json({ status: "forbidden" }, 403);
      }

      const { data: allowed } = await admin.rpc("consume_rate_limit", {
        p_key: `expense-inbox:user:${user.id}`,
        p_max: DEPOSITS_PER_HOUR[source],
        p_window_seconds: 3600,
      });
      if (allowed !== true) return json({ status: "rate_limited" }, 429);

      const { data: blob } = await admin.storage.from("uploads").download(path);
      if (!blob) return json({ status: "not_found" }, 404);
      if (blob.size > MAX_UPLOAD_BYTES) return json({ status: "too_large" }, 413);
      let bytes: Uint8Array = new Uint8Array(await blob.arrayBuffer());
      const fileType = detectFileType(bytes);
      // Ticket : une photo ; dépôt groupé : PDF ou photo.
      if (!fileType || (source === "ticket" && fileType === "pdf")) {
        return json({ status: "invalid_type" }, 415);
      }
      if (fileType !== "pdf") {
        try {
          bytes = stripImageMetadata(bytes, fileType);
        } catch {
          return json({ status: "invalid_type" }, 415);
        }
      }

      const documentPath = `${artisanId}/a-verifier/${crypto.randomUUID()}/${crypto.randomUUID()}.${EXTENSIONS[fileType]}`;
      const { error: storeError } = await admin.storage
        .from("expense-documents")
        .upload(documentPath, bytes, { contentType: MIME_TYPES[fileType], upsert: false });
      if (storeError) throw storeError;

      // Lecture : compteur horaire de l'entreprise, partagé avec read-expense (clé du patron).
      // Une pièce non lue arrive quand même dans la boîte : le dépôt n'est jamais bloqué.
      let reading: ExpenseReading | null = null;
      const llm = llmConfig();
      if (llm && expenseFileReadable(bytes, fileType)) {
        const { data: readable } = await admin.rpc("consume_rate_limit", {
          p_key: expenseReadLimitKey(artisan.user_id as string),
          p_max: EXPENSE_READS_PER_HOUR,
          p_window_seconds: 3600,
        });
        if (readable === true) {
          const result = await readExpenseFile(admin, llm, bytes, fileType, "expense-inbox");
          if (result.status === "ok") reading = result.reading;
        }
      }

      const note =
        source === "ticket" && typeof body?.note === "string"
          ? body.note.trim().slice(0, NOTE_MAX_LENGTH)
          : "";
      const { error } = await admin.rpc("add_expense_piece", {
        p_artisan_id: artisanId,
        p_source: source,
        p_user_id: user.id,
        p_chantier_id: chantierId,
        p_note: note || null,
        p_document_path: documentPath,
        p_document_mime: MIME_TYPES[fileType],
        p_reading: expensePieceColumns(reading),
      });
      if (error) {
        await admin.storage.from("expense-documents").remove([documentPath]);
        if (error.code === "42501") return json({ status: "forbidden" }, 403);
        if (error.code === "54000") return json({ status: "full" }, 409);
        throw error;
      }
      // Rien de ce qui a été lu ne repart vers l'appelant (ouvrier comme patron).
      return json({ status: "ok" });
    } catch (error) {
      console.error("expense-inbox : dépôt en échec", error instanceof Error ? error.name : "");
      return json({ status: "unavailable" }, 503);
    } finally {
      // Le fichier brut est toujours supprimé.
      await admin.storage.from("uploads").remove([path]);
    }
  }),
);

/**
 * Pièces validées (F-305) : chaque dépense du patron dont le fichier est encore sous
 * « <artisan>/a-verifier/ » le voit rangé sous « <artisan>/<dépense>/<nom> », comme une dépense
 * saisie normalement. Ignore toute autre dépense ; répond le nombre de fichiers rangés.
 */
async function fileValidatedPieces(
  admin: ReturnType<typeof adminClient>,
  userId: string,
  expenseIds: unknown,
): Promise<Response> {
  const ids = Array.isArray(expenseIds)
    ? expenseIds.filter((id): id is string => typeof id === "string")
    : [];
  if (
    ids.length === 0 ||
    ids.length > FILE_MAX_EXPENSES ||
    ids.length !== (expenseIds as unknown[]).length ||
    !ids.every((id) => new RegExp(`^${UUID}$`).test(id))
  ) {
    return json({ status: "invalid" }, 400);
  }
  try {
    // Le patron seul (ADR 0466), comme la validation.
    const artisanId = await teamArtisanId(admin, userId, { owner: true });
    if (!artisanId) return json({ status: "forbidden" }, 403);
    const pending = `${artisanId}/a-verifier/`;
    const { data: expenses, error } = await admin
      .from("expenses")
      .select("id, document_path")
      .eq("artisan_id", artisanId)
      .in("id", ids)
      .like("document_path", `${pending}%`);
    if (error) throw error;
    let filed = 0;
    for (const expense of expenses ?? []) {
      const from = expense.document_path as string;
      const name = from.split("/").pop() ?? "";
      if (!name) continue;
      const to = `${artisanId}/${expense.id}/${name}`;
      const { error: copyError } = await admin.storage.from("expense-documents").copy(from, to);
      if (copyError) continue;
      const { data: moved } = await admin
        .from("expenses")
        .update({ document_path: to })
        .eq("id", expense.id)
        .eq("document_path", from)
        .select("id");
      // Chemin inchangé (pièce remplacée entre-temps) : la copie est retirée, l'original reste.
      await admin.storage.from("expense-documents").remove([moved?.length ? from : to]);
      if (moved?.length) filed += 1;
    }
    return json({ status: "ok", filed });
  } catch (error) {
    console.error("expense-inbox : rangement en échec", error instanceof Error ? error.name : "");
    return json({ status: "unavailable" }, 503);
  }
}
