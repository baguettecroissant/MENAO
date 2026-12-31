import { describe, expect, it } from "vitest";
import type { ChantierStatus } from "../src/chantier-state";
import {
  alternateCovers,
  CLIENT_TODO_KINDS,
  clientHomeSummary,
  clientTodos,
} from "../src/client-home";

const chantier = (id: string, status: ChantierStatus, more: Record<string, unknown> = {}) => ({
  id,
  status,
  quoteId: "q-" + id,
  quoteStatus: "signe",
  depositCents: 30000,
  depositStatus: null,
  balanceCents: 70000,
  balanceStatus: null,
  liftSignaled: false,
  reviewed: false,
  ...more,
});

describe("accueil du client connecté : ce qui l'attend (ADR 0082)", () => {
  it("reprend l'action attendue de « Mes chantiers » : l'argent d'abord, puis le devis (lot 107)", () => {
    const todos = clientTodos([
      chantier("a", "devis_envoye", { quoteStatus: "envoye" }),
      chantier("b", "devis_signe"),
      chantier("c", "receptionne"),
    ]);
    expect(todos.map((t) => [t.kind, t.row.id])).toEqual([
      ["payer_acompte", "b"],
      ["payer_solde", "c"],
      ["signer_devis", "a"],
    ]);
    expect(todos[0]).toMatchObject({ quoteId: "q-b", amountCents: 30000 });
    expect(todos[1]).toMatchObject({ quoteId: "q-c", amountCents: 70000 });
  });

  it("ajoute la fin de chantier : réception à valider, levée des réserves signalée, avis", () => {
    const todos = clientTodos([
      chantier("d", "travaux_termines"),
      chantier("e", "reserves_a_lever", { liftSignaled: true }),
      chantier("f", "cloture"),
    ]);
    expect(todos.map((t) => [t.kind, t.row.id])).toEqual([
      ["valider_reception", "d"],
      ["confirmer_levee", "e"],
      ["donner_avis", "f"],
    ]);
  });

  it("n'invente rien : réserves non reprises, avis laissé, paiement en cours, attente de l'artisan", () => {
    expect(
      clientTodos([
        chantier("g", "reserves_a_lever"),
        chantier("h", "cloture", { reviewed: true }),
        chantier("i", "devis_signe", { depositStatus: "en_cours" }),
        chantier("j", "receptionne", { balanceStatus: "paye" }),
        chantier("k", "devis_en_revision", { quoteStatus: "envoye" }),
        chantier("l", "rdv_planifie", { quoteId: null, quoteStatus: null }),
        chantier("m", "en_cours"),
        chantier("n", "en_litige"),
        chantier("o", "annule"),
      ]),
    ).toEqual([]);
  });

  it("un avenant envoyé s'ajoute à ce qui attend déjà sur le chantier, son montant compris", () => {
    const todos = clientTodos([
      chantier("a", "en_cours", { amendmentCents: 26_400 }),
      chantier("b", "travaux_termines", { amendmentCents: -5_000 }),
      chantier("c", "en_cours", { amendmentCents: null }),
    ]);
    expect(todos.map((t) => [t.kind, t.row.id])).toEqual([
      ["signer_avenant", "a"],
      ["signer_avenant", "b"],
      ["valider_reception", "b"],
    ]);
    expect(todos[0]).toMatchObject({ amountCents: 26_400 });
  });

  it("un devis expiré se demande de nouveau au lieu de se signer (F-491)", () => {
    const todos = clientTodos(
      [
        chantier("a", "devis_envoye", { quoteStatus: "envoye", quoteValidUntil: "2026-12-30" }),
        chantier("b", "devis_envoye", { quoteStatus: "envoye", quoteValidUntil: "2026-12-31" }),
      ],
      "2026-12-31",
    );
    expect(todos.map((t) => [t.kind, t.row.id])).toEqual([
      ["signer_devis", "b"],
      ["devis_expire", "a"],
    ]);
  });

  it("les paiements d'abord, l'avis en dernier ; l'ordre des chantiers est gardé pour un même type", () => {
    expect(CLIENT_TODO_KINDS).toEqual([
      "payer_acompte",
      "payer_demarrage",
      "payer_solde",
      "signer_devis",
      "devis_expire",
      "signer_avenant",
      "valider_reception",
      "confirmer_levee",
      "donner_avis",
    ]);
    const todos = clientTodos([
      chantier("p", "cloture"),
      chantier("q", "receptionne"),
      chantier("r", "devis_envoye", { quoteStatus: "envoye" }),
      chantier("s", "cloture"),
      chantier("t", "devis_envoye", { quoteStatus: "envoye" }),
    ]);
    expect(todos.map((t) => t.row.id)).toEqual(["q", "r", "t", "p", "s"]);
  });
});

describe("message d'accueil du client connecté", () => {
  it("actions en attente d'abord, puis chantiers en cours, puis demandes envoyées", () => {
    expect(clientHomeSummary({ todos: 2, activeChantiers: 3, awaitingRequests: 1 })).toEqual({
      kind: "actions",
      count: 2,
    });
    expect(clientHomeSummary({ todos: 0, activeChantiers: 1, awaitingRequests: 2 })).toEqual({
      kind: "a_jour",
    });
    expect(clientHomeSummary({ todos: 0, activeChantiers: 0, awaitingRequests: 2 })).toEqual({
      kind: "demandes",
      count: 2,
    });
    expect(clientHomeSummary({ todos: 0, activeChantiers: 0, awaitingRequests: 0 })).toEqual({
      kind: "accueil",
    });
  });
});

describe("alternateCovers", () => {
  it("change la photo une fois sur deux pour un même métier, sans toucher aux vraies photos", () => {
    const row = (id: string, trade: string | null, hasPhoto = false) => ({ id, trade, hasPhoto });
    expect([
      ...alternateCovers([
        row("a", "plombier"),
        row("b", "carreleur"),
        row("c", "plombier", true),
        row("d", "plombier"),
        row("e", "plombier"),
        row("f", "carreleur"),
        row("g", null),
      ]),
    ]).toEqual(["d", "f"]);
  });
});
