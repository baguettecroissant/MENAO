import { describe, expect, it } from "vitest";
import {
  type AgentBook,
  type AgentChantier,
  type AgentQuoteDraft,
  type AgentSettings,
  type AgentSigned,
  agentAskedFor,
  agentConfirms,
  agentRefs,
  agentToolsFor,
  agentInvoiceTwin,
  emptyAgentBook,
  emptyAgentHeard,
  hearArtisan,
  emptyAgentQuote,
  parseAgentCall,
  prepareAgentActions,
  AMENDMENT_SEND_STATEMENT,
  QUOTE_SEND_STATEMENT,
  sameAgentTarget,
  writeAgentQuote,
} from "../src";

/** Gestes d'argent, de réglage et de client faits par l'assistante (F-458, ADR 0620). */
const now = new Date("2026-12-29T08:00:00Z");
const nb = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");
const hears = (said: string) => {
  const heard = emptyAgentHeard();
  hearArtisan(heard, said);
  return heard;
};
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const site = (over: Partial<AgentChantier>): AgentChantier => ({
  id: uid(1),
  title: "Mur de clôture",
  client: "Paul Leroy",
  origin: "client",
  status: "rdv_planifie",
  phone: "06 12 34 56 78",
  clientId: uid(90),
  email: "paul@example.test",
  place: "06600 Antibes",
  visit: null,
  ...over,
});
const settings: AgentSettings = {
  vatLiable: true,
  vatBp: 1000,
  depositPercent: 30,
  startPercent: 0,
  validityDays: 30,
  note: null,
  reminderDays: 7,
  reminderBeforeEnd: true,
  reminderMessage: null,
  hourPriceCents: null,
  hourCostCents: null,
  supplyCoefBp: 10_000,
};
const draftOf = (input: Record<string, unknown>, said = ""): AgentQuoteDraft => ({
  ...writeAgentQuote(input, emptyAgentQuote(), {
    works: new Map(),
    vat: { liable: true, proposedBp: 1000 },
    heard: hears(said),
  }).draft,
  id: uid(50),
  updatedAt: "2026-12-29T07:00:00Z",
});

const VIDE = uid(1);
const PRET = uid(2);
const ENVOYE = uid(3);
const EXPIRE = uid(4);
const SIGNE = uid(5);
const MENAO = uid(6);
const REFUSE = uid(7);

function signed(): AgentSigned {
  const line = (n: number, designation: string, section: string, cents: number) => ({
    id: uid(200 + n),
    type: "autre" as const,
    designation,
    description: "",
    quantityMilli: 1000,
    unit: "forfait" as const,
    unitLabel: null,
    unitPriceHtCents: cents,
    vatRateBp: 1000,
    section,
    isOption: false,
    unitCostCents: null,
    workId: null,
    origin: null,
  });
  const lines = [
    line(1, "Dépose de l'ancienne salle de bain", "Démolition", 100_000),
    line(2, "Pose de la douche", "Plomberie", 300_000),
  ];
  return {
    lines,
    situation: {
      number: 1,
      previousProgress: {},
      lines: lines.map((l, i) => ({
        position: i + 1,
        section: l.section,
        totalHtCents: l.unitPriceHtCents,
        vatRateBp: l.vatRateBp,
        isOption: false,
      })),
      quoteVat: [{ rateBp: 1000, baseHtCents: 400_000, tvaCents: 40_000 }],
      quoteTotalTtcCents: 440_000,
      depositsTtcCents: 132_000,
      previous: [],
      amendments: [],
    },
    situations: true,
    draft: null,
  };
}

function book(over: Partial<AgentBook> = {}): AgentBook {
  const b = emptyAgentBook();
  for (const c of [
    site({ id: VIDE }),
    site({ id: PRET, title: "Terrasse" }),
    site({ id: ENVOYE, title: "Chauffe-eau", status: "devis_envoye" }),
    site({ id: EXPIRE, title: "Évier", status: "devis_envoye" }),
    site({ id: SIGNE, title: "Salle de bain", status: "en_cours" }),
    site({
      id: MENAO,
      title: "Toiture",
      client: "Camille",
      origin: "menao",
      clientId: null,
      status: "devis_signe",
    }),
    site({ id: REFUSE, title: "Portail", status: "devis_refuse" }),
  ]) {
    b.chantiers.set(c.id, c);
  }
  b.clients.set(uid(90), { id: uid(90), name: "Paul Leroy" });
  b.fiches.set(uid(90), {
    first_name: "Paul",
    last_name: "Leroy",
    phone: "06 12 34 56 78",
    email: null,
  });
  b.devis.set(uid(61), {
    id: uid(61),
    chantierId: ENVOYE,
    status: "envoye",
    updatedAt: "2026-12-20T09:00:00Z",
    validUntil: "2027-01-20",
  });
  b.devis.set(uid(62), {
    id: uid(62),
    chantierId: EXPIRE,
    status: "envoye",
    updatedAt: "2026-11-20T09:00:00Z",
    validUntil: "2026-12-20",
  });
  b.brouillons.set(VIDE, emptyAgentQuote());
  b.brouillons.set(
    PRET,
    draftOf(
      { ajouter: [{ designation: "Pose des lames", quantite: 20, unite: "m2", prix: 50 }] },
      "20 m² à 50",
    ),
  );
  b.signes.set(SIGNE, signed());
  b.factures.set(uid(70), {
    id: uid(70),
    numero: "F-2026-014",
    kind: "libre",
    client: "Paul Leroy",
    totalTtcCents: 24_000,
    dueCents: 24_000,
    creditedCents: 0,
  });
  b.factures.set(uid(71), {
    id: uid(71),
    numero: "F-2026-012",
    kind: "acompte",
    client: "Paul Leroy",
    totalTtcCents: 132_000,
    dueCents: null,
    creditedCents: 0,
  });
  b.reglages = settings;
  b.horaires = [1, 2, 3, 4, 5].flatMap((weekday) => [
    { weekday, start: "08:00", end: "12:00" },
    { weekday, start: "13:00", end: "17:00" },
  ]);
  b.impayes.push({ chantierId: MENAO, tranche: "acompte", cents: 90_000 });
  return Object.assign(b, over);
}

const refs = agentRefs();
const C = (id: string) => refs.ref("chantier", id);
const K = refs.ref("client", uid(90));
const F = (n: number) => refs.ref("facture", uid(n));
let next = 900;
const prepare = (
  tool: string,
  input: Record<string, unknown>,
  said = "",
  b = book(),
  place: "patron" | "chef" | "ouvrier" = "patron",
) => {
  const parsed = parseAgentCall(tool, input, agentToolsFor(place));
  return parsed.ok
    ? prepareAgentActions(parsed.call, {
        book: b,
        refs,
        now,
        heard: hears(said),
        newId: () => uid(next++),
      })
    : parsed;
};
const one = (tool: string, input: Record<string, unknown>, said?: string, b?: AgentBook) => {
  const out = prepare(tool, input, said, b);
  const action = out.ok ? out.actions[0] : undefined;
  if (!action) throw new Error(out.ok ? "aucun geste" : out.error);
  return { ...action, view: JSON.parse(nb(JSON.stringify(action.view))) as typeof action.view };
};
const no = (...args: Parameters<typeof prepare>): string => {
  const out = prepare(...args);
  return out.ok ? "accepté" : nb(out.error);
};

describe("ecrire_devis : le devis se fait tout de suite", () => {
  it("écrit les lignes dans le vrai devis, sans rien demander", () => {
    const a = one(
      "ecrire_devis",
      {
        chantier: C(VIDE),
        ajouter: [
          { designation: "Démolition du mur béton", unite: "forfait", prix: 1200 },
          { designation: "Fondation", quantite: "20 x 0,8 x 0,4", unite: "m3" },
        ],
      },
      "démolition à douze cents, fondation de 20 par 0,80 par 0,40",
    );
    expect(a).toMatchObject({ kind: "devis", direct: true });
    expect(a.args).toMatchObject({ chantier_id: VIDE, devis_id: null, base: null });
    expect(a.args.lignes).toHaveLength(2);
    expect(a.view.fait).toBe("Devis de Paul Leroy écrit");
    expect(a.view.tableau?.a_chiffrer).toBe(1);
    expect(a.view.lien).toEqual({ ecran: "preparer_devis", id: VIDE });
    // Le modèle relit le devis, ligne par ligne.
    expect(a.modele).toContain("Fondation");
  });

  it("modifie un devis commencé et garde la version lue", () => {
    const a = one(
      "ecrire_devis",
      { chantier: C(PRET), modifier: [{ ligne: 1, prix: 55 }] },
      "passe la pose à 55",
    );
    expect(a.args).toMatchObject({ devis_id: uid(50), base: "2026-12-29T07:00:00Z" });
    expect(a.view.fait).toBe("Devis de Paul Leroy mis à jour");
  });

  it("reprend le brouillon que MENAO avait préparé", () => {
    const b = book();
    b.brouillons.set(VIDE, { ...emptyAgentQuote(), requestId: uid(33) });
    const a = one("ecrire_devis", { chantier: C(VIDE), ajouter: [{ designation: "Pose" }] }, "", b);
    expect(a.args.demande_id).toBe(uid(33));
  });

  it("dit quoi faire quand le devis n'est plus modifiable", () => {
    const line = { ajouter: [{ designation: "Pose" }] };
    expect(no("ecrire_devis", { chantier: C(ENVOYE), ...line })).toContain("chez le client");
    expect(no("ecrire_devis", { chantier: C(SIGNE), ...line })).toContain("ecrire_avenant");
    expect(no("ecrire_devis", { chantier: C(REFUSE), ...line })).toContain("refusé");
  });

  it("un prix que personne n'a dit ne passe pas", () => {
    const a = one("ecrire_devis", {
      chantier: C(VIDE),
      ajouter: [{ designation: "Drain", prix: 740 }],
    });
    expect(a.view.tableau?.a_chiffrer).toBe(1);
    expect(a.modele).toContain("À dire à l'artisan");
  });

  it("le patron seulement", () => {
    const input = { chantier: C(VIDE), ajouter: [{ designation: "Pose" }] };
    for (const place of ["chef", "ouvrier"] as const) {
      expect(no("ecrire_devis", input, "", book(), place)).toContain("non permis");
      expect(no("creer_facture", input, "", book(), place)).toContain("non permis");
    }
  });
});

describe("envoyer_devis : l'artisan relit, coche et envoie", () => {
  const send = { chantier: C(PRET), debut: "2027-01-11", duree_jours: 3 };
  it("prépare l'envoi avec ses réglages habituels", () => {
    const a = one("envoyer_devis", send);
    expect(a.direct).toBe(false);
    expect(a.args).toEqual({
      chantier_id: PRET,
      devis_id: uid(50),
      base: "2026-12-29T07:00:00Z",
      acompte: 30,
      demarrage: 0,
      debut: "2027-01-11",
      duree: 3,
      valable: "2027-01-28",
      accord: true,
    });
    expect(a.view.accord).toBe(QUOTE_SEND_STATEMENT);
    expect(a.view.details).toContain("Paiement : 330 € à la signature, 770 € à la fin");
    expect(a.view.details).toContain("Travaux à partir du lundi 11 janvier, 3 jours");
  });

  it("prend l'acompte et la validité qu'il demande", () => {
    const a = one("envoyer_devis", {
      ...send,
      acompte_pourcent: 40,
      demarrage_pourcent: 30,
      valable_jusquau: "2027-02-28",
    });
    expect(a.args).toMatchObject({ acompte: 40, demarrage: 30, valable: "2027-02-28" });
  });

  it("demande ce qui manque, en une seule fois", () => {
    expect(no("envoyer_devis", { chantier: C(PRET) })).toContain(
      "le jour de début des travaux et leur durée en jours",
    );
    expect(no("envoyer_devis", { chantier: C(PRET), debut: "2027-01-11" })).toContain(
      "il manque leur durée",
    );
    expect(no("envoyer_devis", { ...send, debut: "2026-12-01" })).toContain("à venir");
    expect(
      no("envoyer_devis", { ...send, acompte_pourcent: 60, demarrage_pourcent: 50 }),
    ).toContain("99 %");
    expect(no("envoyer_devis", { ...send, valable_jusquau: "2028-01-01" })).toContain("6 mois");
  });

  it("n'envoie ni un devis vide, ni une ligne sans prix", () => {
    expect(no("envoyer_devis", { ...send, chantier: C(VIDE) })).toContain("ecrire_devis");
    const b = book();
    b.brouillons.set(PRET, draftOf({ ajouter: [{ designation: "Drain" }] }));
    expect(no("envoyer_devis", send, "", b)).toContain("1 (Drain)");
  });

  it("rouvre un devis expiré, relance un devis encore valable", () => {
    expect(one("refaire_devis", { chantier: C(EXPIRE) })).toMatchObject({
      kind: "refaire_devis",
      args: { devis_id: uid(62) },
      direct: false,
    });
    expect(no("refaire_devis", { chantier: C(ENVOYE) })).toContain("chez le client");
    expect(no("refaire_devis", { chantier: C(VIDE) })).toContain("aucun devis envoyé");
    expect(one("relancer", { chantier: C(ENVOYE), objet: "devis" }).kind).toBe("relance_devis");
    expect(no("relancer", { chantier: C(EXPIRE), objet: "devis" })).toContain("refaire_devis");
  });
});

describe("factures et règlements", () => {
  const lignes = [{ designation: "Dépannage", quantite: 1, unite: "forfait", prix: 180 }];
  it("prépare une facture pour un client du carnet, un chantier ou un nouveau client", () => {
    const a = one("creer_facture", { client: K, titre: "Dépannage", lignes }, "180 euros");
    expect(a).toMatchObject({ kind: "facture", direct: false });
    expect(a.args).toMatchObject({
      client_id: uid(90),
      titre: "Dépannage",
      echeance: "2027-01-28",
    });
    expect(a.view.lien).toEqual({ ecran: "facture", id: a.args.id });
    expect(
      one("creer_facture", { chantier: C(PRET), titre: "Dépannage", lignes }, "180").args.client_id,
    ).toBe(uid(90));
    expect(
      one("creer_facture", { nom: "Roux", ville: "Nice", titre: "Dépannage", lignes }, "180 euros")
        .args.client,
    ).toMatchObject({ last_name: "Roux", ville_nom: "Nice" });
  });

  it("déjà payée : le moyen et le jour", () => {
    const a = one(
      "creer_facture",
      { client: K, titre: "Dépannage", lignes, moyen: "carte", recu_le: "2026-12-28" },
      "180",
    );
    expect(a.args.paye).toEqual({
      method: "carte_hors_menao",
      receivedOn: "2026-12-28",
      reference: null,
    });
    expect(a.view.details).toContain("Reçu par carte le lundi 28 décembre");
  });

  it("pas de facture sans prix, sans client, ni pour un client MENAO", () => {
    expect(no("creer_facture", { client: K, titre: "Dépannage", lignes })).toMatch(/prix/);
    expect(no("creer_facture", { titre: "Dépannage", lignes }, "180")).toContain("client");
    expect(no("creer_facture", { chantier: C(MENAO), titre: "x", lignes }, "180")).toContain(
      "noter_reglement",
    );
    expect(
      no("creer_facture", { client: K, titre: "x", lignes, echeance: "2026-01-01" }, "180"),
    ).toContain("à venir");
  });

  it("note l'acompte, le solde ou une facture payés", () => {
    const a = one("noter_reglement", { chantier: C(MENAO), moyen: "virement" });
    expect(a).toMatchObject({
      kind: "reglement",
      direct: false,
      args: { chantier_id: MENAO, tranche: "acompte", moyen: "virement", recu_le: "2026-12-29" },
      view: { titre: "Acompte de Camille reçu" },
    });
    expect(a.view.details).toContain("900 €");
    expect(one("noter_reglement", { facture: F(70), moyen: "cheque" })).toMatchObject({
      kind: "reglement_facture",
      args: { facture_id: uid(70), moyen: "cheque" },
    });
  });

  it("dit pourquoi un règlement ne va pas", () => {
    expect(
      no("noter_reglement", { chantier: C(MENAO), moyen: "virement", montant: 500 }),
    ).toContain("900 € attendus, 500 € reçus");
    expect(
      no("noter_reglement", { chantier: C(MENAO), etape: "solde", moyen: "cheque" }),
    ).toContain("réceptionnés");
    expect(no("noter_reglement", { chantier: C(VIDE), moyen: "cheque" })).toContain(
      "aucun paiement attendu",
    );
    expect(no("noter_reglement", { facture: F(71), moyen: "cheque" })).toContain("déjà réglée");
    expect(no("noter_reglement", { facture: F(70), moyen: "cheque", montant: 100 })).toContain(
      "240 €",
    );
    expect(
      no("noter_reglement", { facture: F(70), moyen: "cheque", recu_le: "2027-01-05" }),
    ).toContain("pas encore passé");
    expect(no("noter_reglement", { facture: F(70) })).toContain("moyen");
  });

  it("note l'acompte d'un avenant signé, avec son avenant", () => {
    const b = book();
    b.impayes.push({
      chantierId: SIGNE,
      tranche: "acompte_avenant",
      cents: 10_500,
      avenantId: uid(80),
    });
    const input = { chantier: C(SIGNE), etape: "acompte_avenant", moyen: "virement" };
    expect(one("noter_reglement", input, "", b).args).toMatchObject({
      tranche: "acompte_avenant",
      avenant_id: uid(80),
    });
    expect(no("noter_reglement", input)).toContain("avenant signé");
  });

  it("deux avenants signés : jamais l'acompte de l'un pour l'autre", () => {
    const b = book();
    b.impayes.push(
      { chantierId: SIGNE, tranche: "acompte_avenant", cents: 12_000, avenantId: uid(80) },
      { chantierId: SIGNE, tranche: "acompte_avenant", cents: 30_000, avenantId: uid(81) },
    );
    const input = { chantier: C(SIGNE), etape: "acompte_avenant", moyen: "virement" };
    expect(no("noter_reglement", input, "", b)).toContain("2 sont attendus, de 120 € et de 300 €");
    expect(no("noter_reglement", { ...input, montant: 200 }, "", b)).toContain("Demande lequel");
    expect(one("noter_reglement", { ...input, montant: 300 }, "", b).args).toMatchObject({
      avenant_id: uid(81),
    });
  });

  it("avoir total ou partiel, jamais plus que la facture", () => {
    const whole = one("faire_avoir", { facture: F(71), motif: "Erreur de client" });
    expect(whole).toMatchObject({ kind: "avoir", direct: false, args: { montant_cents: null } });
    expect(
      one("faire_avoir", { facture: F(71), motif: "Geste", montant: 100 }).args.montant_cents,
    ).toBe(10_000);
    expect(no("faire_avoir", { facture: F(70), motif: "Geste", montant: 500 })).toContain("240 €");
    expect(no("faire_avoir", { facture: F(70) })).toContain("motif");
  });

  it("avoir après un premier avoir : seulement ce qui reste", () => {
    const b = book();
    const bill = b.factures.get(uid(70));
    if (!bill) throw new Error("facture d'essai");
    b.factures.set(uid(70), { ...bill, creditedCents: 10_000, dueCents: 14_000 });
    const rest = one("faire_avoir", { facture: F(70), motif: "Erreur" }, "", b);
    expect(rest.view.details).toContain("Tout ce qui reste de la facture : 140 € TTC");
    expect(no("faire_avoir", { facture: F(70), motif: "x", montant: 200 }, "", b)).toContain(
      "dont 100 € déjà annulés : il reste 140 €",
    );
    b.factures.set(uid(70), { ...bill, creditedCents: 24_000, dueCents: null });
    expect(no("faire_avoir", { facture: F(70), motif: "x" }, "", b)).toContain(
      "déjà entièrement annulée",
    );
  });

  it("facture l'avancement d'un chantier, acomptes déduits", () => {
    const a = one("facturer_avancement", { chantier: C(SIGNE), pourcent: 50 });
    expect(a).toMatchObject({ kind: "situation", direct: false });
    expect(a.args.avancement).toEqual({ Démolition: 50, Plomberie: 50 });
    // 4 400 € × 50 % = 2 200 € ; moins 30 % d'acompte déjà versé.
    expect(a.view.details).toContain("1 400 € HT, 1 540 € TTC, acomptes déjà repris");
    expect(
      one("facturer_avancement", {
        chantier: C(SIGNE),
        detail: [{ partie: "démolition", pourcent: 100 }],
      }).args.avancement,
    ).toMatchObject({ Démolition: 100 });
    expect(
      one("facturer_avancement", {
        chantier: C(SIGNE),
        detail: [{ ligne: 1, pourcent: 80 }],
      }).args.avancement,
    ).toEqual({ "ligne:1": 80, "ligne:2": 0 });
    expect(no("facturer_avancement", { chantier: C(SIGNE), pourcent: 100 })).toContain("solde");
    expect(no("facturer_avancement", { chantier: C(SIGNE), pourcent: 0 })).toContain(
      "rien de plus",
    );
    expect(no("facturer_avancement", { chantier: C(VIDE), pourcent: 50 })).toContain(
      "aucun devis signé",
    );
    expect(
      no("facturer_avancement", { chantier: C(SIGNE), detail: [{ partie: "Toit", pourcent: 50 }] }),
    ).toContain("Démolition, Plomberie");
  });
});

describe("avenant", () => {
  it("écrit ce qui s'ajoute et ce qui se retire, puis l'envoie", () => {
    const a = one(
      "ecrire_avenant",
      {
        chantier: C(SIGNE),
        en_plus: [{ designation: "Sèche-serviettes", quantite: 1, unite: "u", prix: 350 }],
        en_moins: [{ ligne: 1 }],
        jours_en_plus: 1,
      },
      "un sèche-serviettes à 350",
    );
    expect(a).toMatchObject({ kind: "avenant", direct: true });
    expect(a.args).toMatchObject({ avenant_id: null, jours: 1, mode: "solde", acompte: null });
    expect(a.args.lignes).toEqual([
      expect.objectContaining({ direction: "plus", unitPriceHtCents: 35_000, quoteLineId: null }),
      expect.objectContaining({ direction: "moins", quoteLineId: uid(201) }),
    ]);
    expect(a.view.details).toContain("1 jour de plus");
    expect(a.view.details.at(-1)).toBe("1 ligne en plus, 1 ligne en moins, durée des travaux");
    expect(a.modele).toContain("1. Sèche-serviettes");
  });

  it("complète l'avenant en préparation, et l'envoie tel qu'il a été relu", () => {
    const b = book();
    const line = signed().lines[0];
    if (!line) throw new Error("ligne d'essai");
    const { id, ...rest } = line;
    b.signes.set(SIGNE, {
      ...signed(),
      draft: {
        id: uid(80),
        updatedAt: "2026-12-29T07:30:00Z",
        lines: [
          { ...rest, designation: "Sèche-serviettes", direction: "plus", quoteLineId: null },
          { ...rest, direction: "moins", quoteLineId: id },
        ],
        extraDays: 2,
        depositPercent: 40,
      },
    });
    const more = one(
      "ecrire_avenant",
      {
        chantier: C(SIGNE),
        en_plus: [{ designation: "Miroir", unite: "u", quantite: 1, prix: 90 }],
      },
      "ajoute un miroir à 90 euros",
      b,
    );
    expect(more.args).toMatchObject({
      avenant_id: uid(80),
      base: "2026-12-29T07:30:00Z",
      jours: 2,
      mode: "acompte",
      acompte: 40,
    });
    expect(more.args.lignes).toHaveLength(3);
    expect(more.view.fait).toBe("Avenant de Paul Leroy mis à jour");
    const sent = one("envoyer_avenant", { chantier: C(SIGNE) }, "", b);
    expect(sent.args).toMatchObject({
      avenant_id: uid(80),
      base: "2026-12-29T07:30:00Z",
      accord: true,
    });
    expect(sent.view.accord).toBe(AMENDMENT_SEND_STATEMENT);
    expect(sent.view.tableau?.lignes.map((l) => l.nom)).toEqual([
      "Sèche-serviettes",
      line.designation,
    ]);
    expect(
      one("ecrire_avenant", { chantier: C(SIGNE), acompte_pourcent: 0 }, "", b).args,
    ).toMatchObject({ mode: "solde", acompte: null });
  });

  it("n'envoie que ce qui existe", () => {
    const extra = (cents: number): AgentSigned["draft"] => ({
      id: uid(80),
      updatedAt: "2026-12-29T07:30:00Z",
      lines: [
        {
          type: "autre",
          designation: "Sèche-serviettes",
          description: "",
          quantityMilli: 1000,
          unit: "u",
          unitLabel: null,
          unitPriceHtCents: cents,
          vatRateBp: 1000,
          section: null,
          isOption: false,
          unitCostCents: null,
          workId: null,
          origin: null,
          direction: "plus",
          quoteLineId: null,
        },
      ],
      extraDays: 0,
      depositPercent: null,
    });
    expect(no("envoyer_avenant", { chantier: C(SIGNE) })).toContain("ecrire_avenant");
    const b = book();
    b.signes.set(SIGNE, {
      ...signed(),
      draft: extra(35_000),
    });
    expect(one("envoyer_avenant", { chantier: C(SIGNE) }, "", b)).toMatchObject({
      kind: "envoyer_avenant",
      direct: false,
      args: { avenant_id: uid(80) },
    });
    b.signes.set(SIGNE, {
      ...signed(),
      situations: false,
      draft: extra(0),
    });
    expect(no("envoyer_avenant", { chantier: C(SIGNE) }, "", b)).toContain("Sèche-serviettes");
    expect(no("facturer_avancement", { chantier: C(SIGNE), pourcent: 50 }, "", b)).toContain(
      "formule",
    );
    expect(no("ecrire_avenant", { chantier: C(VIDE), jours_en_plus: 2 })).toContain(
      "aucun devis signé",
    );
    expect(no("ecrire_avenant", { chantier: C(SIGNE) })).toContain("ce qui change");
  });
});

describe("réglages, prix, clients et chantiers", () => {
  it("change l'acompte, la validité et le prix de l'heure, tout de suite", () => {
    const input = { acompte_pourcent: 40, validite_jours: 60, prix_heure: 55 };
    const a = one("regler_devis", input, "je prends 55 euros de l'heure");
    expect(no("regler_devis", input)).toContain("ne l'a pas dit");
    expect(a).toMatchObject({
      kind: "reglages_devis",
      direct: true,
      args: { acompte: 40, validite: 60, prix_heure_cents: 5500 },
    });
    expect(a.view.details).toEqual([
      "Acompte : 30 % → 40 %",
      "Devis valable : 30 jours → 60 jours",
      "Prix de l'heure : pas réglé → 55 € HT",
    ]);
    expect(no("regler_devis", { acompte_pourcent: 30 })).toContain("rien ne change");
    expect(no("regler_devis", { acompte_pourcent: 100 })).toContain("acompte_pourcent");
    expect(
      no("regler_devis", { tva: 20 }, "", book({ reglages: { ...settings, vatLiable: false } })),
    ).toContain("franchise");
    expect(
      one("regler_devis", { note: "" }, "", book({ reglages: { ...settings, note: "Merci" } }))
        .args,
    ).toEqual({ note: null });
  });

  it("garde un prix, seulement s'il l'a dit", () => {
    const input = { designation: "Faïence posée", unite: "m2", prix: 65 };
    expect(one("enregistrer_prix", input, "mon m² de faïence c'est 65 euros")).toMatchObject({
      kind: "ouvrage",
      direct: true,
      args: { prix_cents: 6500, unite: "m2" },
      view: { details: ["Faïence posée : 65 € HT par m²"] },
    });
    expect(no("enregistrer_prix", input)).toContain("ne l'a pas dit");
  });

  it("un prix dit TTC se garde hors taxes", () => {
    const input = { designation: "Faïence posée", unite: "m2", prix: 66, prix_est: "ttc" };
    expect(one("enregistrer_prix", input, "66 euros TTC").args.prix_cents).toBe(6000);
    const hour = { prix_heure: 66, prix_heure_est: "ttc" };
    expect(one("regler_devis", hour, "66 euros TTC de l'heure").args.prix_heure_cents).toBe(6000);
    const unsaid = book({ reglages: { ...settings, vatBp: null } });
    expect(no("enregistrer_prix", input, "66 euros TTC", unsaid)).toContain("demande lequel");
    expect(
      one("enregistrer_prix", { ...input, tva: 20 }, "66 euros TTC à 20", unsaid).args.prix_cents,
    ).toBe(5500);
  });

  it("corrige la fiche d'un client, champ par champ", () => {
    const a = one("modifier_client", { chantier: C(VIDE), telephone: "07 11 22 33 44" });
    expect(a.args).toEqual({ client_id: uid(90), champs: { phone: "07 11 22 33 44" } });
    expect(a.view.details).toEqual(["Téléphone : 06 12 34 56 78 → 07 11 22 33 44"]);
    expect(one("modifier_client", { client: K, email: "p@example.test" }).view.details).toEqual([
      "E-mail : p@example.test",
    ]);
    expect(no("modifier_client", { client: K, telephone: "06 12 34 56 78" })).toContain("rien ne");
    expect(no("modifier_client", { client: K, telephone: "+33 6 12 34 56 78" })).toContain(
      "rien ne",
    );
    expect(no("modifier_client", { client: K, email: "paul" })).toContain("email");
    expect(no("modifier_client", { chantier: C(MENAO), telephone: "07 11 22 33 44" })).toContain(
      "lui-même",
    );
  });

  it("annule un chantier tant que rien n'est signé", () => {
    expect(one("annuler_chantier", { chantier: C(VIDE), motif: "Créé par erreur" })).toMatchObject({
      kind: "annuler_chantier",
      direct: false,
    });
    expect(no("annuler_chantier", { chantier: C(SIGNE), motif: "x" })).toContain("signature");
  });

  it("change les horaires d'un jour sans toucher aux autres", () => {
    const a = one("changer_horaires", {
      jours: [
        { jour: "vendredi", plages: ["08:00-12:00"] },
        { jour: "samedi", plages: [] },
      ],
    });
    expect(a.view.details).toEqual(["Vendredi : 8 h à 12 h", "Samedi : fermé"]);
    expect((a.args.horaires as { weekday: number }[]).filter((h) => h.weekday === 5)).toHaveLength(
      1,
    );
    expect((a.args.horaires as { weekday: number }[]).filter((h) => h.weekday === 1)).toHaveLength(
      2,
    );
    expect(
      no("changer_horaires", { jours: [{ jour: "lundi", plages: ["12:00-08:00"] }] }),
    ).toContain("fin après");
  });
});

describe("garde-fous", () => {
  it("l'artisan doit avoir parlé de devis pour qu'un devis change", () => {
    expect(agentAskedFor("devis", "Fais-moi le devis de Paul")).toBe(true);
    expect(agentAskedFor("devis", "Bonjour")).toBe(false);
    expect(agentAskedFor("reglages_devis", "Mets-moi 40 % d'acompte par défaut")).toBe(true);
    expect(agentAskedFor("horaires", "Le vendredi je finis à midi")).toBe(true);
    expect(agentAskedFor("horaires", "Merci beaucoup")).toBe(false);
  });

  it("une facture de plus pour le même client : à elle de dire si elle remplace l'autre", () => {
    const bill = (titre: string, prix: number, client = K) =>
      one(
        "creer_facture",
        { client, titre, lignes: [{ designation: "Pose", unite: "forfait", prix }] },
        `${prix} euros`,
      );
    const waiting = [bill("Évier", 100)];
    expect(sameAgentTarget(bill("Évier", 100), bill("Évier", 120))).toBe(false);
    expect(agentInvoiceTwin(bill("Évier et siphon", 120), waiting)).toBe(waiting[0]);
    expect(agentInvoiceTwin(bill("WC", 100), waiting)).toBe(waiting[0]);
    expect(agentInvoiceTwin(bill("WC", 100), [])).toBeNull();
    const fix = {
      client: K,
      titre: "Évier",
      corrige: "G-12ab",
      lignes: [{ designation: "Pose", unite: "forfait", prix: 120 }],
    };
    expect(one("creer_facture", fix, "120 euros").corrige).toBe("G-12ab");
  });

  it("« 22 m² » répond au devis qu'elle vient d'écrire", () => {
    expect(agentAskedFor("devis", "C'est noté, merci")).toBe(false);
    expect(agentAskedFor("devis", "note 20 m² de faïence")).toBe(true);
    expect(agentAskedFor("devis", "22 m²")).toBe(false);
    expect(agentAskedFor("devis", "22 m²", "22 m²")).toBe(true);
    expect(agentAskedFor("devis", "Il passe à 14 h ?", "Il passe à 14 h ?")).toBe(false);
    expect(agentAskedFor("horaires", "18", "18")).toBe(false);
  });

  it("« oui » vaut confirmation pour une carte simple", () => {
    expect(agentConfirms("oui")).toBe(true);
  });
});
