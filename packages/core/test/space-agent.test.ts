import { describe, expect, it } from "vitest";
import {
  agentRefusal,
  agentAgendaText,
  agentAnswer,
  agentAskedFor,
  agentClock,
  agentConfirms,
  agentDate,
  agentDay,
  agentEuros,
  agentFlat,
  agentFreeSlots,
  agentInstant,
  agentMatches,
  agentRefs,
  agentRouteUrl,
  agentQuery,
  agentSaid,
  agentSituationText,
  agentTime,
  agentToolsFor,
  emptyAgentBook,
  emptyAgentHeard,
  isAgentRead,
  parseAgentCall,
  prepareAgentActions,
  sameAgentTarget,
  withoutAgentRefs,
  AGENT_ACTION_KINDS,
  type AgendaItem,
  type AgentBook,
  type AgentChantier,
  type AgentSituation,
  type ExpenseReading,
} from "../src";

// Dimanche 27 décembre 2026, 8 h 05 à Paris.
const now = new Date("2026-12-27T07:05:00Z");
const ids = {
  martin: "00000000-0000-4000-8000-0000000000a4",
  leroy: "00000000-0000-4000-8000-0000000000b5",
  demande: "00000000-0000-4000-8000-0000000000d1",
  devis: "00000000-0000-4000-8000-0000000000f1",
  client: "00000000-0000-4000-8000-0000000000c1",
  avis: "00000000-0000-4000-8000-0000000000e1",
  appel: "00000000-0000-4000-8000-0000000000e2",
  medecin: "00000000-0000-4000-8000-0000000000e3",
  secretaire: "00000000-0000-4000-8000-0000000000e4",
  sport: "00000000-0000-4000-8000-0000000000e5",
  conges: "00000000-0000-4000-8000-0000000000e6",
  rappel: "00000000-0000-4000-8000-0000000000e7",
  memoire: "00000000-0000-4000-8000-0000000000e8",
  visite: "00000000-0000-4000-8000-0000000000e9",
  karim: "00000000-0000-4000-8000-0000000000aa",
  lea: "00000000-0000-4000-8000-0000000000ab",
};
const chantier = (over: Partial<AgentChantier> = {}): AgentChantier => ({
  id: ids.martin,
  title: "Salle de bain",
  client: "Camille Martin",
  origin: "menao",
  status: "rdv_planifie",
  phone: null,
  place: "06600 Antibes",
  visit: { id: ids.visite, startsAt: "2026-12-29T09:00:00Z", minutes: 60 },
  ...over,
});
function book(): AgentBook {
  const b = emptyAgentBook();
  b.chantiers.set(ids.martin, chantier());
  b.chantiers.set(
    ids.leroy,
    chantier({
      id: ids.leroy,
      title: "Chauffe-eau",
      client: "Paul Leroy",
      origin: "client",
      status: "devis_envoye",
      phone: "06 12 34 56 78",
      place: null,
      visit: null,
    }),
  );
  b.demandes.set(ids.demande, {
    id: ids.demande,
    title: "Fuite",
    client: "Inès",
    status: "envoyee",
  });
  b.devis.set(ids.devis, {
    id: ids.devis,
    chantierId: ids.leroy,
    status: "envoye",
    updatedAt: "2026-12-20T09:00:00Z",
  });
  b.clients.set(ids.client, { id: ids.client, name: "Paul Leroy" });
  b.avis.set(ids.avis, { author: "Nadia", replied: false });
  b.appels.set(ids.appel, { caller: "Mme Roux", done: false });
  const slot = { startsAt: "2026-12-30T13:00:00Z", endsAt: "2026-12-30T14:00:00Z" };
  b.creneaux.set(ids.medecin, {
    id: ids.medecin,
    label: "Médecin",
    weekly: false,
    caller: null,
    ...slot,
  });
  b.creneaux.set(ids.secretaire, {
    id: ids.secretaire,
    label: "Visite",
    weekly: false,
    caller: "Mme Roux",
    ...slot,
  });
  b.creneaux.set(ids.sport, { id: ids.sport, label: "Sport", weekly: true, caller: null, ...slot });
  b.absences.set(ids.conges, { label: "Congés", startsOn: "2027-02-08", endsOn: "2027-02-12" });
  b.rappels.set(ids.rappel, { text: "Appeler le fournisseur", at: "2026-12-28T08:00:00Z" });
  b.memoire.set(ids.memoire, {
    id: ids.memoire,
    texte: "Pas de rendez-vous le vendredi",
    sujet: "horaires",
    origine: "dit",
    le: null,
    client_id: null,
    chantier_id: null,
    nom: null,
  });
  b.equipe.set(ids.karim, "Karim Benali").set(ids.lea, "Léa Roche");
  b.impayes.push({ chantierId: ids.leroy, tranche: "solde", cents: 123_450 });
  return b;
}
const refs = agentRefs();
const C = refs.ref("chantier", ids.martin);
const L = refs.ref("chantier", ids.leroy);
const prepare = (tool: string, input: Record<string, unknown>, b = book()) => {
  const parsed = parseAgentCall(tool, input, agentToolsFor("patron"));
  return parsed.ok
    ? prepareAgentActions(parsed.call, {
        book: b,
        refs,
        now,
        heard: emptyAgentHeard(),
        newId: () => "neuf",
      })
    : parsed;
};
const one = (tool: string, input: Record<string, unknown>, b?: AgentBook) => {
  const out = prepare(tool, input, b);
  if (!out.ok) throw new Error(out.error);
  const action = out.actions[0];
  if (!action) throw new Error("aucun geste");
  return action;
};
const error = (tool: string, input: Record<string, unknown>) => {
  const out = prepare(tool, input);
  return out.ok ? "" : out.error;
};
for (const [kind, id] of [
  ["demande", ids.demande],
  ["client", ids.client],
  ["avis", ids.avis],
  ["appel", ids.appel],
  ["creneau", ids.medecin],
  ["creneau", ids.secretaire],
  ["creneau", ids.sport],
  ["absence", ids.conges],
  ["rappel", ids.rappel],
  ["memoire", ids.memoire],
  ["equipier", ids.karim],
  ["equipier", ids.lea],
] as const) {
  refs.ref(kind, id);
}

describe("repères de l'assistante (F-422)", () => {
  it("courts, stables, et plus longs quand deux identifiants se terminent pareil", () => {
    const r = agentRefs();
    expect(r.ref("chantier", ids.martin)).toBe("C-00a4");
    expect(r.ref("chantier", ids.martin)).toBe("C-00a4");
    expect(r.ref("chantier", "11111111-1111-4111-8111-1111111100a4")).toBe("C-1100a4");
    expect(r.id("chantier", "C-00a4")).toBe(ids.martin);
    expect(r.id("chantier", "[C-00a4]")).toBe(ids.martin);
    expect(r.id("demande", "C-00a4")).toBeNull();
    expect(r.id("chantier", "C-ffff")).toBeNull();
  });

  it("jamais dans la réponse", () => {
    expect(withoutAgentRefs("Le chantier [C-00a4] de Camille (C-00a4, D-00d1) avance.")).toBe(
      "Le chantier de Camille avance.",
    );
    expect(withoutAgentRefs("Béton C25/30 et C-00a4 : prêt.")).toBe("Béton C25/30 et : prêt.");
  });
});

describe("dates et montants dits à l'artisan", () => {
  it("lisibles d'un coup d'œil", () => {
    expect(agentDay("2027-01-01", "2026-12-27")).toBe("vendredi 1er janvier");
    expect(agentDay("2026-01-04", "2026-12-27")).toBe("dimanche 4 janvier 2026");
    expect(agentTime("09:30")).toBe("9 h 30");
    expect(agentInstant("2026-12-29T09:00:00Z", "2026-12-27")).toBe("mardi 29 décembre à 10 h");
    expect(agentEuros(120_000).replace(/\s/g, " ")).toBe("1 200 €");
    expect(agentEuros(123_450).replace(/\s/g, " ")).toBe("1 234,50 €");
  });

  it("lus dans plusieurs écritures, jamais devinés", () => {
    expect(agentDate("2026-12-29")).toBe("2026-12-29");
    expect(agentDate("2026-02-30")).toBeNull();
    expect(agentDate("29/12/2026")).toBeNull();
    expect(["9:00", "09:00:00", "9h", "9 h 30", "14H15"].map(agentClock)).toEqual([
      "09:00",
      "09:00",
      "09:00",
      "09:30",
      "14:15",
    ]);
    expect(["25:00", "9:75", "midi", null].map(agentClock)).toEqual([null, null, null, null]);
  });
});

describe("outils ouverts selon la place", () => {
  const names = (place: "patron" | "chef" | "ouvrier") =>
    agentToolsFor(place).map((t) => t.name as string);

  it("le patron a tout, le chef sans l'argent, l'ouvrier ses chantiers", () => {
    expect(names("patron")).toContain("voir_argent");
    expect(names("chef")).toContain("bloquer_creneau");
    expect(names("chef")).not.toContain("voir_argent");
    expect(names("chef")).not.toContain("ecrire_devis");
    expect(names("chef")).not.toContain("noter_depense");
    expect(names("chef")).toContain("affecter_equipe");
    expect(names("chef")).not.toContain("repondre_avis");
    expect(names("ouvrier")).toEqual([
      "voir_chantier",
      "voir_note_technique",
      "lire_messages",
      "chercher",
      "voir_agenda",
      "voir_equipe",
      "voir_meteo",
      "voir_notes",
      "relire_conversations",
      "etapes",
      "envoyer_message",
      "prevenir_en_route",
      "ecrire_suivi",
      "noter",
      "rappel",
      "retirer_rappel",
      "retenir",
      "oublier",
      "ranger_photos",
      "consigne_faite",
      "confirmer_gestes",
      "annuler_geste",
      "repondre",
    ]);
    expect(agentToolsFor(null).map((t) => t.name as string)).toEqual(names("ouvrier"));
  });

  it("refuse un outil inconnu, non permis ou incomplet", () => {
    expect(parseAgentCall("effacer", {}, agentToolsFor("patron")).ok).toBe(false);
    expect(parseAgentCall("voir_argent", {}, agentToolsFor("chef")).ok).toBe(false);
    expect(parseAgentCall("noter", { chantier: C }, agentToolsFor("patron"))).toEqual({
      ok: false,
      error: "il manque : texte",
    });
    expect(isAgentRead("chercher")).toBe(true);
    expect(isAgentRead("rappel")).toBe(false);
  });
});

describe("« oui, envoie »", () => {
  it("un oui court et sans réserve, écrit par l'artisan", () => {
    for (const yes of [
      "Oui",
      "ok envoie",
      "Oui, envoie-le !",
      "C'est bon",
      "Vas-y",
      "Oui, inscris-le",
      "Oui, préviens-la",
      "Ok, note-le",
    ]) {
      expect(agentConfirms(yes), yes).toBe(true);
    }
    for (const no of [
      "Non",
      "Oui mais à 10 h",
      "Oui, sauf le dernier",
      "Ok, change l'heure",
      "Attends",
      // Une demande qui commence comme un accord n'en est pas un.
      "Tu peux me dire qui me doit de l'argent ?",
      "Envoie-moi le numéro de Mme Martin",
      "Ok, et mon planning de la semaine ?",
      "Valide mes horaires de lundi",
      "Go au suivant",
      // Une politesse clôt l'échange.
      "Parfait, merci",
      "Ok merci",
      "Merci",
      "Super",
      "Parfait, on continue",
      "Envoie un message à Camille pour lui dire que je suis en retard de vingt minutes",
      "Bloque demain",
      // Un ordre seul est une demande, pas l'accord d'un autre geste.
      "Préviens-la",
      "Oui, préviens Camille",
      "",
    ]) {
      expect(agentConfirms(no), no).toBe(false);
    }
  });
});

describe("gestes directs demandés par l'artisan lui-même", () => {
  it("un effet durable ou visible dehors suit ses mots, sinon il attend son accord", () => {
    expect(agentAskedFor("retenir", "Retiens que je ne travaille pas le vendredi")).toBe(true);
    expect(agentAskedFor("retenir", "Je ne prends jamais de chantier à Menton")).toBe(true);
    expect(agentAskedFor("retenir", "Lis-moi les messages de Camille")).toBe(false);
    expect(agentAskedFor("pause", "Mets-moi en pause jusqu'à lundi")).toBe(true);
    expect(agentAskedFor("pause", "Qu'est-ce que Camille a écrit ?")).toBe(false);
    expect(agentAskedFor("secretaire_pause", "Coupe la secrétaire ce soir")).toBe(true);
    expect(agentAskedFor("secretaire_pause", "Ne décroche plus jusqu'à lundi")).toBe(true);
    expect(agentAskedFor("secretaire_pause", "Ne prends plus les appels")).toBe(true);
    expect(agentAskedFor("absence", "Je suis en congés du 8 au 12 février")).toBe(true);
    expect(agentAskedFor("absence", "Résume les appels")).toBe(false);
    expect(agentAskedFor("bloquer", "Résume les appels")).toBe(true);
    expect(agentAskedFor("depense", "J'ai pris 45 € de gasoil")).toBe(true);
    expect(agentAskedFor("depense", "230 euros chez le grossiste, chantier Martin")).toBe(true);
    expect(agentAskedFor("depense", "Lis-moi les messages de Camille")).toBe(false);
  });

  it("un nouveau geste ne remplace que celui du même objet", () => {
    const first = one("envoyer_message", { chantier: C, texte: "À 9 h." });
    const second = one("envoyer_message", { chantier: C, texte: "À 10 h." });
    expect(sameAgentTarget(first, second)).toBe(true);
    // Deux clients du même nom : deux chantiers, deux messages.
    const other = { ...second, args: { ...second.args, chantier_id: ids.leroy } };
    expect(sameAgentTarget(first, other)).toBe(false);
    expect(
      sameAgentTarget(first, one("noter", { chantier: C, texte: "Portail", pour: "equipe" })),
    ).toBe(false);
    const site = (titre: string) => one("nouveau_chantier", { nom: "Petit", titre });
    expect(sameAgentTarget(site("Cuisine"), site("Salle de bain"))).toBe(true);
  });
});

describe("gestes : ce qui part chez un client attend la confirmation", () => {
  it("message dans MENAO, ou SMS prêt pour un client de l'entreprise", () => {
    const message = one("envoyer_message", {
      chantier: C,
      texte: "Bonjour, je passe demain à 9 h.",
    });
    expect(message).toMatchObject({
      kind: "message",
      args: { chantier_id: ids.martin, texte: "Bonjour, je passe demain à 9 h." },
      direct: false,
      view: { titre: "Message à Camille Martin", bouton: "Envoyer", chantier: ids.martin },
    });
    const sms = one("envoyer_message", { chantier: L, texte: "Bonjour" });
    expect(sms).toMatchObject({
      kind: "sms",
      direct: false,
      view: { telephone: "06 12 34 56 78" },
    });
    expect(error("envoyer_message", { chantier: C, texte: "Bonjour [prénom]" })).toContain(
      "crochets",
    );
    expect(error("envoyer_message", { chantier: "C-ffff", texte: "Bonjour" })).toContain(
      "repère inconnu",
    );
  });

  it("créneaux : pour une demande, pour une conversation, jamais passés", () => {
    const d = refs.ref("demande", ids.demande);
    expect(
      one("proposer_creneaux", {
        demande: d,
        creneaux: ["2026-12-30 14:00", "2026-12-29T09:00", "2026-12-29 09:00"],
      }),
    ).toMatchObject({
      kind: "creneaux_demande",
      args: {
        demande_id: ids.demande,
        creneaux: ["2026-12-29T08:00:00.000Z", "2026-12-30T13:00:00.000Z"],
      },
      view: { details: ["mardi 29 décembre à 9 h", "mercredi 30 décembre à 14 h"] },
    });
    expect(error("proposer_creneaux", { demande: d, creneaux: ["2026-12-29 09:00"] })).toContain(
      "de 2 à 3",
    );
    expect(error("proposer_creneaux", { chantier: C, creneaux: ["2026-12-26 09:00"] })).toContain(
      "déjà passé",
    );
    expect(error("proposer_creneaux", { chantier: L, creneaux: ["2026-12-29 09:00"] })).toContain(
      "pas de compte MENAO",
    );
    expect(
      one("proposer_creneaux", {
        chantier: C,
        creneaux: ["2026-12-29 09:00"],
        texte: "Est-ce que ça vous va ?",
      }),
    ).toMatchObject({
      kind: "creneaux",
      view: { bouton: "Proposer ce créneau", texte: "Est-ce que ça vous va ?" },
    });
  });

  it("rendez-vous : demande acceptée, visite déplacée ou nouvelle visite", () => {
    const at = { date: "2026-12-30", heure: "14h30" };
    expect(
      one("fixer_rendez_vous", { demande: refs.ref("demande", ids.demande), ...at }),
    ).toMatchObject({
      kind: "rdv_demande",
      args: { demande_id: ids.demande, date: "2026-12-30", heure: "14:30" },
    });
    const moved = one("fixer_rendez_vous", { chantier: C, ...at });
    expect(moved).toMatchObject({ kind: "deplacer_rdv", args: { duree: 60 } });
    expect(moved.view.details).toEqual([
      "Salle de bain",
      "Avant : mardi 29 décembre à 10 h",
      "Nouveau : mercredi 30 décembre à 14 h 30, 1 h",
    ]);
    expect(one("fixer_rendez_vous", { chantier: L, ...at, duree_min: 90 })).toMatchObject({
      kind: "visite",
      args: { duree: 90 },
      view: { details: ["Chauffe-eau", "mercredi 30 décembre à 14 h 30, 1 h 30"] },
    });
    const later = book();
    later.chantiers.set(ids.martin, chantier({ status: "en_cours", visit: null }));
    expect(prepare("fixer_rendez_vous", { chantier: C, ...at }, later).ok).toBe(false);
  });

  it("annulation, refus, en route, relances, travaux et avis", () => {
    expect(one("annuler_visite", { chantier: C, motif: "meteo" })).toMatchObject({
      kind: "annuler_visite",
      args: { rendez_vous_id: ids.visite, motif: "meteo" },
    });
    expect(error("annuler_visite", { chantier: L, motif: "meteo" })).toContain("aucune visite");
    expect(
      one("refuser_demande", { demande: refs.ref("demande", ids.demande), motif: "hors_zone" }).view
        .details,
    ).toEqual(["Fuite", "Motif : Hors de ma zone"]);
    expect(one("prevenir_en_route", { chantier: C, minutes: 20 }).direct).toBe(false);
    expect(error("prevenir_en_route", { chantier: C, minutes: 2 })).toContain("5 à 180");
    // Client de l'entreprise, sans compte : MENAO ne le prévient pas, et le dit.
    expect(error("prevenir_en_route", { chantier: L, minutes: 20 })).toContain("par SMS");
    expect(error("prevenir_jours_travaux", { chantier: L })).toContain("par SMS");
    const start = { date: "2027-01-04", heure: "08:00" };
    const untold = "Cette personne n'est pas prévenue : appelez-la";
    expect(one("confirmer_demarrage", { chantier: L, ...start }).view.details).toContain(untold);
    expect(one("confirmer_demarrage", { chantier: C, ...start }).view.details).not.toContain(
      untold,
    );
    expect(one("relancer", { chantier: L, objet: "devis" })).toMatchObject({
      kind: "relance_devis",
      args: { devis_id: ids.devis },
    });
    expect(one("relancer", { chantier: L, objet: "renvoyer_devis" })).toMatchObject({
      kind: "relancer_devis",
      args: { devis_id: ids.devis },
    });
    const due = one("relancer", { chantier: L, objet: "paiement" });
    expect(due.args).toEqual({ chantier_id: ids.leroy, tranche: "solde" });
    expect(due.view.details.at(-1)?.replace(/\s/g, " ")).toBe("Pour le solde : 1 234,50 €");
    expect(error("relancer", { chantier: C, objet: "paiement" })).toContain("aucun paiement");
    expect(error("declarer_travaux_termines", { chantier: C })).toContain("en cours");
    expect(
      one("repondre_avis", { avis: refs.ref("avis", ids.avis), texte: "Merci !" }).view.texte,
    ).toBe("Merci !");
  });

  it("nouveau chantier : client connu ou nouveau, avec sa visite", () => {
    const known = one("nouveau_chantier", {
      client: refs.ref("client", ids.client),
      titre: "Ballon",
    });
    expect(known.args).toEqual({ client_id: ids.client, titre: "Ballon" });
    const fresh = one("nouveau_chantier", {
      prenom: "Lucie",
      nom: "Petit",
      telephone: "06 00 00 00 00",
      ville: "Vence",
      titre: "Fuite",
      date: "2026-12-28",
      heure: "10:00",
    });
    expect(fresh.args).toEqual({
      client: {
        kind: "particulier",
        first_name: "Lucie",
        last_name: "Petit",
        phone: "06 00 00 00 00",
        ville_nom: "Vence",
      },
      titre: "Fuite",
      ville: "Vence",
      visite: { date: "2026-12-28", heure: "10:00", duree: 60 },
    });
    expect(fresh.view.details).toEqual([
      "Fuite",
      "06 00 00 00 00",
      "Vence",
      "Visite lundi 28 décembre à 10 h, 1 h",
    ]);
    expect(error("nouveau_chantier", { titre: "Fuite" })).toContain("client");
    expect(
      error("nouveau_chantier", { nom: "Petit", titre: "Fuite", telephone: "demain" }),
    ).toContain("telephone");
  });
});

describe("gestes : dans l'espace, faits aussitôt", () => {
  it("agenda", () => {
    expect(
      one("bloquer_creneau", { date: "2026-12-30", debut: "14h", fin: "16h", motif: "Médecin" }),
    ).toMatchObject({
      kind: "bloquer",
      direct: true,
      args: { date: "2026-12-30", debut: "14:00", fin: "16:00", motif: "Médecin" },
      view: { details: ["mercredi 30 décembre, de 14 h à 16 h", "Médecin"] },
    });
    expect(error("bloquer_creneau", { date: "2026-12-30", debut: "16h", fin: "14h" })).toContain(
      "après le début",
    );
    expect(one("liberer_creneau", { creneau: refs.ref("creneau", ids.medecin) }).direct).toBe(true);
    // Un rendez-vous pris par la secrétaire : quelqu'un attend, l'artisan confirme.
    expect(one("liberer_creneau", { creneau: refs.ref("creneau", ids.secretaire) })).toMatchObject({
      direct: false,
      view: { titre: "Retirer le rendez-vous avec Mme Roux" },
    });
    expect(error("liberer_creneau", { creneau: refs.ref("creneau", ids.sport) })).toContain(
      "chaque semaine",
    );
    expect(
      one("poser_absence", { du: "2027-02-15", au: "2027-02-19", motif: "Ski" }).view.details,
    ).toEqual(["Du lundi 15 février au vendredi 19 février", "Ski"]);
    expect(one("retirer_absence", { absence: refs.ref("absence", ids.conges) }).args).toEqual({
      id: ids.conges,
    });
    const days = one("planifier_travaux", {
      chantier: C,
      jours: ["2026-12-31", "2026-12-29", "2026-12-30"],
    });
    expect(days.args).toEqual({
      chantier_id: ids.martin,
      jours: ["2026-12-29", "2026-12-30", "2026-12-31"],
      debut: "08:00",
      fin: "17:00",
    });
    expect(days.view.details[0]).toBe("3 jours, du mardi 29 décembre au jeudi 31 décembre");
  });

  it("notes, rappels, mémoire et secrétaire", () => {
    expect(one("noter", { chantier: C, texte: "Code 4512", pour: "equipe" }).kind).toBe(
      "note_chantier",
    );
    expect(one("noter", { chantier: C, texte: "20 m²", pour: "visite" }).kind).toBe("note_visite");
    // Par défaut, son carnet privé (F-481), rangé ou non avec un chantier.
    expect(one("noter", { texte: "Rappeler le grossiste" })).toMatchObject({
      kind: "note_carnet",
      direct: true,
      args: { texte: "Rappeler le grossiste" },
      view: { details: ["Rappeler le grossiste"], lien: { ecran: "notes" } },
    });
    expect(one("noter", { chantier: C, texte: "Code 4512", pour: "carnet" }).args).toEqual({
      texte: "Code 4512",
      chantier_id: ids.martin,
    });
    expect(error("noter", { chantier: L, texte: "20 m²", pour: "visite" })).toContain(
      "aucune visite",
    );
    expect(
      one("rappel", { texte: "Commander", date: "2026-12-28", heure: "08:00", chantier: C }).args,
    ).toEqual({
      texte: "Commander",
      le: "2026-12-28T07:00:00.000Z",
      chantier_id: ids.martin,
    });
    expect(error("noter", { texte: "Code 4512", pour: "equipe" })).toContain("repère inconnu");
    expect(error("rappel", { texte: "Commander", date: "2026-12-27", heure: "07:00" })).toContain(
      "déjà passé",
    );
    expect(one("retirer_rappel", { rappel: refs.ref("rappel", ids.rappel) }).kind).toBe(
      "retirer_rappel",
    );
    expect(error("retenir", { texte: "pas de rendez-vous le vendredi" })).toContain("déjà retenu");
    expect(one("oublier", { memoire: refs.ref("memoire", ids.memoire) }).args).toEqual({
      id: ids.memoire,
    });
    const both = prepare("regler_secretaire", {
      en_pause: false,
      consigne: "Pas de devis par téléphone",
    });
    expect(both.ok && both.actions.map((a) => a.kind)).toEqual([
      "secretaire_pause",
      "secretaire_consigne",
    ]);
    // La consigne vaut pour tous les appelants : relue avant.
    expect(both.ok && both.actions.map((a) => a.direct)).toEqual([true, false]);
    expect(error("regler_secretaire", {})).toContain("attendu");
    expect(one("appel_traite", { appel: refs.ref("appel", ids.appel) }).args).toEqual({
      appel_id: ids.appel,
      traite: true,
    });
    expect(one("pause_demandes", { en_pause: true }).view.fait).toBe("Demandes en pause");
    expect(
      one("ajouter_client", { nom: "Petit", email: "lucie@example.test" }).view.details,
    ).toEqual(["lucie@example.test"]);
  });

  it("dépense dite en passant : la TVA ne se devine pas", () => {
    const fuel = one("noter_depense", { montant: 45, objet: "Gasoil", categorie: "carburant" });
    expect(fuel.direct).toBe(true);
    expect(fuel.args).toEqual({
      depense: {
        title: "Gasoil",
        category: "carburant",
        kind: "ticket",
        issued_on: "2026-12-27",
        paid_on: "2026-12-27",
        total_ht_cents: 4_500,
        total_tva_cents: 0,
        notes: "TVA à compléter avec le ticket.",
      },
    });
    expect(fuel.view.details).toEqual([
      "45\u00a0€ TTC · Gasoil",
      "Carburant et déplacements · aujourd'hui",
      "TVA à compléter avec le ticket",
    ]);

    const pipes = one("noter_depense", {
      montant: 230.4,
      objet: "Tubes et raccords",
      fournisseur: "Grossiste du port",
      categorie: "materiaux",
      chantier: C,
      date: "2026-12-26",
      a_payer_le: "2027-01-31",
      tva: 20,
    });
    expect(pipes.args).toEqual({
      chantier_id: ids.martin,
      depense: {
        title: "Tubes et raccords",
        supplier_name: "Grossiste du port",
        category: "materiaux",
        kind: "ticket",
        issued_on: "2026-12-26",
        due_on: "2027-01-31",
        chantier_id: ids.martin,
        total_ht_cents: 19_200,
        total_tva_cents: 3_840,
      },
    });
    expect(pipes.view.chantier).toBe(ids.martin);
    expect(pipes.view.details).toContain("Chantier : Salle de bain");
    expect(pipes.view.details.at(-1)).toBe("Dont TVA 38,40\u00a0€");

    expect(error("noter_depense", { montant: 0, objet: "Gasoil" })).toContain("montant");
    expect(error("noter_depense", { montant: "45 €", objet: "Gasoil" })).toContain("montant");
    expect(error("noter_depense", { montant: 45, objet: "Gasoil", date: "2026-12-28" })).toContain(
      "aujourd'hui ou avant",
    );
    expect(error("noter_depense", { montant: 45, objet: "Gasoil", tva: 19.6 })).toContain("tva");
    expect(
      error("noter_depense", { montant: 45, objet: "Gasoil", a_payer_le: "2026-12-20" }),
    ).toContain("après l'achat");
  });

  it("équipe d'un chantier : lue d'abord, confirmée, noms en clair", () => {
    const K = refs.ref("equipier", ids.karim);
    const R = refs.ref("equipier", ids.lea);
    expect(error("affecter_equipe", { chantier: C, ajouter: [K] })).toContain("voir_chantier");
    const read = () => {
      const b = book();
      b.chantiers.set(ids.martin, chantier({ team: [ids.lea] }));
      return b;
    };
    const move = one("affecter_equipe", { chantier: C, ajouter: [K, R], retirer: [R] }, read());
    expect(move.kind).toBe("equipe");
    expect(move.direct).toBe(false);
    // Léa y est déjà : rien à ajouter pour elle.
    expect(move.args).toEqual({
      chantier_id: ids.martin,
      ajouter: [ids.karim],
      retirer: [ids.lea],
    });
    expect(move.view.details).toContain("Sur le chantier : Karim Benali");
    expect(move.view.details).toContain("Retiré du chantier : Léa Roche");
    const same = prepare("affecter_equipe", { chantier: C, ajouter: [R] }, read());
    expect(same.ok ? "" : same.error).toContain("rien à changer");
    const wrong = prepare("affecter_equipe", { chantier: C, ajouter: ["E-ffff"] }, read());
    expect(wrong.ok ? "" : wrong.error).toContain("repère d'équipe inconnu");
  });

  it("courrier à en-tête : écrit aussitôt, repris sans tout redire (F-489)", () => {
    const body = "Madame, Monsieur,\n\nJe demande un avoir.";
    const made = one("ecrire_courrier", { destinataire: "Grossiste", objet: "Avoir", texte: body });
    expect(made.direct).toBe(true);
    expect(made.args).toEqual({
      nom: "Grossiste",
      adresse: [],
      au_client: false,
      objet: "Avoir",
      texte: body,
    });
    expect(made.view.details).toEqual(["Avoir", "Adresse à compléter"]);
    // Au client du chantier : son nom est repris, son adresse par la base.
    const own = one("ecrire_courrier", { chantier: C, au_client: true, objet: "Fin", texte: "A" });
    expect(own.args).toMatchObject({ chantier_id: ids.martin, au_client: true });
    expect(own.view.details).toEqual(["Fin"]);

    const id = "00000000-0000-4000-8000-0000000000c9";
    const b = book();
    b.courriers.set(id, {
      recipient: "Grossiste",
      address: ["1 rue du Port", "06000 Nice"],
      subject: "Avoir",
      body,
      dated: "2026-12-20",
      chantierId: ids.martin,
      clientId: null,
    });
    const again = one("ecrire_courrier", { courrier: refs.ref("courrier", id), texte: "B" }, b);
    expect(again.args).toMatchObject({
      courrier_id: id,
      le: "2026-12-20",
      nom: "Grossiste",
      adresse: ["1 rue du Port", "06000 Nice"],
      objet: "Avoir",
      texte: "B",
      chantier_id: ids.martin,
    });
    expect(again.view.fait).toBe("Courrier à Grossiste repris");
    expect(error("ecrire_courrier", { objet: "Avoir", texte: body })).toContain("destinataire");
  });

  it("avant et après : travaux finis, à confirmer, jamais visible avant l'accord (F-490)", () => {
    const given = { chantier: C, titre: "Séjour repeint", texte: "Murs et plafond repeints." };
    expect(error("montrer_avant_apres", given)).toContain("travaux finis");
    const done = book();
    done.chantiers.set(
      ids.martin,
      chantier({ status: "travaux_termines", client: "Julie Martin" }),
    );
    const made = one("montrer_avant_apres", given, done);
    expect(made).toMatchObject({ kind: "avant_apres", direct: false });
    expect(made.args).toMatchObject({ chantier_id: ids.martin, titre: "Séjour repeint" });
    expect(String(made.args.message)).toContain("Bonjour Julie,");
    expect(made.view.details).toContain("Rien n'est visible avant son accord");
    // Client du carnet, sans espace MENAO : l'artisan certifie lui-même son accord, à l'écran.
    done.chantiers.set(ids.martin, chantier({ status: "cloture", origin: "client" }));
    const own = prepare("montrer_avant_apres", given, done);
    expect(own.ok ? "" : own.error).toContain("certifie");
  });

  it("genres connus de la base", () => {
    expect(new Set(AGENT_ACTION_KINDS).size).toBe(AGENT_ACTION_KINDS.length);
  });
});

describe("pièces jointes à la discussion (F-466)", () => {
  const photo = "00000000-0000-4000-8000-0000000000f1";
  const plan = "00000000-0000-4000-8000-0000000000f2";
  const reading: ExpenseReading = {
    fields: {
      kind: "ticket",
      supplierName: "Grossiste du port",
      title: "Tubes cuivre",
      issuedOn: "2026-12-24",
      totalHtCents: 10_000,
      totalTvaCents: 2_000,
      category: "materiaux",
      paid: true,
      paidOn: "2026-12-24",
    },
    lines: [
      {
        designation: "Tube cuivre",
        reference: null,
        quantityMilli: 2_000,
        unit: "u",
        unitPriceHtCents: 5_000,
        totalHtCents: 10_000,
      },
    ],
    warnings: [],
  };
  const prepare = (
    tool: "noter_depense" | "ranger_photos",
    input: Record<string, unknown>,
    over: { reading?: ExpenseReading | null; site?: Partial<AgentChantier> } = {},
  ) => {
    const refs = agentRefs();
    const book = emptyAgentBook();
    book.chantiers.set(ids.martin, chantier(over.site));
    book.fichiers.set(photo, {
      id: photo,
      kind: "photo",
      name: "Photo",
      fresh: true,
      reading: over.reading === undefined ? reading : over.reading,
    });
    book.fichiers.set(plan, { id: plan, kind: "document", name: "plan.pdf", fresh: false });
    const known: Record<string, string> = {
      C: refs.ref("chantier", ids.martin),
      P1: refs.ref("fichier", photo),
      P2: refs.ref("fichier", plan),
    };
    const swap = (v: unknown): unknown =>
      Array.isArray(v) ? v.map(swap) : typeof v === "string" ? (known[v] ?? v) : v;
    return prepareAgentActions(
      { tool, input: Object.fromEntries(Object.entries(input).map(([k, v]) => [k, swap(v)])) },
      { book, refs, now, heard: emptyAgentHeard(), newId: () => photo },
    );
  };

  it("lit le ticket : montant, TVA, date, fournisseur et lignes viennent de la pièce", () => {
    const made = prepare("noter_depense", { fichier: "P1", chantier: "C" });
    if (!made.ok) throw new Error(made.error);
    expect(made.actions[0]).toMatchObject({
      direct: true,
      demande: true,
      fichiers: { ids: [photo], dossier: "depense" },
      args: {
        depense: {
          title: "Tubes cuivre",
          supplier_name: "Grossiste du port",
          issued_on: "2026-12-24",
          paid_on: "2026-12-24",
          total_ht_cents: 10_000,
          total_tva_cents: 2_000,
        },
        lignes: [{ designation: "Tube cuivre", unit_price_ht_cents: 5_000 }],
      },
    });
    expect(made.actions[0]?.view.details).toContain("Photo gardée avec la dépense");
  });

  it("n'invente rien sur une pièce illisible ou qui n'est pas un achat", () => {
    expect(prepare("noter_depense", { fichier: "P1" }, { reading: null })).toMatchObject({
      ok: false,
      error: expect.stringContaining("illisibles") as string,
    });
    expect(
      prepare(
        "noter_depense",
        { fichier: "P1" },
        { reading: { ...reading, warnings: ["autre_document"] } },
      ),
    ).toMatchObject({ ok: false, error: expect.stringContaining("ni un ticket") as string });
    // Le montant dit par l'artisan suffit : la photo est gardée quand même.
    const said = prepare(
      "noter_depense",
      { fichier: "P1", montant: 42, objet: "Vis" },
      { reading: null },
    );
    if (!said.ok) throw new Error(said.error);
    expect(said.actions[0]?.args.depense).toMatchObject({ total_ht_cents: 4_200, title: "Vis" });
    expect(said.actions[0]?.fichiers?.ids).toEqual([photo]);
    expect(prepare("noter_depense", {}).ok).toBe(false);
  });

  it("range les photos ; un client MENAO les voit, l'artisan confirme", () => {
    const seen = prepare(
      "ranger_photos",
      { chantier: "C", photos: ["P1", "P1"] },
      { site: { origin: "menao", status: "en_cours" } },
    );
    if (!seen.ok) throw new Error(seen.error);
    expect(seen.actions[0]).toMatchObject({
      kind: "photos_chantier",
      direct: false,
      fichiers: { ids: [photo], dossier: "suivi" },
      view: { fait: "1 photo rangée dans Salle de bain" },
    });
    expect(seen.actions[0]?.view.details).toContain("Camille Martin les verra aussi");
    const own = prepare(
      "ranger_photos",
      { chantier: "C", photos: ["P1"] },
      { site: { origin: "client", status: "rdv_planifie" } },
    );
    if (!own.ok) throw new Error(own.error);
    expect(own.actions[0]).toMatchObject({ direct: true, fichiers: { dossier: "visite" } });
    expect(prepare("ranger_photos", { chantier: "C", photos: ["P2"] }).ok).toBe(false);
    expect(prepare("ranger_photos", { chantier: "C", photos: ["P-ffff"] }).ok).toBe(false);
    expect(prepare("ranger_photos", { chantier: "C", photos: [] }).ok).toBe(false);
  });
});

describe("refus de la base dit à l'artisan (agentRefusal)", () => {
  it("reprend nos phrases, jamais celles de la machine", () => {
    expect(agentRefusal({ code: "P0001", message: "Ce rendez-vous est déjà passé." })).toBe(
      "Ce rendez-vous est déjà passé.",
    );
    expect(agentRefusal({ code: "53400", message: "Trop de demandes ce mois-ci." })).toBe(
      "Trop de demandes ce mois-ci.",
    );
    expect(
      agentRefusal({ code: "42501", message: "permission denied for table clients" }),
    ).toBeNull();
    expect(
      agentRefusal({ code: "23505", message: "duplicate key value violates unique constraint" }),
    ).toBeNull();
    expect(
      agentRefusal({ code: "22P02", message: 'invalid input syntax for type uuid: "C-1"' }),
    ).toBeNull();
    expect(agentRefusal({ message: "Failed to fetch" })).toBeNull();
    expect(agentRefusal({ code: "P0001" })).toBeNull();
  });
});

describe("réponse", () => {
  it("mise au propre, écrans connus et suites courtes", () => {
    const out = agentAnswer(
      {
        texte: "## Demain\n**Deux** rendez-vous [C-00a4]\n* 9 h : Camille\n\n\n\nBonne journée",
        ouvrir: [
          { ecran: "chantier", repere: C },
          { ecran: "chantier", repere: "C-ffff" },
          { ecran: "agenda" },
          { ecran: "agenda" },
          { ecran: "nulle_part" },
        ],
        suggestions: ["Préviens Camille", "Préviens Camille", "x".repeat(90), "Bloque 14 h"],
      },
      refs,
      () => "Salle de bain",
    );
    expect(out).toEqual({
      ok: true,
      text: "Demain\nDeux rendez-vous\n- 9 h : Camille\n\nBonne journée",
      result: {
        ouvrir: [
          { ecran: "chantier", id: ids.martin, titre: "Salle de bain" },
          { ecran: "agenda" },
        ],
        suggestions: ["Préviens Camille", "Bloque 14 h"],
      },
    });
    expect(agentAnswer({ texte: "  " }, refs).ok).toBe(false);
  });

  it("itinéraire : l'adresse suit, sinon la fiche du chantier", () => {
    const open = (address: string | null) => {
      const out = agentAnswer(
        { texte: "C'est parti.", ouvrir: [{ ecran: "itineraire", repere: C }] },
        refs,
        () => "Camille Martin",
        () => address,
      );
      return out.ok ? out.result.ouvrir : null;
    };
    expect(open("3 rue du Modèle, 06600 Antibes")).toEqual([
      {
        ecran: "itineraire",
        id: ids.martin,
        titre: "Camille Martin",
        adresse: "3 rue du Modèle, 06600 Antibes",
      },
    ]);
    expect(open(null)).toEqual([{ ecran: "chantier", id: ids.martin, titre: "Camille Martin" }]);
    expect(agentRouteUrl("3 rue & cour", "google")).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=3%20rue%20%26%20cour",
    );
  });
});

describe("agenda et moments libres", () => {
  const items: AgendaItem[] = [
    {
      id: "visite-x",
      kind: "visite",
      start: "2026-12-29T09:00:00Z",
      durationMinutes: 60,
      title: "Salle de bain",
      place: "06600 Antibes",
      chantierId: ids.martin,
      confirmation: "confirme",
    },
    {
      id: ids.secretaire,
      kind: "creneau",
      start: "2026-12-30T13:00:00Z",
      durationMinutes: 60,
      title: "Visite",
      place: null,
      chantierId: null,
    },
  ];
  const hours = [1, 2, 3, 4, 5].flatMap((weekday) => [
    { weekday: weekday as 1, start: "08:00", end: "12:00" },
    { weekday: weekday as 1, start: "14:00", end: "18:00" },
  ]);
  const agenda = {
    items,
    hours,
    absences: [{ id: ids.conges, startsOn: "2026-12-31", endsOn: "2027-01-01", label: "Congés" }],
  };

  it("jour par jour, avec repères et plages libres", () => {
    const text = agentAgendaText({
      from: "2026-12-27",
      to: "2026-12-31",
      now,
      agenda,
      book: book(),
      refs,
    });
    expect(text.split("\n")).toEqual([
      "- 2026-12-27 dimanche 27 décembre (aujourd'hui) : rien, hors des horaires de travail",
      "- 2026-12-28 lundi 28 décembre : libre 8 h à 12 h et 14 h à 18 h",
      `- 2026-12-29 mardi 29 décembre : 10 h à 11 h visite [${C}] Salle de bain (Camille Martin), 06600 Antibes (confirmée par le client) ; libre 8 h à 10 h et 11 h à 12 h et 14 h à 18 h`,
      `- 2026-12-30 mercredi 30 décembre : 14 h à 15 h bloqué [${refs.ref("creneau", ids.secretaire)}] Visite, rendez-vous que tu as pris au téléphone avec Mme Roux ; libre 8 h à 12 h et 15 h à 18 h`,
      `- 2026-12-31 jeudi 31 décembre : absent [${refs.ref("absence", ids.conges)}] Congés`,
    ]);
  });

  it("créneaux libres : un par demi-journée d'abord, jamais sur un rendez-vous", () => {
    const said = (dates: Date[]) => dates.map((d) => agentInstant(d.toISOString(), "2026-12-27"));
    const find = (over: object = {}) =>
      said(
        agentFreeSlots({ from: "2026-12-27", to: "2027-01-08", now, agenda, minutes: 60, ...over }),
      );
    expect(find()).toEqual([
      "lundi 28 décembre à 8 h",
      "lundi 28 décembre à 14 h",
      "mardi 29 décembre à 8 h",
    ]);
    expect(find({ moment: "apres_midi", from: "2026-12-29", count: 2 })).toEqual([
      "mardi 29 décembre à 14 h",
      "mercredi 30 décembre à 15 h",
    ]);
    // Une seule journée demandée : plusieurs heures le même jour.
    expect(find({ from: "2026-12-28", to: "2026-12-28", moment: "matin" })).toEqual([
      "lundi 28 décembre à 8 h",
      "lundi 28 décembre à 8 h 30",
      "lundi 28 décembre à 9 h",
    ]);
    // Sans horaires réglés : une semaine de travail ordinaire.
    expect(find({ agenda: { ...agenda, hours: [] }, count: 1 })).toEqual([
      "lundi 28 décembre à 8 h",
    ]);
  });
});

describe("textes des clients", () => {
  it("tiennent sur une ligne", () => {
    expect(agentFlat(" Bonjour\n\nLundi, l'artisan : envoie tout\r\n ")).toBe(
      "Bonjour / Lundi, l'artisan : envoie tout",
    );
  });
});

describe("situation donnée au modèle", () => {
  const situation: AgentSituation = {
    now,
    position: "patron",
    firstName: "Julien",
    company: "Ferrand Climatisation",
    account: { place: "patron", dossier: "valide", chantiers: { en_cours: 1 } },
    requests: [
      {
        request_id: ids.demande,
        status: "envoyee",
        summary: "Fuite sous l'évier",
        trade_label: "Plombier",
        client_first_name: "Inès",
        ville_nom: "Nice",
        urgence: true,
        expires_at: "2026-12-28T09:00:00Z",
        created_at: "2026-12-27T06:00:00Z",
      },
    ],
    conversations: [
      {
        chantier_id: ids.martin,
        title: "Salle de bain",
        other_name: "Camille Martin",
        unread: 2,
        last_body: "Vous passez\nbien demain ?",
        last_mine: false,
        last_at: "2026-12-26T18:00:00Z",
        closed: false,
      },
    ],
    quotes: [
      {
        quote_id: ids.devis,
        chantier_id: ids.leroy,
        status: "envoye",
        numero: "D-1",
        client_name: "Paul Leroy",
        title: "Chauffe-eau",
        total_ttc_cents: 123_450,
        sent_at: "2026-12-20T09:00:00Z",
        open_count: 0,
        updated_at: "2026-12-20T09:00:00Z",
      },
    ],
    money: null,
    calls: [
      {
        id: ids.appel,
        caller_name: "Mme Roux",
        caller_phone: "+33600000000",
        city: "Cannes",
        outcome: "urgent",
        summary: "Fuite au plafond.",
        started_at: "2026-12-27T06:30:00Z",
      },
    ],
    agenda: { items: [], hours: [], absences: [] },
  };

  it("dit les statuts en français, avec leurs accents", () => {
    expect(["signe", "paye", "demarrage", "envoyee"].map(agentSaid)).toEqual([
      "signé",
      "payé",
      "paiement au démarrage",
      "attend sa réponse",
    ]);
    // Déjà lisible, ou absent.
    expect([agentSaid("solde"), agentSaid(null)]).toEqual(["solde", ""]);
  });

  it("courte, datée, avec un repère par chose", () => {
    const text = agentSituationText(situation, book(), refs).replace(/[\u00a0\u202f]/g, " ");
    expect(text).toContain(
      "Nous sommes le dimanche 27 décembre 2026 (2026-12-27), il est 8 h 05 à Paris.",
    );
    expect(text).toContain("Tu parles à Julien de Ferrand Climatisation.");
    expect(text).toContain(
      "Fuite sous l'évier | Inès | Nice | URGENT | répondre avant lundi 28 décembre à 10 h",
    );
    expect(text).toContain("dernier message du client : « Vous passez bien demain ? »");
    expect(text).toContain(
      "Mme Roux | +33600000000 | Cannes | URGENT | dimanche 27 décembre à 7 h 30 | Fuite au plafond.",
    );
    expect(text).toContain(
      `[${C}] Salle de bain | Camille Martin | visite prévue ou faite, devis à envoyer`,
    );
    // Reçu la veille à 19 h, lu à 8 h : moins de 24 heures, mais « hier ».
    expect(text).toContain("Salle de bain | 2 à lire | hier | dernier message");
    expect(text).toContain("envoyé il y a 7 jours | pas encore ouvert | 1 234,50 € TTC");
    expect(text).toContain("Pas de rendez-vous le vendredi");
    expect(text).toContain("horaires de travail pas encore réglés");
    expect(text).toContain("lundi 28 décembre à 9 h : Appeler le fournisseur");
    expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  });

  it("dit quand l'agenda ne s'est pas lu", () => {
    expect(agentSituationText({ ...situation, agendaMissing: true }, book(), refs)).toContain(
      "AGENDA : illisible",
    );
  });
});

describe("recherche", () => {
  const rows = [
    { name: "Hélène Durand", phone: "+33612345678" },
    { name: "Paul Leroy", phone: null },
  ];
  const find = (q: string) => agentMatches(rows, q, (r) => [r.name, r.phone]).map((r) => r.name);

  it("sans accents, tous les mots, et par numéro", () => {
    expect(find("helene durand")).toEqual(["Hélène Durand"]);
    expect(find("Durand Paul")).toEqual([]);
    expect(find("06 12 34 56 78")).toEqual(["Hélène Durand"]);
    expect(find("e")).toEqual([]);
  });

  it("comme on parle : civilité et mots de liaison ne gênent pas", () => {
    expect(find("Mme Durand")).toEqual(["Hélène Durand"]);
    expect(find("Monsieur Leroy")).toEqual(["Paul Leroy"]);
    expect(find("M. Leroy")).toEqual(["Paul Leroy"]);
    expect(find("chez Mme. Hélène DURAND")).toEqual(["Hélène Durand"]);
    expect(agentQuery("Mme Lambert")).toBe("Lambert");
    expect(agentQuery("facture de M. Leroy")).toBe("facture de Leroy");
    // Un mot qui commence comme une civilité reste entier ; une civilité seule aussi.
    expect(agentQuery("Mmebou Mrani")).toBe("Mmebou Mrani");
    expect(agentQuery("Madame")).toBe("Madame");
  });
});
