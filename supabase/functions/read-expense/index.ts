// Edge Function read-expense (F-62, ADR 0186) : lit une facture ou un ticket fournisseur (photo ou
// PDF) déjà déposé dans « uploads/<user_id>/<uuid> » et renvoie les champs de la dépense à
// pré-remplir : fournisseur, numéro, dates, montants, catégorie, lignes, et ce que la pièce dit du
// chantier (référence, client, adresse de livraison ; F-301, ADR 0494) : le chantier est proposé par
// @menao/core dans le formulaire, jamais choisi ici. Le fichier reste en place
// pour process-upload, qui le vérifie et le range à l'enregistrement de la dépense. Rien n'est
// conservé à part les métriques de l'appel (ai_runs) ; l'artisan vérifie les champs (CLAUDE.md
// règle 11). La lecture elle-même est partagée avec expense-inbox (_shared/expense-reading.ts).
import { MAX_UPLOAD_BYTES, detectFileType } from "../../../packages/core/src/files.ts";
import { llmConfig, withinHourlyLimits } from "../_shared/ai.ts";
import { adminClient, json, teamArtisanId } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import {
  EXPENSE_READS_PER_HOUR,
  expenseFileReadable,
  readExpenseFile,
} from "../_shared/expense-reading.ts";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/** Espace pro ouvert (comme requireProSpace) : validé, ou suspendu et radié. */
const PRO_STATUSES = new Set(["valide", "suspendu", "radie"]);

Deno.serve(
  withCors(async (req) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });

    const admin = adminClient();
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    const { data: userData } = token ? await admin.auth.getUser(token) : { data: null };
    const user = userData?.user;
    if (!user) return json({ status: "forbidden" }, 401);

    const body = (await req.json().catch(() => null)) as { path?: unknown } | null;
    const path = typeof body?.path === "string" ? body.path : "";
    if (!new RegExp(`^${user.id}/${UUID}$`).test(path)) return json({ status: "invalid" }, 400);

    // Le patron seul (ADR 0466) : les dépenses sont de l'argent.
    const artisanId = await teamArtisanId(admin, user.id, { owner: true });
    const { data: artisan } = artisanId
      ? await admin.from("artisans").select("status, logiciel").eq("id", artisanId).maybeSingle()
      : { data: null };
    // Logiciel seul (F-515) : dossier en brouillon, outils ouverts.
    if (!artisan || !(artisan.logiciel || PRO_STATUSES.has(artisan.status as string))) {
      return json({ status: "forbidden" }, 403);
    }

    if (
      !(await withinHourlyLimits(admin, "read-expense", user.id, req, EXPENSE_READS_PER_HOUR, 120))
    ) {
      return json({ status: "rate_limited" }, 429);
    }

    const llm = llmConfig();
    if (!llm) {
      console.error("read-expense : aucune clé de modèle configurée");
      return json({ status: "unavailable" }, 503);
    }

    const { data: blob } = await admin.storage.from("uploads").download(path);
    if (!blob) return json({ status: "not_found" }, 404);
    if (blob.size > MAX_UPLOAD_BYTES) return json({ status: "too_large" }, 413);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const fileType = detectFileType(bytes);
    if (!fileType) return json({ status: "invalid_type" }, 415);
    // Image trop lourde pour le modèle : l'artisan remplit les champs lui-même.
    if (!expenseFileReadable(bytes, fileType)) return json({ status: "too_large" }, 413);

    const result = await readExpenseFile(admin, llm, bytes, fileType, "read-expense");
    if (result.status !== "ok") return json({ status: "unavailable" }, result.httpStatus);
    const { reading } = result;
    return json({
      status: "ok",
      fields: reading.fields,
      lines: reading.lines,
      warnings: reading.warnings,
      ...(reading.chantierHint && { chantierHint: reading.chantierHint }),
    });
  }),
);
