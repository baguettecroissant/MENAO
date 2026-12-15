// Edge Function quote-from-voice (F-19) : transforme la dictée de l'artisan, déjà transcrite,
// en lignes de devis. Dictée multilingue (F-292, ADR 0485) : la dictée peut être dans une autre
// langue, les lignes sont toujours en français, avec la langue reconnue et la traduction ; une
// ligne du devis peut être retirée ; un prix non dicté est repris des prix de l'entreprise
// (bibliothèque, anciens devis), jamais inventé. Sortie structurée validée par Zod puis normalisée par @menao/core ; les
// lignes restent à vérifier par l'artisan. Ni e-mail, ni téléphone, ni nom envoyé au modèle ;
// le journal ne garde que des métriques (CLAUDE.md règle 11). ADR 0019.
// Avenant (lot 112 F1, ADR 0488) : `context: "avenant"`, chantier entre la signature du devis et
// la réception, dictée du patron ou d'un chef d'équipe ; les lignes du devis signé arrivent dans
// `lines` et l'écran convertit la réponse (amendmentLinesFromVoice).
import { AMENDMENT_OPEN_STATUSES } from "../../../packages/core/src/amendment-status.ts";
import { scrubPersonalData } from "../../../packages/core/src/project.ts";
import { referenceCatalogue } from "../../../packages/core/src/quote-draft.ts";
import {
  VAT_EXEMPT_BP,
  VAT_RATES_BP,
  quoteFromVoiceJsonSchema,
  voiceExistingCatalogue,
  voiceExistingFrom,
} from "../../../packages/core/src/quote.ts";
import {
  llmConfig,
  logAiRuns,
  quoteModel,
  reasoningFor,
  scrubNames,
  withinHourlyLimits,
  type AiRun,
} from "../_shared/ai.ts";
import { adminClient, json, teamArtisanId } from "../_shared/artisan.ts";
import { loadReferences } from "../_shared/references.ts";
import { withCors } from "../_shared/cors.ts";
import { parseVoiceOutput, VOICE_MAX_TOKENS, VOICE_SYSTEM, voiceUserContent } from "./voice.ts";

const MAX_PER_HOUR = 30;
const TRANSCRIPT_MAX_LENGTH = 5000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

Deno.serve(
  withCors(async (req) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });

    const admin = adminClient();
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    const { data: userData } = token ? await admin.auth.getUser(token) : { data: null };
    const user = userData?.user;
    if (!user) return json({ status: "forbidden" }, 401);

    const body = (await req.json().catch(() => null)) as {
      transcript?: unknown;
      chantierId?: unknown;
      defaultVatBp?: unknown;
      lines?: unknown;
      context?: unknown;
    } | null;
    const transcript = typeof body?.transcript === "string" ? body.transcript.trim() : "";
    const amendment = body?.context === "avenant";
    const chantierId = typeof body?.chantierId === "string" ? body.chantierId : "";
    if (!transcript || transcript.length > TRANSCRIPT_MAX_LENGTH || !UUID.test(chantierId)) {
      return json({ status: "invalid" }, 400);
    }

    // Chantier de l'artisan connecté, en attente de devis.
    const { data: chantier } = await admin
      .from("chantiers")
      .select(
        "status, particulier_id, client_id, artisan_id, artisans!inner(user_id, assujetti_tva)",
      )
      .eq("id", chantierId)
      .maybeSingle();
    const artisan = chantier?.artisans as unknown as {
      user_id: string;
      assujetti_tva: boolean | null;
    } | null;
    if (!chantier || !artisan) return json({ status: "forbidden" }, 403);
    if (amendment) {
      // Avenant : chantier de son entreprise (patron ou chef d'équipe), entre la signature et la réception.
      const team = await teamArtisanId(admin, user.id, { managers: true });
      if (team !== chantier.artisan_id) return json({ status: "forbidden" }, 403);
      if (!(AMENDMENT_OPEN_STATUSES as readonly string[]).includes(chantier.status as string)) {
        return json({ status: "invalid" }, 409);
      }
    } else {
      if (artisan.user_id !== user.id) return json({ status: "forbidden" }, 403);
      if (chantier.status !== "rdv_planifie" && chantier.status !== "devis_en_revision") {
        return json({ status: "invalid" }, 409);
      }
    }

    if (
      !(await withinHourlyLimits(
        admin,
        "quote-from-voice",
        user.id,
        req,
        MAX_PER_HOUR,
        MAX_PER_HOUR,
      ))
    ) {
      return json({ status: "rate_limited" }, 429);
    }

    const llm = llmConfig();
    if (!llm) {
      console.error("quote-from-voice : aucune clé de modèle configurée");
      return json({ status: "unavailable" }, 503);
    }

    const [{ data: people }, { data: client }, references] = await Promise.all([
      admin
        .from("profiles")
        .select("first_name, last_name")
        .in("user_id", [user.id, chantier.particulier_id as string | null].filter(Boolean)),
      chantier.client_id
        ? admin
            .from("clients")
            .select("first_name, last_name, company_name")
            .eq("id", chantier.client_id as string)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      // Prix de l'entreprise seulement (bibliothèque, anciens devis), sans la bibliothèque MENAO.
      loadReferences(admin, chantier.artisan_id as string, []).then(
        (r) => r.refs.filter((ref) => ref.source !== "menao"),
        () => [],
      ),
    ]);
    const names = [
      ...(people ?? []).flatMap((p) => [
        p.first_name as string | null,
        p.last_name as string | null,
      ]),
      client?.first_name ?? null,
      client?.last_name ?? null,
      client?.company_name ?? null,
    ];
    const clean = scrubNames(scrubPersonalData(transcript), names);

    // Lignes déjà au devis (F-265) : la dictée peut en modifier une au lieu d'en ajouter une autre.
    const existing = voiceExistingFrom(body?.lines);
    const catalogue = voiceExistingCatalogue(
      existing.map((l) => ({
        ...l,
        designation: scrubNames(scrubPersonalData(l.designation), names),
      })),
    );
    const known = references.length
      ? referenceCatalogue(
          references.map((r) => ({ ...r, designation: scrubNames(r.designation, names) })),
        )
      : "";

    const assujettiTva = artisan.assujetti_tva !== false;
    const allowed: readonly number[] = assujettiTva ? VAT_RATES_BP : [VAT_EXEMPT_BP];
    const requestedVat = Number(body?.defaultVatBp);
    const defaultVatBp = allowed.includes(requestedVat) ? requestedVat : (allowed.at(-1) ?? 0);

    const model = quoteModel();
    const run: AiRun = {
      function_name: "quote-from-voice",
      model,
      outcome: "erreur",
      latency_ms: 0,
    };
    const started = Date.now();
    try {
      const reasoning = reasoningFor(model);
      const response = await llm.client.messages.create({
        model,
        max_tokens: VOICE_MAX_TOKENS,
        thinking: reasoning.thinking,
        system: [{ type: "text", text: VOICE_SYSTEM, cache_control: { type: "ephemeral" } }],
        messages: [
          {
            role: "user",
            content: voiceUserContent(existing.length ? catalogue : "", known, clean, amendment),
          },
        ],
        output_config: {
          ...(reasoning.effort ? { effort: reasoning.effort } : {}),
          format: { type: "json_schema", schema: quoteFromVoiceJsonSchema() },
        },
      });
      run.latency_ms = Date.now() - started;
      run.input_tokens = response.usage?.input_tokens ?? null;
      run.output_tokens = response.usage?.output_tokens ?? null;
      if (response.stop_reason === "refusal") {
        run.outcome = "refus";
        return json({ status: "empty" });
      }
      const text = response.content.find((b) => b.type === "text")?.text ?? "";
      const result = parseVoiceOutput(text, {
        assujettiTva,
        defaultVatBp,
        existingCount: existing.length,
        references,
      });
      if (!result) {
        run.outcome = "invalide";
        return json({ status: "unavailable" }, 502);
      }
      const { lines, removes, language, translation } = result;
      run.outcome = "ok";
      return json(
        lines.length || removes.length
          ? { status: "ok", lines, removes, language, translation }
          : { status: "empty" },
      );
    } catch (error) {
      run.latency_ms = Date.now() - started;
      run.outcome = error instanceof SyntaxError ? "invalide" : "erreur";
      console.error(
        "quote-from-voice : appel du modèle en échec",
        error instanceof Error ? error.name : "",
      );
      return json({ status: "unavailable" }, 503);
    } finally {
      await logAiRuns(admin, [run]);
    }
  }),
);
