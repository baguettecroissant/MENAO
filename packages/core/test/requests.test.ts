import { Constants } from "@menao/db";
import { describe, expect, it } from "vitest";
import {
  ARTISAN_CANCEL_REASONS,
  cancelReport,
  directRequest,
  inboxGroups,
  isNewRequest,
  CLIENT_CANCEL_REASONS,
  joinNames,
  MAX_ARTISANS_PER_REQUEST,
  REFUSAL_REASONS,
  REQUEST_RESPONSE_HOURS,
  RESPONSE_TIME_MIN_RESPONSES,
  RESPONSE_TIME_WINDOW_DAYS,
  FAST_RESPONSE_MINUTES,
  remainingSlots,
  requestDeadline,
  respondsFast,
  timeLeft,
  responseBand,
  matchRequests,
} from "../src/requests";

describe("demandes de chantier (F-11, F-17)", () => {
  it("paramètres validés : 3 artisans, 72 h (décision du 22 octobre 2026)", () => {
    expect(MAX_ARTISANS_PER_REQUEST).toBe(3);
    expect(REQUEST_RESPONSE_HOURS).toBe(72);
    expect(REFUSAL_REASONS).toEqual([
      "planning_complet",
      "hors_expertise",
      "hors_zone",
      "autre",
      "trop_petit",
      "trop_gros",
    ]);
  });

  it("places restantes : les demandes refusées ou expirées libèrent une place", () => {
    expect(remainingSlots(["envoyee", "acceptee"])).toBe(1);
    expect(remainingSlots(["refusee", "expiree", "annulee"])).toBe(3);
    expect(remainingSlots(["envoyee", "envoyee", "acceptee", "envoyee"])).toBe(0);
    // Demande en vérification (ADR 0157) : elle occupe une place.
    expect(remainingSlots(["a_verifier", "refusee"])).toBe(2);
  });

  it("demande directe : l'artisan choisi par le client reçoit seul la demande (ADR 0198)", () => {
    // Aucun artisan choisi : liste habituelle.
    expect(directRequest(null)).toBeNull();
    // Artisan de la fiche ou « Redemander un devis » qui convient : à lui seul.
    expect(directRequest({ matches: true, status: null })).toBe("a_envoyer");
    // Métier, zone ou disponibilité qui ne conviennent pas : liste habituelle.
    expect(directRequest({ matches: false, status: null })).toBeNull();
    // Demande en attente, acceptée ou en vérification (ADR 0157) : toujours à lui seul.
    for (const status of ["envoyee", "acceptee", "a_verifier"] as const) {
      expect(directRequest({ matches: true, status })).toBe("envoyee");
      expect(directRequest({ matches: false, status })).toBe("envoyee");
    }
    // Refus, 72 h écoulées ou annulation : les autres artisans sont proposés.
    for (const status of ["refusee", "expiree", "annulee"] as const) {
      expect(directRequest({ matches: true, status })).toBeNull();
    }
  });

  it("échéance de réponse et temps restant", () => {
    const sent = new Date("2026-10-09T10:00:00Z");
    const deadline = requestDeadline(sent);
    expect(deadline.toISOString()).toBe("2026-10-12T10:00:00.000Z");
    expect(timeLeft(deadline, new Date("2026-10-10T09:30:00Z"))).toEqual({
      hours: 48,
      minutes: 30,
    });
    expect(timeLeft(deadline, new Date("2026-10-12T12:00:00Z"))).toBeNull();
  });
});

describe("demandes à traiter par l'artisan (compteur du menu)", () => {
  it("compte les demandes envoyées et encore ouvertes", async () => {
    const { requestsAwaitingAnswer } = await import("../src/requests");
    const now = new Date("2026-10-11T12:00:00Z");
    const rows = [
      { status: "envoyee", expires_at: "2026-10-12T12:00:00Z" },
      { status: "envoyee", expires_at: "2026-10-11T11:59:00Z" },
      { status: "acceptee", expires_at: "2026-10-12T12:00:00Z" },
      { status: "refusee", expires_at: "2026-10-12T12:00:00Z" },
    ];
    expect(requestsAwaitingAnswer(rows, now)).toEqual([rows[0]]);
    expect(requestsAwaitingAnswer([], now)).toEqual([]);
  });
});

describe("temps de réponse moyen (F-10)", () => {
  it("publié à partir de 3 réponses sur 180 jours (même règle en base)", () => {
    expect(RESPONSE_TIME_MIN_RESPONSES).toBe(3);
    expect(RESPONSE_TIME_WINDOW_DAYS).toBe(180);
  });

  it("badge « moins de 2 h » : sous 120 minutes de moyenne, sinon rien (ADR 0160)", () => {
    expect(FAST_RESPONSE_MINUTES).toBe(120);
    expect(respondsFast(0)).toBe(true);
    expect(respondsFast(119)).toBe(true);
    expect(respondsFast(120)).toBe(false);
    expect(respondsFast(24 * 60)).toBe(false);
    // Moins de 3 réponses : temps non publié, pas de badge.
    expect(respondsFast(null)).toBe(false);
  });
});

describe("annulation par le client (F-11, F-12)", () => {
  it("motifs proposés, alignés sur la base", () => {
    expect(CLIENT_CANCEL_REASONS).toEqual([
      "plus_besoin",
      "autre_artisan",
      "delai",
      "budget",
      "autre",
    ]);
    expect([...Constants.public.Enums.client_cancel_reason]).toEqual([...CLIENT_CANCEL_REASONS]);
  });
});

describe("joinNames", () => {
  it("assemble les prénoms à la française", () => {
    expect(joinNames([])).toBe("");
    expect(joinNames(["Noé"])).toBe("Noé");
    expect(joinNames(["Noé", "Inès"])).toBe("Noé et Inès");
    expect(joinNames(["Noé", "Inès", "Lou"])).toBe("Noé, Inès et Lou");
  });
});

describe("onglet « Demandes » (ADR 0130)", () => {
  it("à traiter d'abord, l'échéance la plus proche en tête ; puis les autres dans leur ordre", () => {
    const now = new Date("2026-10-18T08:00:00Z");
    const rows = [
      { id: "acceptee", status: "acceptee", expires_at: "2026-10-17T08:00:00Z" },
      { id: "loin", status: "envoyee", expires_at: "2026-10-19T20:00:00Z" },
      { id: "expiree", status: "envoyee", expires_at: "2026-10-18T07:00:00Z" },
      { id: "proche", status: "envoyee", expires_at: "2026-10-18T12:00:00Z" },
      { id: "refusee", status: "refusee", expires_at: "2026-10-19T08:00:00Z" },
    ];
    const { open, done } = inboxGroups(rows, now);
    expect(open.map((r) => r.id)).toEqual(["proche", "loin"]);
    expect(done.map((r) => r.id)).toEqual(["acceptee", "expiree", "refusee"]);
  });
});

describe("annulation par l'artisan : signalement (ADR 0145)", () => {
  it("motifs proposés, « autre » en dernier", () => {
    expect(ARTISAN_CANCEL_REASONS).toEqual([
      "client_injoignable",
      "client_absent",
      "fausse_demande",
      "autre",
    ]);
  });

  it("seuls les trois premiers sont des signalements, comme en base", () => {
    expect(cancelReport("autre")).toBeNull();
    expect(cancelReport("client_absent")).toBe("client_absent");
    expect(ARTISAN_CANCEL_REASONS.filter((r) => cancelReport(r) !== null)).toEqual(
      Constants.public.Enums.artisan_report_kind,
    );
  });
});

describe("délai de réponse habituel communiqué au particulier (ADR 0221)", () => {
  it("tranche seulement avec assez d'historique et une réponse en moins d'une journée", () => {
    expect(responseBand(null, 10)).toBeNull();
    expect(responseBand(30, 2)).toBeNull();
    expect(responseBand(30, 3)).toBe("deux_heures");
    expect(responseBand(119, 5)).toBe("deux_heures");
    expect(responseBand(120, 5)).toBe("six_heures");
    expect(responseBand(359, 5)).toBe("six_heures");
    expect(responseBand(360, 5)).toBe("journee");
    expect(responseBand(1439, 5)).toBe("journee");
    expect(responseBand(1440, 5)).toBeNull();
  });
});

describe("demande nouvelle (liste des demandes, lot 101)", () => {
  const now = new Date("2026-12-07T12:00:00Z");
  it("est nouvelle pendant les 24 heures qui suivent son arrivée", () => {
    expect(isNewRequest("2026-12-07T07:00:00Z", now)).toBe(true);
    expect(isNewRequest("2026-12-06T12:00:01Z", now)).toBe(true);
    expect(isNewRequest("2026-12-06T12:00:00Z", now)).toBe(false);
  });
  it("ne l'est pas avec une date illisible", () => {
    expect(isNewRequest("x", now)).toBe(false);
  });
});

describe("recherche dans les demandes déjà traitées (F-491)", () => {
  const row = (client: string, summary: string, city: string) => ({
    summary,
    trade_label: "Plomberie",
    client_first_name: client,
    code_postal: "06000",
    ville_nom: city,
  });
  const rows = [
    row("Élise", "Remplacer un chauffe-eau", "Nice"),
    row("Karim", "Fuite sous l'évier", "Antibes"),
  ];

  it("cherche chaque mot, sans accents ni majuscules", () => {
    expect(matchRequests(rows, "elise nice")).toEqual([rows[0]]);
    expect(matchRequests(rows, "PLOMBERIE evier")).toEqual([rows[1]]);
    expect(matchRequests(rows, "elise antibes")).toEqual([]);
  });

  it("rend tout sans recherche", () => {
    expect(matchRequests(rows, "  ")).toEqual(rows);
  });
});
