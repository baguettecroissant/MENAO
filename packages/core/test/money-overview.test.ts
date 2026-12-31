import { describe, expect, it } from "vitest";
import {
  lateOpenCount,
  openDues,
  openItemDueKey,
  transferFor,
  moneyMonthDeltas,
  nextAutoReminder,
  canRemindNow,
  daysSince,
  moneyMonthLabel,
  openItemLevel,
  openTotalCents,
  parseMoneyOverview,
} from "../src/money-overview";

describe("suivi de l'argent (ADR 0237)", () => {
  it("lecture défensive de my_money_overview", () => {
    const overview = parseMoneyOverview({
      inclus: true,
      mois: {
        mois: "2026-11",
        devis_signes: 2,
        devis_signes_cents: 450000,
        encaisse_cents: 30000,
        depenses_cents: 1200,
        factures: 1,
      },
      mois_precedent: { mois: "2026-10" },
      a_encaisser: [
        {
          chantier_id: "c1",
          chantier: "Salle de bains",
          tranche: "acompte",
          montant_cents: 30000,
          depuis: "2026-10-27T10:00:00Z",
          echec: true,
          derniere_relance: "2026-11-04T09:00:00Z",
          relances: 2,
        },
        {
          chantier_id: "c2",
          chantier: "Cuisine",
          tranche: "solde",
          montant_cents: 70000,
          depuis: null,
        },
        { tranche: "solde" },
      ],
      sans_facture: [
        {
          chantier_id: "c3",
          chantier: "Toiture",
          tranche: "acompte",
          montant_cents: 5000,
          le: "2026-11-05T08:00:00Z",
        },
      ],
    });
    expect(overview?.included).toBe(true);
    expect(overview?.autoReminders).toBe(false);
    expect(overview?.open[0]).toMatchObject({ lastReminder: "2026-11-04T09:00:00Z", reminders: 2 });
    expect(overview?.open[1]).toMatchObject({ lastReminder: null, reminders: 0 });
    expect(overview?.current.collectedCents).toBe(30000);
    expect(overview?.previous).toEqual({
      month: "2026-10",
      signedQuotes: 0,
      signedCents: 0,
      collectedCents: 0,
      expensesCents: 0,
      invoices: 0,
    });
    expect(overview?.open).toHaveLength(2);
    expect(overview?.open[0]).toMatchObject({ kind: "acompte", failed: true });
    expect(overview?.open[1]?.since).toBeNull();
    expect(openTotalCents(overview?.open ?? [])).toBe(100000);
    expect(overview?.withoutInvoice[0]?.paidAt).toBe("2026-11-05T08:00:00Z");
    expect(parseMoneyOverview(null)).toBeNull();
  });

  it("ancienneté et paliers J+7, J+30", () => {
    const now = new Date("2026-11-06T12:00:00Z");
    expect(daysSince("2026-11-06T08:00:00Z", now)).toBe(0);
    expect(daysSince("2026-10-27T12:00:00Z", now)).toBe(10);
    expect(daysSince(null, now)).toBeNull();
    expect(openItemLevel(3)).toBe("recent");
    expect(openItemLevel(7)).toBe("a_relancer");
    expect(openItemLevel(29)).toBe("a_relancer");
    expect(openItemLevel(30)).toBe("en_retard");
    expect(openItemLevel(null)).toBe("recent");
  });

  it("nom du mois", () => {
    expect(moneyMonthLabel("2026-11")).toBe("novembre");
    expect(moneyMonthLabel("2026-01", true)).toBe("janvier 2026");
    expect(moneyMonthLabel("x")).toBe("");
  });

  it("relance possible tous les 3 jours", () => {
    const now = new Date("2026-11-06T12:00:00Z");
    expect(canRemindNow(null, now)).toBe(true);
    expect(canRemindNow("2026-11-04T12:00:00Z", now)).toBe(false);
    expect(canRemindNow("2026-11-03T12:00:00Z", now)).toBe(true);
  });
});

describe("lot 37 : écarts, retards et prochain rappel", () => {
  const month = (m: string, collected: number, signed: number, expenses: number) => ({
    month: m,
    signedQuotes: 1,
    signedCents: signed,
    collectedCents: collected,
    expensesCents: expenses,
    invoices: 0,
  });
  it("calcule les écarts sur le mois précédent, signés", () => {
    expect(
      moneyMonthDeltas({
        current: month("2026-11", 482_000, 635_000, 128_800),
        previous: month("2026-10", 358_000, 733_000, 107_800),
      }),
    ).toEqual({ collectedCents: 124_000, signedCents: -98_000, expensesCents: 21_000 });
  });

  const item = (since: string | null) => ({
    chantierId: "c",
    chantier: "Salle de bains",
    kind: "solde" as const,
    amountCents: 1000,
    since,
    failed: false,
    lastReminder: null,
    reminders: 0,
  });
  const now = new Date("2026-11-20T10:00:00Z");

  it("compte les paiements en retard à partir de J+30", () => {
    expect(
      lateOpenCount([item("2026-10-19T10:00:00Z"), item("2026-11-06T10:00:00Z"), item(null)], now),
    ).toBe(1);
  });

  it("donne la date du prochain rappel automatique", () => {
    expect(nextAutoReminder("2026-11-17T09:00:00Z", now)).toBe("2026-11-24");
    expect(nextAutoReminder("2026-11-06T09:00:00Z", now)).toBe("2026-11-21");
    expect(nextAutoReminder("2026-10-30T09:00:00Z", now)).toBe("2026-11-29");
    expect(nextAutoReminder("2026-10-01T09:00:00Z", now)).toBeNull();
    expect(nextAutoReminder(null, now)).toBeNull();
  });

  it("facture libre à régler : liste à part, hors des tranches de chantier (lot 111 C2a)", () => {
    const overview = parseMoneyOverview({
      mois: {},
      a_encaisser: [
        {
          invoice_id: "i1",
          numero: "FAC-2026-0007",
          chantier: "Dépannage plafond",
          client: "SCI LES OLIVIERS",
          tranche: "libre",
          montant_cents: 12900,
          depuis: "2026-12-10T10:00:00Z",
          echeance: "2027-01-09",
          echec: false,
        },
        { chantier_id: "c1", chantier: "Salle de bains", tranche: "solde", montant_cents: 50000 },
      ],
    });
    expect(overview?.open.map((o) => o.chantierId)).toEqual(["c1"]);
    expect(overview?.openInvoices).toEqual([
      {
        kind: "libre",
        invoiceId: "i1",
        chantierId: null,
        situation: null,
        numero: "FAC-2026-0007",
        title: "Dépannage plafond",
        client: "SCI LES OLIVIERS",
        amountCents: 12900,
        since: "2026-12-10T10:00:00Z",
        dueOn: "2027-01-09",
      },
    ]);
    expect(openTotalCents([...(overview?.open ?? []), ...(overview?.openInvoices ?? [])])).toBe(
      62900,
    );
  });

  it("acompte d'avenant à encaisser, trop-perçu à rembourser à part (lot 112 F2)", () => {
    const overview = parseMoneyOverview({
      mois: {},
      a_encaisser: [
        {
          chantier_id: "c1",
          chantier: "Salle de bains",
          tranche: "acompte_avenant",
          amendment_id: "a1",
          avenant: 2,
          montant_cents: 3300,
          depuis: "2026-12-15T10:00:00Z",
        },
      ],
      a_rembourser: [
        {
          invoice_id: "v1",
          numero: "AV-2026-0003",
          chantier_id: "c2",
          chantier: "Cuisine",
          amendment_id: "a2",
          avenant: 1,
          client: "Hélène Exemple",
          montant_cents: 51790,
          depuis: "2026-12-15T11:00:00Z",
          can_refund_by_card: true,
        },
        { invoice_id: "", montant_cents: 10 },
      ],
    });
    expect(overview?.open).toEqual([
      expect.objectContaining({
        chantierId: "c1",
        kind: "acompte_avenant",
        amendmentId: "a1",
        amendmentNumber: 2,
        amountCents: 3300,
      }),
    ]);
    expect(overview?.refunds).toEqual([
      {
        invoiceId: "v1",
        numero: "AV-2026-0003",
        chantierId: "c2",
        chantier: "Cuisine",
        amendmentId: "a2",
        amendmentNumber: 1,
        client: "Hélène Exemple",
        amountCents: 51790,
        since: "2026-12-15T11:00:00Z",
        canRefundByCard: true,
      },
    ]);
    // Les remboursements ne comptent pas dans « à encaisser ».
    expect(openTotalCents([...(overview?.open ?? []), ...(overview?.openInvoices ?? [])])).toBe(
      3300,
    );
    expect(parseMoneyOverview({ mois: {} })?.refunds).toEqual([]);
  });
});

describe("virements annoncés (lot 113, ADR 0491)", () => {
  it("lus avec leur somme due, rattachés à la ligne « à encaisser » par chantier et clé", () => {
    const overview = parseMoneyOverview({
      mois: {},
      a_encaisser: [
        { chantier_id: "c1", chantier: "Séjour", tranche: "acompte", montant_cents: 84000 },
        {
          invoice_id: "i1",
          tranche: "situation",
          situation_chantier_id: "c2",
          numero: "FAC-2026-0052",
          montant_cents: 145200,
        },
      ],
      virements_annonces: [
        {
          id: "n1",
          chantier_id: "c1",
          chantier: "Séjour",
          client: "M. Roux",
          tranche: "acompte",
          due_key: "acompte",
          montant_cents: 84000,
          le: "2026-12-14T18:00:00Z",
        },
        {
          id: "n2",
          chantier_id: "c2",
          chantier: "Cuisine",
          client: "Hélène Garcia",
          tranche: "situation",
          due_key: "situation:i1",
          situation: 1,
          numero: "FAC-2026-0052",
          montant_cents: 145200,
          le: "2026-12-15T08:00:00Z",
        },
        { id: "", chantier_id: "c3", due_key: "solde" },
      ],
    });
    expect(overview?.transfers).toEqual([
      {
        id: "n1",
        chantierId: "c1",
        chantier: "Séjour",
        client: "M. Roux",
        kind: "acompte",
        dueKey: "acompte",
        amendmentNumber: null,
        situationNumber: null,
        invoiceNumero: null,
        amountCents: 84000,
        announcedAt: "2026-12-14T18:00:00Z",
      },
      expect.objectContaining({ id: "n2", kind: "situation", situationNumber: 1 }),
    ]);
    // « N paiements à recevoir » (F-491) : étapes et factures ouvertes ensemble.
    expect(overview && openDues(overview)).toEqual({ count: 2, cents: 229_200 });
    const [acompte] = overview?.open ?? [];
    const [sit] = overview?.openInvoices ?? [];
    expect(acompte && openItemDueKey(acompte)).toBe("acompte");
    expect(sit && openItemDueKey(sit)).toBe("situation:i1");
    expect(transferFor(overview?.transfers ?? [], "c1", "acompte")?.id).toBe("n1");
    expect(transferFor(overview?.transfers ?? [], "c2", "situation:i1")?.id).toBe("n2");
    expect(transferFor(overview?.transfers ?? [], "c1", "solde")).toBeNull();
    expect(openItemDueKey({ kind: "acompte_avenant", amendmentId: "a1" })).toBe("avenant:a1");
    expect(parseMoneyOverview({ mois: {} })?.transfers).toEqual([]);
  });
});
