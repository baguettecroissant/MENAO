// Edge Function subscription-contract (F-337, ADR 0520) : contrat d'abonnement de l'artisan connecté,
// entre le choix de la formule et l'IBAN. Web uniquement (CLAUDE.md règle 10).
// - « prepare » : fige la formule, les prix des deux premières années et l'entreprise signataire ;
// - « sign »    : garde la preuve de la case d'engagement, puis ouvre la signature chez DocuSeal, avec
//                 un code reçu par e-mail ;
// - « check »   : au retour de la signature, si l'événement du prestataire tarde ;
// - « pdf »     : contrat signé, ou aperçu avant signature.
// Aucune donnée personnelle dans les journaux.
import {
  subscriptionGrantsAccess,
  type SubscriptionStatus,
} from "../../../packages/core/src/billing.ts";
import { subscriptionCheckoutOpen } from "../../../packages/core/src/connect.ts";
import { openingDay, parseRequestsOpening } from "../../../packages/core/src/launch.ts";
import { sepaDebitAllowed } from "../../../packages/core/src/plans.ts";
import {
  contractEngagementText,
  contractStillValid,
  contractVariables,
  fillContract,
  parseContractBody,
  parseContractCompany,
  parseContractTerms,
  secondYearPriceCents,
  type ContractCompany,
  type ContractTerms,
} from "../../../packages/documents/src/subscription-contract.ts";
import { renderContractPdf } from "../../../packages/documents/src/subscription-contract-pdf.ts";
import { adminClient, currentArtisan, json } from "../_shared/artisan.ts";
import { docuseal } from "../_shared/docuseal.ts";
import { paymentsClosed, paymentsOpenFor } from "../_shared/launch.ts";
import { promotionCodeId } from "../_shared/promotion-code.ts";
import { returnOrigin, stripeClient } from "../_shared/stripe.ts";
import { CONTRACT_BUCKET, completeContractSignature } from "../_shared/subscription-contract.ts";

/** Signature ouverte chez le prestataire pendant 30 jours. */
const SIGNING_DAYS = 30;

type Admin = ReturnType<typeof adminClient>;
type Contract = {
  id: string;
  artisan_id: string;
  template_version: string;
  conditions: unknown;
  entreprise: unknown;
  code_promo: string | null;
  status: "brouillon" | "en_attente" | "signe" | "remplace";
  external_submission_id: string | null;
  signing_url: string | null;
  signed_pdf_path: string | null;
  updated_at: string;
};

const COLUMNS =
  "id, artisan_id, template_version, conditions, entreprise, code_promo, status, external_submission_id, signing_url, signed_pdf_path, updated_at";

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

const sameTerms = (a: ContractTerms | null, b: ContractTerms) =>
  a !== null &&
  a.planCode === b.planCode &&
  a.period === b.period &&
  a.method === b.method &&
  a.monthlyCents === b.monthlyCents &&
  a.secondYearCents === b.secondYearCents;

/** Contrats en cours de l'artisan : celui qui reste à signer, et le dernier signé. */
async function currentContracts(admin: Admin, artisanId: string) {
  const { data, error } = await admin
    .from("subscription_contracts")
    .select(COLUMNS)
    .eq("artisan_id", artisanId)
    .in("status", ["brouillon", "en_attente", "signe"])
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Contract[];
  return {
    open: rows.find((c) => c.status !== "signe") ?? null,
    signed: rows.find((c) => c.status === "signe") ?? null,
  };
}

/** PDF du contrat rempli ; avec le cadre de signature, ou en aperçu. */
async function contractPdf(admin: Admin, contract: Contract, preview: boolean) {
  const { data: template } = await admin
    .from("subscription_contract_templates")
    .select("version, titre, corps, provisoire")
    .eq("version", contract.template_version)
    .single();
  const body = parseContractBody(template?.corps);
  const terms = parseContractTerms(contract.conditions);
  const company = parseContractCompany(contract.entreprise);
  if (!template || !body || !terms) throw new Error("contrat illisible");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
  return await renderContractPdf({
    title: template.titre as string,
    version: template.version as string,
    provisional: template.provisoire === true,
    body: fillContract(body, contractVariables(terms, company, today)),
    company: company.name ?? "",
    signer: company.signer ?? "",
    preview,
  });
}

const pdfResponse = (bytes: Uint8Array) =>
  new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/pdf" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const admin = adminClient();
  const ctx = await currentArtisan(req, admin);
  if (!ctx) return json({ status: "forbidden" }, 403);
  const { user, artisan } = ctx;
  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    plan?: string;
    periodicite?: string;
    moyen?: string;
    code?: string;
    engagement?: boolean;
    contrat?: boolean;
    signe?: boolean;
    origin?: string;
  };
  const { data: allowed } = await admin.rpc("consume_rate_limit", {
    p_key: `subscription-contract:${user.id}`,
    p_max: 80,
    p_window_seconds: 3600,
  });
  if (allowed !== true) return json({ status: "rate_limited" }, 429);

  try {
    // Le contrat signé reste lisible même si les paiements referment.
    if (body.action === "pdf") {
      const { open, signed } = await currentContracts(admin, artisan.id);
      const contract = body.signe === true ? signed : (open ?? signed);
      if (!contract) return json({ status: "contract_missing" }, 404);
      if (contract.status === "signe" && contract.signed_pdf_path) {
        const { data } = await admin.storage
          .from(CONTRACT_BUCKET)
          .download(contract.signed_pdf_path);
        if (!data) throw new Error("contrat signé introuvable");
        return pdfResponse(new Uint8Array(await data.arrayBuffer()));
      }
      return pdfResponse(await contractPdf(admin, contract, true));
    }

    // Paiements fermés jusqu'au lancement (ADR 0387), sauf comptes de démonstration (ADR 0456).
    if (!paymentsOpenFor(user)) return paymentsClosed();
    if (!subscriptionCheckoutOpen(artisan.status)) return json({ status: "not_validated" }, 403);
    const { data: subscription } = await admin
      .from("subscriptions")
      .select("status")
      .eq("artisan_id", artisan.id)
      .maybeSingle();
    if (subscription && subscriptionGrantsAccess(subscription.status as SubscriptionStatus)) {
      return json({ status: "already_subscribed" }, 409);
    }

    if (body.action === "prepare") {
      const { data: plan } = await admin
        .from("plans")
        .select("code, nom, prix_mensuel_ht_centimes, prix_reference_ht_centimes, ouverte")
        .eq("code", body.plan ?? "")
        .maybeSingle();
      if (!plan?.ouverte) return json({ status: "plan_unavailable" }, 400);
      const { data: opening } = await admin.rpc("requests_opening");
      const { opensAt } = parseRequestsOpening(opening ?? null);
      const terms: ContractTerms = {
        planCode: plan.code,
        planName: plan.nom,
        monthlyCents: plan.prix_mensuel_ht_centimes,
        secondYearCents: secondYearPriceCents(
          plan.prix_mensuel_ht_centimes,
          plan.prix_reference_ht_centimes,
        ),
        period: body.periodicite === "annuel" ? "annuel" : "mensuel",
        // Prélèvement par défaut : moins de frais, et rien à mettre à jour quand une carte expire.
        method: body.moyen === "carte" ? "carte" : "prelevement",
        openingDay: Date.parse(opensAt) > Date.now() ? openingDay(opensAt) : null,
      };
      if (terms.method === "prelevement" && !sepaDebitAllowed(terms.monthlyCents, terms.period)) {
        return json({ status: "sepa_limit" }, 400);
      }
      const code = (body.code ?? "").trim().slice(0, 60) || null;
      if (code && !(await promotionCodeId(stripeClient(), code, artisan.stripe_customer_id))) {
        return json({ status: "code_invalid" }, 400);
      }

      const { open, signed } = await currentContracts(admin, artisan.id);
      const reusable = (c: Contract | null) =>
        c !== null && c.code_promo === code && sameTerms(parseContractTerms(c.conditions), terms);
      // Déjà signé aux mêmes conditions : rien à signer de nouveau.
      if (reusable(signed)) {
        if (open) await replace(admin, open);
        return json({ status: "ok" });
      }
      // Signature déjà ouverte aux mêmes conditions : gardée. Un brouillon est toujours refait,
      // l'entreprise ou le texte ayant pu changer.
      if (open?.status === "en_attente" && reusable(open) && !expired(open)) {
        return json({ status: "ok" });
      }
      const { data: template } = await admin
        .from("subscription_contract_templates")
        .select("version")
        .eq("active", true)
        .maybeSingle();
      if (!template) {
        console.error("subscription-contract : aucun modèle de contrat en vigueur");
        return json({ status: "contract_missing" }, 503);
      }
      // Un contrat ne se signe pas sans le nom de l'entreprise.
      const company = await signingCompany(admin, artisan.id, user.id);
      if (!company.name) return json({ status: "company_missing" }, 409);
      if (open) await replace(admin, open);
      const { error } = await admin.from("subscription_contracts").insert({
        artisan_id: artisan.id,
        user_id: user.id,
        template_version: template.version,
        plan_code: terms.planCode,
        conditions: terms,
        entreprise: company,
        code_promo: code,
      });
      if (error) throw new Error(error.message);
      return json({ status: "ok" });
    }

    if (body.action === "check") {
      const { open } = await currentContracts(admin, artisan.id);
      if (open?.status === "en_attente") await completeContractSignature(admin, open);
      return json({ status: "ok" });
    }

    if (body.action !== "sign") return json({ status: "unavailable" }, 400);

    const { open: contract } = await currentContracts(admin, artisan.id);
    const terms = parseContractTerms(contract?.conditions);
    if (!contract || !terms) return json({ status: "contract_missing" }, 404);
    if (contract.status === "en_attente" && contract.signing_url && !expired(contract)) {
      return json({ status: "ok", url: contract.signing_url });
    }
    // Les deux cases sont exigées : engagement (article 3.4), contrat et annexes.
    if (body.engagement !== true) return json({ status: "engagement_required" }, 400);
    if (body.contrat !== true) return json({ status: "contract_required" }, 400);
    // Prix changé depuis la préparation : l'artisan repart de sa formule.
    const { data: plan } = await admin
      .from("plans")
      .select("prix_mensuel_ht_centimes, prix_reference_ht_centimes, ouverte")
      .eq("code", terms.planCode)
      .maybeSingle();
    if (
      !plan?.ouverte ||
      !contractStillValid(terms, {
        monthlyCents: plan.prix_mensuel_ht_centimes,
        referenceCents: plan.prix_reference_ht_centimes,
      })
    ) {
      return json({ status: "contract_outdated" }, 409);
    }
    if (!user.email) return json({ status: "unavailable" }, 503);

    const company = parseContractCompany(contract.entreprise);
    const agreedAt = new Date().toISOString();
    const pdf = await contractPdf(admin, contract, false);
    const page =
      artisan.status === "valide" ? "/pro/entreprise/formule" : "/pro/onboarding/formule";
    const request = await docuseal.createSigningRequest({
      pdfBase64: base64(pdf),
      filename: "contrat-menao.pdf",
      signer: {
        name: company.signer ?? company.name ?? user.email,
        email: user.email,
        phone: null,
      },
      externalId: contract.id,
      completedRedirectUrl: `${returnOrigin(body.origin)}${page}/contrat?signature=terminee`,
      expireAt: new Date(Date.now() + SIGNING_DAYS * 86_400_000).toISOString(),
      verification: "email",
    });
    const { data: updated, error } = await admin
      .from("subscription_contracts")
      .update({
        status: "en_attente",
        engagement_texte: contractEngagementText(terms),
        engagement_le: agreedAt,
        external_submission_id: request.submissionId,
        external_submitter_id: request.submitterId,
        signing_url: request.signingUrl,
      })
      .eq("id", contract.id)
      .in("status", ["brouillon", "en_attente"])
      .select("id");
    if (error) throw new Error(error.message);
    if (!updated?.length) return json({ status: "contract_outdated" }, 409);
    return json({ status: "ok", url: request.signingUrl });
  } catch (e) {
    console.error("subscription-contract : échec", e instanceof Error ? e.message : "inconnu");
    return json({ status: "unavailable" }, 503);
  }
});

/** Lien de signature expiré chez le prestataire. */
const expired = (c: Contract) =>
  Date.now() - Date.parse(c.updated_at) > (SIGNING_DAYS - 1) * 86_400_000;

async function replace(admin: Admin, contract: Contract) {
  const { error } = await admin
    .from("subscription_contracts")
    .update({ status: "remplace" })
    .eq("id", contract.id);
  if (error) throw new Error(error.message);
}

/** Entreprise et signataire, tels que déclarés à l'inscription. */
async function signingCompany(
  admin: Admin,
  artisanId: string,
  userId: string,
): Promise<ContractCompany> {
  const [{ data: a, error }, { data: p }] = await Promise.all([
    admin
      .from("artisans")
      .select(
        "raison_sociale, forme_juridique_code, capital_social_cents, siren, siret, adresse_ligne, adresse_code_postal, adresse_commune",
      )
      .eq("id", artisanId)
      .single(),
    admin.from("profiles").select("first_name, last_name").eq("user_id", userId).maybeSingle(),
  ]);
  if (error || !a) throw new Error(error?.message ?? "entreprise introuvable");
  const town = [a.adresse_code_postal, a.adresse_commune].filter(Boolean).join(" ");
  return {
    name: a.raison_sociale ?? null,
    legalFormCode: a.forme_juridique_code ?? null,
    capitalCents: a.capital_social_cents ?? null,
    siren: a.siren ?? null,
    siret: a.siret ?? null,
    address: [a.adresse_ligne, town].filter(Boolean).join(", ") || null,
    signer: [p?.first_name, p?.last_name].filter(Boolean).join(" ") || null,
  };
}
