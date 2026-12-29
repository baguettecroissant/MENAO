import { describe, expect, it } from "vitest";
import {
  einvoiceAttention,
  einvoiceBlockState,
  einvoiceInviteBanner,
  einvoiceSyncOnOpen,
  ereportingBlockState,
  parseEInvoiceConnection,
} from "../src/einvoice-view";

const base = {
  open: true,
  status: null,
  env: "sandbox",
  company_name: null,
  directory_identifier: null,
  keep_elsewhere: false,
  last_sync_at: null,
  connected_at: null,
  received_this_month: 0,
};

describe("parseEInvoiceConnection", () => {
  it("null pour l'équipe ou une réponse illisible", () => {
    expect(parseEInvoiceConnection(null)).toBeNull();
    expect(parseEInvoiceConnection([])).toBeNull();
    expect(parseEInvoiceConnection("x")).toBeNull();
  });
  it("lit les champs et écarte les valeurs inconnues", () => {
    const view = parseEInvoiceConnection({
      ...base,
      status: "reliee",
      env: "production",
      directory_identifier: "912345678",
      received_this_month: 12,
    });
    expect(view).toMatchObject({
      open: true,
      status: "reliee",
      env: "production",
      directoryIdentifier: "912345678",
      receivedThisMonth: 12,
    });
    expect(parseEInvoiceConnection({ ...base, status: "autre", env: "x" })).toMatchObject({
      status: null,
      env: null,
    });
    expect(parseEInvoiceConnection({ ...base, open: "true" })?.open).toBe(false);
  });
});

describe("einvoiceBlockState", () => {
  const view = (patch: Record<string, unknown>) => {
    const parsed = parseEInvoiceConnection({ ...base, ...patch });
    if (!parsed) throw new Error("réponse illisible");
    return parsed;
  };
  it("« Bientôt » tant que l'interrupteur est fermé", () => {
    expect(einvoiceBlockState(view({ open: false }))).toBe("bientot");
    expect(einvoiceBlockState(view({ open: false, status: "en_cours" }))).toBe("bientot");
    expect(einvoiceBlockState(view({ open: false, status: "reliee" }))).toBe("reliee");
  });
  it("« À relier » sans raccordement ou après « Délier »", () => {
    expect(einvoiceBlockState(view({}))).toBe("a_relier");
    expect(einvoiceBlockState(view({ status: "deliee" }))).toBe("a_relier");
  });
  it("sinon l'état du raccordement", () => {
    for (const status of [
      "en_cours",
      "transfert",
      "reliee",
      "ailleurs",
      "refusee",
      "a_reconnecter",
    ])
      expect(einvoiceBlockState(view({ status }))).toBe(status);
  });
});

describe("einvoiceInviteBanner", () => {
  const view = (patch: Record<string, unknown>) => parseEInvoiceConnection({ ...base, ...patch });
  it("ouvert et pas relié", () => {
    expect(einvoiceInviteBanner(view({}))).toBe(true);
    expect(einvoiceInviteBanner(view({ status: "deliee" }))).toBe(true);
    expect(einvoiceInviteBanner(view({ status: "a_reconnecter" }))).toBe(true);
  });
  it("jamais fermé, relié, en cours, ou si l'artisan garde l'autre plateforme", () => {
    expect(einvoiceInviteBanner(null)).toBe(false);
    expect(einvoiceInviteBanner(view({ open: false }))).toBe(false);
    expect(einvoiceInviteBanner(view({ status: "reliee" }))).toBe(false);
    expect(einvoiceInviteBanner(view({ status: "en_cours" }))).toBe(false);
    expect(einvoiceInviteBanner(view({ status: "deliee", keep_elsewhere: true }))).toBe(false);
  });
});

describe("einvoiceSyncOnOpen", () => {
  it("relève seulement une entreprise reliée, interrupteur ouvert", () => {
    expect(einvoiceSyncOnOpen(parseEInvoiceConnection({ ...base, status: "reliee" }))).toBe(true);
    expect(
      einvoiceSyncOnOpen(parseEInvoiceConnection({ ...base, status: "reliee", open: false })),
    ).toBe(false);
    expect(einvoiceSyncOnOpen(parseEInvoiceConnection({ ...base, status: "ailleurs" }))).toBe(
      false,
    );
    expect(einvoiceSyncOnOpen(null)).toBe(false);
  });
});

describe("ereportingBlockState (lot 121)", () => {
  const view = (patch: Record<string, unknown>) => {
    const parsed = parseEInvoiceConnection({ ...base, status: "reliee", ...patch });
    if (!parsed) throw new Error("réponse illisible");
    return parsed;
  };
  it("rien tant que l'entreprise n'est pas reliée", () => {
    expect(ereportingBlockState(null, "2027-10-01")).toBeNull();
    expect(ereportingBlockState(view({ status: "en_cours" }), "2027-10-01")).toBeNull();
  });
  it("la question, puis le choix", () => {
    expect(ereportingBlockState(view({}), "2026-12-18")).toBe("question");
    expect(ereportingBlockState(view({ ereporting_by: "autre" }), "2026-12-18")).toBe("autre");
    const menao = view({ ereporting_by: "menao", ereporting_since: "2026-12-18" });
    expect(ereportingBlockState(menao, "2026-12-18")).toBe("pret");
    expect(ereportingBlockState(menao, "2027-09-01")).toBe("actif");
  });
  it("lit les compteurs et l'état de la dernière déclaration", () => {
    expect(
      parseEInvoiceConnection({
        ...base,
        ereporting_by: "banque",
        last_declaration_status: "refusee",
        reported_transactions_this_month: 9,
        reports_in_correction: -1,
      }),
    ).toMatchObject({
      ereportingBy: null,
      lastDeclarationStatus: "refusee",
      reportedTransactionsThisMonth: 9,
      reportsInCorrection: 0,
    });
  });
});

describe("einvoiceAttention (F-455)", () => {
  const view = (patch: Record<string, unknown>) => {
    const parsed = parseEInvoiceConnection({ ...base, ...patch });
    if (!parsed) throw new Error("réponse illisible");
    return parsed;
  };
  it("rien à dire tant que l'entreprise n'est pas reliée", () => {
    expect(einvoiceAttention(view({}), "2026-12-29")).toBeNull();
    expect(einvoiceAttention(view({ status: "en_cours" }), "2026-12-29")).toBeNull();
  });
  it("e-mail de transfert à confirmer", () => {
    expect(einvoiceAttention(view({ status: "transfert" }), "2026-12-29")).toBe("transfert");
  });
  it("question sans réponse, puis déclaration en correction", () => {
    expect(einvoiceAttention(view({ status: "reliee" }), "2026-12-29")).toBe("question");
    const menao = { status: "reliee", ereporting_by: "menao", ereporting_since: "2026-12-18" };
    expect(einvoiceAttention(view(menao), "2027-10-01")).toBeNull();
    const correction = view({ ...menao, reports_in_correction: 1 });
    expect(einvoiceAttention(correction, "2027-10-01")).toBe("correction");
    // Avant l'obligation, rien n'est encore déclaré.
    expect(einvoiceAttention(correction, "2026-12-29")).toBeNull();
  });
});
