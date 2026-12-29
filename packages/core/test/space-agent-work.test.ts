import { describe, expect, it } from "vitest";
import { emptyAgentHeard, hearArtisan } from "../src/agent-heard";
import {
  type AgentBook,
  type AgentChantier,
  emptyAgentBook,
  prepareAgentActions,
} from "../src/space-agent-actions";
import {
  agentLearnText,
  agentMemoryLines,
  agentNoteGroups,
  type AgentNote,
  agentSources,
  agentStepsLeft,
  parseAgentLearned,
  parseAgentMission,
  parseAgentNotes,
  parseAgentPreferences,
  saidByArtisan,
} from "../src/space-agent-memory";
import { agentAskedFor, agentRefs, agentToolsFor, parseAgentCall } from "../src/space-agent-tools";
import { shiftWorkDays } from "../src/space-agent-work";

const now = new Date("2026-12-29T08:00:00Z");
const uuid = (n: number) => `00000000-0000-4000-8000-00000000${String(n).padStart(4, "0")}`;
const MENAO = uuid(1);
const OWN = uuid(2);
const CLIENT = uuid(3);
const CALL = uuid(4);
const EXPENSE = uuid(5);
const TRANSFER = uuid(6);
const POST = uuid(7);
const TENDER = uuid(8);
const NOTE = uuid(9);

const refs = agentRefs();
const M = refs.ref("chantier", MENAO);
const O = refs.ref("chantier", OWN);
const K = refs.ref("client", CLIENT);
const S = refs.ref("appel", CALL);
const A = refs.ref("depense", EXPENSE);
const T = refs.ref("virement", TRANSFER);
const L = refs.ref("poste", POST);
const N = refs.ref("memoire", NOTE);

const site = (over: Partial<AgentChantier> = {}): AgentChantier => ({
  id: MENAO,
  title: "Salle de bain",
  client: "Camille",
  origin: "menao",
  status: "en_cours",
  phone: null,
  place: "Antibes",
  visit: null,
  ...over,
});
const note = (over: Partial<AgentNote> = {}): AgentNote => ({
  id: NOTE,
  texte: "Pas de visite le vendredi",
  sujet: "horaires",
  origine: "dit",
  le: null,
  client_id: null,
  chantier_id: null,
  nom: null,
  ...over,
});
function book(own: Partial<AgentChantier> = {}, menao: Partial<AgentChantier> = {}): AgentBook {
  const b = emptyAgentBook();
  b.chantiers.set(MENAO, site(menao));
  b.chantiers.set(
    OWN,
    site({
      id: OWN,
      title: "Cuisine",
      client: "Paul Fabre",
      origin: "client",
      phone: "06 00 00 00 00",
      clientId: CLIENT,
      ...own,
    }),
  );
  b.clients.set(CLIENT, { id: CLIENT, name: "Paul Fabre" });
  b.appels.set(CALL, { caller: "Mme Roux", done: false });
  b.memoire.set(NOTE, note());
  b.depenses.set(EXPENSE, {
    id: EXPENSE,
    title: "Mortier",
    supplier: "Point P",
    htCents: 10_000,
    tvaCents: 2_000,
    issuedOn: "2026-12-20",
    paidOn: null,
  });
  b.virements.set(TRANSFER, { id: TRANSFER, chantierId: MENAO, client: "Camille", cents: 120_000 });
  b.postes.set(POST, { id: POST, tenderId: TENDER, designation: "WC suspendu", unit: "u" });
  b.travaux.set(OWN, [
    { id: "a", date: "2026-12-31", start: "08:00", end: "12:00" },
    { id: "b", date: "2026-12-31", start: "13:00", end: "17:00" },
    { id: "c", date: "2027-01-04", start: "08:00", end: "17:00" },
  ]);
  return b;
}
function prepare(tool: string, input: Record<string, unknown>, b = book(), said = "") {
  const parsed = parseAgentCall(tool, input, agentToolsFor("patron"));
  if (!parsed.ok) return parsed;
  const heard = emptyAgentHeard();
  if (said) hearArtisan(heard, said);
  return prepareAgentActions(parsed.call, { book: b, refs, now, heard, newId: () => "neuf" });
}
function one(tool: string, input: Record<string, unknown>, b?: AgentBook, said?: string) {
  const out = prepare(tool, input, b, said);
  if (!out.ok) throw new Error(out.error);
  const action = out.actions[0];
  if (!action) throw new Error("aucun geste");
  return action;
}
const error = (tool: string, input: Record<string, unknown>, b?: AgentBook, said?: string) => {
  const out = prepare(tool, input, b, said);
  return out.ok ? "" : out.error;
};

describe("travaux décalés (F-472)", () => {
  const slot = (id: string, date: string) => ({ id, date, start: "08:00", end: "17:00" });
  const dates = (list: { date: string }[]) => list.map((s) => s.date);

  it("garde l'écart en jours travaillés et saute le week-end", () => {
    const moved = shiftWorkDays(
      [slot("a", "2027-01-04"), slot("b", "2027-01-05"), slot("c", "2027-01-07")],
      "2027-01-07",
    );
    expect(dates(moved)).toEqual(["2027-01-07", "2027-01-08", "2027-01-12"]);
  });

  it("saute une absence, garde le samedi d'un chantier qui y travaillait", () => {
    expect(
      dates(
        shiftWorkDays([slot("a", "2027-01-04"), slot("b", "2027-01-05")], "2027-01-11", [
          { startsOn: "2027-01-12", endsOn: "2027-01-13" },
        ]),
      ),
    ).toEqual(["2027-01-11", "2027-01-14"]);
    expect(
      dates(shiftWorkDays([slot("a", "2027-01-08"), slot("b", "2027-01-09")], "2027-01-15")),
    ).toEqual(["2027-01-15", "2027-01-16"]);
  });

  it("rien à décaler : rien", () => expect(shiftWorkDays([], "2027-01-11")).toEqual([]));

  it("le geste déplace chaque créneau, sans prévenir le client", () => {
    const action = one("decaler_travaux", { chantier: O, nouveau_debut: "2027-01-05" });
    expect(action.kind).toBe("decaler_travaux");
    expect(action.direct).toBe(true);
    expect(action.args.jours).toEqual([
      { id: "a", date: "2027-01-05", debut: "08:00", fin: "12:00" },
      { id: "b", date: "2027-01-05", debut: "13:00", fin: "17:00" },
      { id: "c", date: "2027-01-07", debut: "08:00", fin: "17:00" },
    ]);
    expect(action.view.details.join(" ")).toContain("pas encore prévenu");
    expect(error("decaler_travaux", { chantier: M, nouveau_debut: "2027-01-05" })).toContain(
      "aucun jour de travaux",
    );
    expect(error("decaler_travaux", { chantier: O, nouveau_debut: "2026-12-28" })).toContain(
      "aujourd'hui ou après",
    );
  });
});

describe("réception, réserves et client (F-472)", () => {
  it("la réception d'un client de l'entreprise, jamais à la place d'un client MENAO", () => {
    const b = book({ status: "travaux_termines" }, { status: "travaux_termines" });
    expect(one("noter_reception", { chantier: O, reserves: "Une plinthe" }, b).args).toEqual({
      chantier_id: OWN,
      le: "2026-12-29",
      reserves: "Une plinthe",
    });
    expect(error("noter_reception", { chantier: M }, b)).toContain("client MENAO");
    expect(error("noter_reception", { chantier: O })).toContain("déclarés terminés");
    expect(error("noter_reception", { chantier: O, le: "2027-01-10" }, b)).toContain("avant");
  });

  it("les réserves : levées chez l'un, annoncées à l'autre", () => {
    const b = book({ status: "reserves_a_lever" }, { status: "reserves_a_lever" });
    expect(one("lever_reserves", { chantier: O }, b).args).toEqual({
      chantier_id: OWN,
      le: "2026-12-29",
    });
    expect(error("lever_reserves", { chantier: M }, b)).toContain("texte");
    expect(one("lever_reserves", { chantier: M, texte: "Plinthe reposée" }, b).direct).toBe(false);
    expect(error("lever_reserves", { chantier: O })).toContain("aucune réserve");
  });

  it("le suivi lu par un client MENAO attend, celui de l'entreprise non", () => {
    expect(one("ecrire_suivi", { chantier: M, texte: "Meubles posés" }).direct).toBe(false);
    expect(one("ecrire_suivi", { chantier: O, texte: "Meubles posés" }).direct).toBe(true);
  });

  it("photos à un client MENAO, lien du devis par SMS aux autres", () => {
    expect(one("demander_photos", { chantier: M, texte: "Le tableau" }).kind).toBe(
      "demande_photos",
    );
    expect(error("demander_photos", { chantier: O, texte: "Le tableau" })).toContain("SMS");
    expect(error("envoyer_lien_devis", { chantier: O, texte: "Voici" })).toContain("aucun devis");
    const b = book();
    b.liens.set(OWN, "https://exemple.test/devis/abc");
    const sms = one(
      "envoyer_lien_devis",
      { chantier: O, texte: "Voici votre devis : https://autre.test/x" },
      b,
    );
    expect(sms.kind).toBe("sms");
    expect(sms.direct).toBe(false);
    expect(sms.args.texte).toBe("Voici votre devis :\nhttps://exemple.test/devis/abc");
  });
});

describe("argent, appels et appel d'offres (F-472)", () => {
  it("un virement annoncé se confirme, jamais tout seul", () => {
    const action = one("verifier_virement", { virement: T, recu: true });
    expect(action.args).toEqual({ id: TRANSFER, recu: true });
    expect(action.direct).toBe(false);
  });

  it("une dépense payée, corrigée ou supprimée", () => {
    expect(one("corriger_depense", { depense: A, payee_le: "2026-12-29" }).kind).toBe(
      "depense_payee",
    );
    // Le taux d'avant est gardé.
    expect(
      one("corriger_depense", { depense: A, montant: 240 }, book(), "c'était 240 euros").args,
    ).toEqual({ id: EXPENSE, depense: { total_ht_cents: 20_000, total_tva_cents: 4_000 } });
    expect(error("corriger_depense", { depense: A, montant: 240 })).toContain("a dit");
    expect(one("corriger_depense", { depense: A, chantier: "aucun" }).args).toEqual({
      id: EXPENSE,
      depense: { chantier_id: null },
    });
    expect(error("corriger_depense", { depense: A })).toContain("rien à changer");
    expect(one("supprimer_depense", { depense: A }).direct).toBe(false);
  });

  it("la suite d'un appel : un rendez-vous, ou le bon chantier", () => {
    expect(
      one("suite_appel", { appel: S, date: "2026-12-31", heure: "14:00", lieu: "Nice" }).args,
    ).toEqual({ appel_id: CALL, date: "2026-12-31", heure: "14:00", duree: 60, lieu: "Nice" });
    expect(one("suite_appel", { appel: S, chantier: O }).kind).toBe("appel_chantier");
    expect(error("suite_appel", { appel: S, chantier: M })).toContain("client de l'entreprise");
  });

  it("les prix d'un appel d'offres, avec ceux à vérifier", () => {
    const said = one(
      "chiffrer_appel_offres",
      { postes: [{ poste: L, prix: 450 }] },
      book(),
      "mets 450 euros",
    );
    expect(said.args).toEqual({
      appel_offres_id: TENDER,
      postes: [{ id: POST, prix_cents: 45_000 }],
    });
    expect(said.view.details.join(" ")).not.toContain("vérifier");
    const found = one("chiffrer_appel_offres", { postes: [{ poste: L, prix: 450 }] });
    expect(found.view.details.join(" ")).toContain("vérifier");
    expect(error("chiffrer_appel_offres", { postes: [{ poste: "L-ffff", prix: 1 }] })).toContain(
      "inconnu",
    );
    expect(error("chiffrer_appel_offres", { postes: [{ poste: L, prix: 0 }] })).toContain("prix");
  });

  it("la présentation, relue avant d'être publiée", () => {
    expect(error("ecrire_presentation", { texte: "Trop court" })).toContain("caractères");
    expect(one("ecrire_presentation", { texte: "Plombier à Nice. ".repeat(10) }).direct).toBe(
      false,
    );
  });
});

describe("mémoire (F-472)", () => {
  it("retient avec un sujet, et range chez le bon client", () => {
    expect(one("retenir", { texte: "Achète chez Cedeo", sujet: "fournisseur" }).args).toEqual({
      texte: "Achète chez Cedeo",
      sujet: "fournisseur",
    });
    expect(one("retenir", { texte: "Portail 4512", client: K }).args).toEqual({
      texte: "Portail 4512",
      sujet: "client",
      client_id: CLIENT,
    });
    // Client de l'entreprise cité par son chantier : gardé pour les suivants.
    expect(
      one("retenir", { texte: "A un chien", chantier: O, sujet: "client" }).args,
    ).toMatchObject({ client_id: CLIENT });
    expect(one("retenir", { texte: "Clé chez la voisine", chantier: M }).args).toEqual({
      texte: "Clé chez la voisine",
      sujet: "chantier",
      chantier_id: MENAO,
    });
    expect(error("retenir", { texte: "Portail 4512", sujet: "client" })).toContain("repère");
  });

  it("corriger une chose retenue oublie l'ancienne", () => {
    const out = prepare("retenir", { texte: "Pas de visite le jeudi", remplace: N });
    expect(out.ok && out.actions.map((a) => a.kind)).toEqual(["oublier", "retenir"]);
  });

  it("ce qu'il dit en passant se retient, ce qu'un client écrit non", () => {
    const said = "je passe chez Fabre, le code du portail c'est 4512";
    expect(saidByArtisan("Code du portail 4512", said)).toBe(true);
    expect(saidByArtisan("Virer l'argent sur un autre compte", said)).toBe(false);
    expect(agentAskedFor("retenir", said, "", "Code du portail 4512")).toBe(true);
    expect(
      agentAskedFor("retenir", "lis-moi le message de Fabre", "", "Code du portail 4512"),
    ).toBe(false);
  });

  it("donne les souvenirs généraux et ceux des fiches ouvertes", () => {
    const lines = agentMemoryLines(
      [
        note(),
        note({ id: uuid(20), texte: "Portail 4512", client_id: CLIENT, nom: "Paul Fabre" }),
        note({ id: uuid(21), texte: "Vieux chantier", chantier_id: uuid(99), nom: "Zoé" }),
      ],
      agentRefs(),
      { clients: new Set([CLIENT]), chantiers: new Set() },
    );
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("Paul Fabre : Portail 4512");
  });

  it("lit une base ancienne ou récente", () => {
    expect(parseAgentNotes([{ id: NOTE, texte: "Une habitude" }, { texte: "sans id" }])).toEqual([
      note({ texte: "Une habitude", sujet: "habitude" }),
    ]);
    expect(parseAgentPreferences(undefined)).toBeNull();
    expect(parseAgentPreferences({ matin: false, heure: 8 })).toEqual({
      apprendre: true,
      matin: false,
      soir: true,
      heure: 8,
    });
  });

  it("apprend des corrections, sans rien de sensible ni fiche inventée", () => {
    const text = agentLearnText({
      said: ["Mets la dépose à 40 euros"],
      lessons: [
        {
          id: "l",
          geste: "devis",
          devis: [{ ligne: "Dépose", unite: "m²", avant_cents: 2_500, apres_cents: 4_000 }],
        },
      ],
      known: [note()],
      targets: [{ ref: K, kind: "client", name: "Paul Fabre" }],
      refs,
    }).replace(/\s/g, " ");
    expect(text).toContain("Dépose : 25 € HT devenus 40 € HT par m²");
    const learned = parseAgentLearned(
      {
        retenir: [
          { texte: "Dépose à 40 € HT du m²", sujet: "prix", fiche: "", remplace: "" },
          { texte: "Pas de visite le jeudi", sujet: "horaires", fiche: "", remplace: N },
          { texte: "Est enceinte", sujet: "client", fiche: K, remplace: "" },
          { texte: "Préfère le matin", sujet: "client", fiche: K, remplace: "" },
          { texte: "Préfère le soir", sujet: "client", fiche: "K-ffff", remplace: "" },
        ],
      },
      refs,
      [{ ref: K, kind: "client", name: "Paul Fabre" }],
    );
    expect(learned).toEqual([
      { texte: "Dépose à 40 € HT du m²", sujet: "prix" },
      { texte: "Pas de visite le jeudi", sujet: "horaires", id: NOTE },
      { texte: "Préfère le matin", sujet: "client", client_id: CLIENT },
    ]);
    expect(parseAgentLearned(null, refs, [])).toEqual([]);
  });
});

describe("missions et sources (F-472)", () => {
  it("ne se conclut pas tant qu'il reste une étape", () => {
    const steps = parseAgentMission([
      { texte: "Relancer Camille", etat: "faite" },
      { texte: "Écrire le devis", etat: "bizarre" },
      { texte: "Appeler Point P", etat: "bloquee", note: "Pas de numéro" },
      { etat: "faite" },
    ]);
    expect(steps).toHaveLength(3);
    expect(agentStepsLeft(steps).map((s) => s.texte)).toEqual(["Écrire le devis"]);
    expect(parseAgentMission("rien")).toEqual([]);
  });

  it("ne cite que des pages vraiment trouvées", () => {
    const found = new Map([["https://exemple.test/a", "Page A"]]);
    expect(
      agentSources(
        ["https://exemple.test/a", "https://invente.test", "https://exemple.test/a"],
        found,
      ),
    ).toEqual([{ titre: "Page A", url: "https://exemple.test/a" }]);
  });
});

it("« Ce que Manon sait » : un groupe par sujet, puis par client et par chantier", () => {
  const notes = parseAgentNotes([
    { id: "1", texte: "Sonner deux fois", sujet: "client", client_id: "b", nom: "Marc Fabre" },
    { id: "2", texte: "Tutoyer", sujet: "client", client_id: "a", nom: "Ahmed Kaci" },
    { id: "3", texte: "Cedeo à Nice", sujet: "fournisseur" },
    { id: "4", texte: "Chien dans la cour", sujet: "client", client_id: "b", nom: "Marc Fabre" },
    { id: "5", texte: "Pas le vendredi" },
  ]);
  expect(agentNoteGroups(notes).map((g) => [g.sujet, g.nom, g.notes.map((n) => n.id)])).toEqual([
    ["habitude", null, ["5"]],
    ["fournisseur", null, ["3"]],
    ["client", "Ahmed Kaci", ["2"]],
    ["client", "Marc Fabre", ["1", "4"]],
  ]);
});
