import { describe, expect, it } from "vitest";
import {
  SECRETARY_GREETING_MAX,
  SECRETARY_SMS_MAX,
  artisanOpening,
  closedUntilSpoken,
  defaultSecretaryGreeting,
  isFrenchMobile,
  parseSecretaryRelay,
  SECRETARY_CALLER_SMS_NOTE,
  secretaryCallerSms,
  secretaryReminderSms,
  secretaryGreeting,
  secretaryGreetingWhenClosed,
  secretarySavedResult,
  secretaryUrgentResult,
  spokenCompanyName,
  spokenSymbols,
  secretaryGreetingNoted,
  secretaryInstructions,
  secretaryGreetingToSave,
  secretaryNight,
  secretaryPlace,
  smsAlphabet,
  secretaryTransferBrief,
  secretaryUrgentDestination,
  secretaryUrgentSms,
  type ArtisanHours,
} from "../src";

// Lundi au vendredi, 8 h - 12 h et 13 h 30 - 17 h 30 (heure de Paris).
const HOURS: ArtisanHours[] = [1, 2, 3, 4, 5].flatMap((weekday) => [
  { weekday, start: "08:00", end: "12:00" },
  { weekday, start: "13:30", end: "17:30" },
]);

describe("phrase d'accueil de la secrétaire (F-277, ADR 0473)", () => {
  it("phrase par défaut : entreprise et prénom de la voix", () => {
    expect(defaultSecretaryGreeting("Plomberie Ludovic", "Claire")).toBe(
      "Plomberie Ludovic, bonjour ! Ici Claire. Que puis-je faire pour vous ?",
    );
    expect(defaultSecretaryGreeting("  ", "Marcel")).toBe(
      "Bonjour ! Ici Marcel. Que puis-je faire pour vous ?",
    );
  });

  it("phrase choisie par l'artisan, nettoyée ; vide : la phrase par défaut", () => {
    expect(secretaryGreeting("  Bonjour,\n  ici Lucie de chez Paul.  ", "Paul", "Lucie")).toBe(
      "Bonjour, ici Lucie de chez Paul.",
    );
    expect(secretaryGreeting(null, "Paul", "Lucie")).toBe(
      "Paul, bonjour ! Ici Lucie. Que puis-je faire pour vous ?",
    );
    expect(secretaryGreeting("   ", "Paul", "Lucie")).toBe(
      "Paul, bonjour ! Ici Lucie. Que puis-je faire pour vous ?",
    );
    expect(secretaryGreeting("a".repeat(300), "Paul", "Lucie")).toHaveLength(
      SECRETARY_GREETING_MAX,
    );
  });

  it("à l'enregistrement : la phrase par défaut n'est pas gardée (elle suit le nom et la voix)", () => {
    expect(
      secretaryGreetingToSave(
        "Plomberie Ludovic, bonjour !  Ici Claire. Que puis-je faire pour vous ?",
        "Plomberie Ludovic",
        "Claire",
      ),
    ).toBeNull();
    expect(secretaryGreetingToSave("", "Plomberie Ludovic", "Claire")).toBeNull();
    expect(secretaryGreetingToSave(" Allô, ici Claire ! ", "Plomberie Ludovic", "Claire")).toBe(
      "Allô, ici Claire !",
    );
  });
});

describe("ouvert ou fermé, en heure de Paris (F-277)", () => {
  // Vendredi 11 décembre 2026 (heure d'hiver : Paris = UTC + 1).
  it("pendant les horaires : ouvert", () => {
    const now = new Date("2026-12-11T09:00:00Z"); // 10 h
    expect(artisanOpening({ hours: HOURS, absences: [], now })).toEqual({
      open: true,
      next: null,
    });
  });

  it("pause de midi : fermé jusqu'à la reprise du jour", () => {
    const now = new Date("2026-12-11T11:30:00Z"); // 12 h 30
    const opening = artisanOpening({ hours: HOURS, absences: [], now });
    expect(opening.open).toBe(false);
    expect(opening.next?.toISOString()).toBe("2026-12-11T12:30:00.000Z");
    expect(closedUntilSpoken(opening.next, now)).toBe("fermé jusqu'à treize heures trente");
  });

  it("le soir : demain ; le vendredi soir : lundi", () => {
    const thursday = new Date("2026-12-10T19:00:00Z"); // jeudi 20 h
    const t = artisanOpening({ hours: HOURS, absences: [], now: thursday });
    expect(t.next?.toISOString()).toBe("2026-12-11T07:00:00.000Z");
    expect(closedUntilSpoken(t.next, thursday)).toBe("fermé jusqu'à demain huit heures");

    const friday = new Date("2026-12-11T18:00:00Z"); // vendredi 19 h
    const f = artisanOpening({ hours: HOURS, absences: [], now: friday });
    expect(f.open).toBe(false);
    expect(f.next?.toISOString()).toBe("2026-12-14T07:00:00.000Z");
    expect(closedUntilSpoken(f.next, friday)).toBe("fermé jusqu'à lundi huit heures");
  });

  it("congés : fermé toute la journée, réouverture après les congés (date complète)", () => {
    const absences = [{ startsOn: "2026-12-11", endsOn: "2026-12-18" }];
    const now = new Date("2026-12-11T09:00:00Z"); // vendredi 10 h, en congés
    const opening = artisanOpening({ hours: HOURS, absences, now });
    expect(opening.open).toBe(false);
    expect(opening.next?.toISOString()).toBe("2026-12-21T07:00:00.000Z");
    expect(closedUntilSpoken(opening.next, now)).toBe(
      "fermé jusqu'au lundi vingt et un décembre à huit heures",
    );
  });

  it("sans horaires : rien n'est annoncé (considéré ouvert)", () => {
    const now = new Date("2026-12-11T22:00:00Z");
    expect(artisanOpening({ hours: [], absences: [], now })).toEqual({ open: true, next: null });
  });

  it("aucune ouverture prévue : fermé pour le moment", () => {
    const now = new Date("2026-12-11T18:00:00Z");
    const absences = [{ startsOn: "2026-12-01", endsOn: "2027-03-31" }];
    const opening = artisanOpening({ hours: HOURS, absences, now });
    expect(opening).toEqual({ open: false, next: null });
    expect(closedUntilSpoken(opening.next, now)).toBe("fermé pour le moment");
  });

  it("midi et une heure dits correctement", () => {
    const now = new Date("2026-12-11T05:00:00Z"); // vendredi 6 h
    expect(closedUntilSpoken(new Date("2026-12-11T11:00:00Z"), now)).toBe("fermé jusqu'à midi");
    expect(closedUntilSpoken(new Date("2026-12-12T00:00:00Z"), now)).toBe(
      "fermé jusqu'à demain une heure",
    );
  });
});

describe("urgences : où transférer (F-277)", () => {
  const base = {
    enabled: true,
    urgentPhone: null,
    forwardLine: "+33493000001",
    forwardMode: "sans_reponse" as const,
    caller: "+33611111111",
  };

  it("par défaut : la ligne de l'artisan ; sinon le portable choisi", () => {
    expect(secretaryUrgentDestination(base)).toBe("+33493000001");
    expect(secretaryUrgentDestination({ ...base, urgentPhone: "+33622222222" })).toBe(
      "+33622222222",
    );
  });

  it("aucun transfert : réglage coupé, aucun numéro, l'appelant lui-même", () => {
    expect(secretaryUrgentDestination({ ...base, enabled: false })).toBeNull();
    expect(secretaryUrgentDestination({ ...base, forwardLine: null })).toBeNull();
    expect(secretaryUrgentDestination({ ...base, caller: "+33493000001" })).toBeNull();
  });

  it("ligne renvoyée en permanence : la rappeler reviendrait aussitôt à la secrétaire", () => {
    expect(secretaryUrgentDestination({ ...base, forwardMode: "toujours" })).toBeNull();
    expect(
      secretaryUrgentDestination({
        ...base,
        forwardMode: "toujours",
        urgentPhone: "+33622222222",
      }),
    ).toBe("+33622222222");
  });
});

describe("lieu d'une visite (F-423)", () => {
  it("adresse et commune, sans la répéter ; la commune seule ; rien", () => {
    expect(secretaryPlace(" 12 rue de la Paix ", "Nice")).toBe("12 rue de la Paix, Nice");
    expect(secretaryPlace("12 rue de la Paix, NICE", "Nice")).toBe("12 rue de la Paix, NICE");
    expect(secretaryPlace(null, "Nice")).toBe("Nice");
    expect(secretaryPlace("12 rue de la Paix", null)).toBe("12 rue de la Paix");
    expect(secretaryPlace(null, undefined)).toBeNull();
    expect(secretaryPlace("a".repeat(200), "Nice")).toHaveLength(120);
  });
});

describe("urgence la nuit : prévenir sans faire sonner (F-423)", () => {
  it("de 22 h à 7 h, heure de Paris, été comme hiver", () => {
    expect(secretaryNight(new Date("2026-12-11T20:59:00Z"))).toBe(false); // 21 h 59
    expect(secretaryNight(new Date("2026-12-11T21:00:00Z"))).toBe(true); // 22 h
    expect(secretaryNight(new Date("2026-12-12T05:59:00Z"))).toBe(true); // 6 h 59
    expect(secretaryNight(new Date("2026-12-12T06:00:00Z"))).toBe(false); // 7 h
    expect(secretaryNight(new Date("2027-07-01T20:30:00Z"))).toBe(true); // 22 h 30 l'été
    expect(secretaryNight(new Date("2027-07-01T05:00:00Z"))).toBe(false); // 7 h l'été
  });

  it("pas de transfert la nuit, sauf si l'artisan le demande", () => {
    const base = {
      enabled: true,
      urgentPhone: "+33622222222",
      forwardLine: null,
      forwardMode: null,
      caller: null,
    };
    expect(secretaryUrgentDestination({ ...base, night: true })).toBeNull();
    expect(secretaryUrgentDestination({ ...base, night: true, atNight: true })).toBe(
      "+33622222222",
    );
    expect(secretaryUrgentDestination({ ...base, night: false })).toBe("+33622222222");
  });
});

describe("première phrase : l'échange est noté par écrit (F-423)", () => {
  it("dite avant la question, par défaut comme avec une phrase personnelle", () => {
    expect(
      secretaryGreetingNoted("Plomberie Paul, bonjour ! Ici Claire. Que puis-je faire pour vous ?"),
    ).toBe(
      "Plomberie Paul, bonjour ! Ici Claire. Notre échange est noté par écrit. Que puis-je faire pour vous ?",
    );
    expect(secretaryGreetingNoted("Allô, Plomberie Paul !")).toBe(
      "Allô, Plomberie Paul ! Notre échange est noté par écrit.",
    );
  });

  it("jamais deux fois", () => {
    const already = "Plomberie Paul, bonjour. Cet appel est noté par écrit. Je vous écoute ?";
    expect(secretaryGreetingNoted(already)).toBe(already);
  });

  it("avec la fermeture : une seule question, à la fin", () => {
    expect(
      secretaryGreetingWhenClosed(
        secretaryGreetingNoted(
          "Plomberie Paul, bonjour ! Ici Claire. Que puis-je faire pour vous ?",
        ),
        "fermé jusqu'à lundi huit heures",
      ),
    ).toBe(
      "Plomberie Paul, bonjour ! Ici Claire. Notre échange est noté par écrit. Nous sommes fermés jusqu'à lundi huit heures, mais je peux quand même vous aider. Que puis-je faire pour vous ?",
    );
  });
});

describe("SMS de la secrétaire (F-277)", () => {
  it("portable français seulement (06, 07)", () => {
    expect(isFrenchMobile("+33612345678")).toBe(true);
    expect(isFrenchMobile("+33712345678")).toBe(true);
    expect(isFrenchMobile("+33493123456")).toBe(false);
    expect(isFrenchMobile("+41791234567")).toBe(false);
    expect(isFrenchMobile(null)).toBe(false);
  });

  it("confirmation au client, au nom de l'entreprise", () => {
    expect(secretaryCallerSms({ company: "Plomberie Ludovic", kind: "message" })).toBe(
      "Plomberie Ludovic : votre message est bien transmis, nous vous rappellerons.",
    );
    expect(
      secretaryCallerSms({
        company: "Plomberie Ludovic",
        kind: "rendez_vous",
        at: new Date("2026-12-17T13:00:00Z"),
      }),
    ).toBe("Plomberie Ludovic : RDV noté jeudi 17 déc. à 14 h.");
    expect(
      secretaryCallerSms({
        company: "Plomberie Ludovic",
        kind: "rendez_vous",
        at: new Date("2026-12-01T08:30:00Z"),
      }),
    ).toBe("Plomberie Ludovic : RDV noté mardi 1er déc. à 9 h 30.");
    expect(secretaryCallerSms({ company: "", kind: "message" })).toBe(
      "Votre artisan : votre message est bien transmis, nous vous rappellerons.",
    );
    expect(
      secretaryCallerSms({ company: "X".repeat(120), kind: "message" }).length,
    ).toBeLessThanOrEqual(SECRETARY_SMS_MAX);
  });

  it("rendez-vous déplacé, annulé, rappelé la veille : un seul SMS (F-425)", () => {
    const at = new Date("2027-01-05T08:00:00Z");
    const same = { company: "Plomberie Ludovic", at, phone: "+33493000000" };
    const place = "12 rue de la Paix, Nice";
    const moved = secretaryCallerSms({ ...same, kind: "deplace", place });
    expect(moved).toBe(
      "Plomberie Ludovic : RDV déplacé au mardi 5 janv. à 9 h, 12 rue de la Paix, Nice. Un contretemps ? Appelez le 04 93 00 00 00.",
    );
    expect(secretaryCallerSms({ ...same, kind: "annule", place })).toBe(
      "Plomberie Ludovic : votre RDV du mardi 5 janv. à 9 h est annulé. Pour en reprendre un : 04 93 00 00 00.",
    );
    expect(secretaryReminderSms({ ...same, place })).toBe(
      "Plomberie Ludovic : rappel, RDV demain mardi 5 janv. à 9 h, 12 rue de la Paix, Nice. Un empêchement ? Appelez le 04 93 00 00 00.",
    );
    const long = secretaryReminderSms({
      ...same,
      company: "Entreprise générale de rénovation Dupont et Fils",
      place: "bâtiment C, 1248 avenue de la Californie, résidence des Palmiers, Nice",
    });
    expect(long.length).toBeLessThanOrEqual(SECRETARY_SMS_MAX);
    expect(long).toContain("04 93 00 00 00");
  });

  it("rendez-vous : le lieu et le numéro où prévenir, tant qu'ils tiennent en un SMS (F-423)", () => {
    const at = new Date("2027-01-05T08:00:00Z");
    expect(
      secretaryCallerSms({
        company: "Plomberie Ludovic",
        kind: "rendez_vous",
        at,
        place: "12 rue de la Paix, Nice",
        phone: "+33612345678",
      }),
    ).toBe(
      "Plomberie Ludovic : RDV noté mardi 5 janv. à 9 h, 12 rue de la Paix, Nice. Un contretemps ? Appelez le 06 12 34 56 78.",
    );
    // Adresse trop longue : retirée, le numéro reste.
    const long = secretaryCallerSms({
      company: "Plomberie Ludovic",
      kind: "rendez_vous",
      at,
      place: "Résidence les Terrasses de la Méditerranée, bâtiment C, 1240 chemin de la Colle",
      phone: "+33612345678",
    });
    expect(long).toBe(
      "Plomberie Ludovic : RDV noté mardi 5 janv. à 9 h. Un contretemps ? Appelez le 06 12 34 56 78.",
    );
  });

  it("reste dans l'alphabet des SMS : une seule lettre hors alphabet en ferait deux (F-423)", () => {
    expect(smsAlphabet("Août, façade, forêt, œuvre… « ici » l’évier – 3 €")).toBe(
      'Aout, facade, foret, oeuvre... "ici" l\'évier - 3 €',
    );
    expect(
      secretaryCallerSms({
        company: "Façades d'Azur",
        kind: "rendez_vous",
        at: new Date("2027-08-03T07:00:00Z"),
      }),
    ).toBe("Facades d'Azur : RDV noté mardi 3 aout à 9 h.");
    expect(
      secretaryUrgentSms({
        name: "Mme Lefêvre",
        city: null,
        reason: "dégât des eaux",
        phone: null,
      }),
    ).toBe("Urgence : Mme Lefevre, dégat des eaux - numéro masqué, voir l'appli");
  });

  it("urgence à l'artisan : qui, où, quoi, le numéro à rappeler ; 160 caractères au plus", () => {
    expect(
      secretaryUrgentSms({
        name: "Mme Martin",
        city: "Cagnes-sur-Mer",
        reason: "fuite sous l'évier",
        phone: "+33671224242",
      }),
    ).toBe("Urgence : Mme Martin, Cagnes-sur-Mer, fuite sous l'évier - rappelez au 06 71 22 42 42");
    expect(
      secretaryUrgentSms({ name: "Paul", city: null, reason: "panne de chaudière", phone: null }),
    ).toBe("Urgence : Paul, panne de chaudière - numéro masqué, voir l'appli");
    const long = secretaryUrgentSms({
      name: "Jean-Christophe de La Fontaine",
      city: "Villeneuve-Loubet",
      reason: "fuite ".repeat(60),
      phone: "+33671224242",
    });
    expect(long.length).toBeLessThanOrEqual(SECRETARY_SMS_MAX);
    expect(long.endsWith("rappelez au 06 71 22 42 42")).toBe(true);
  });

  it("phrase dite à l'artisan avant de lui passer l'appel", () => {
    expect(
      secretaryTransferBrief({ name: "Mme Martin", city: "Cagnes", reason: "fuite sous l'évier" }),
    ).toBe(
      "Bonjour, ici votre secrétaire. Urgence de Mme Martin, à Cagnes : fuite sous l'évier. Je vous passe l'appel.",
    );
    expect(secretaryTransferBrief({ name: "Paul", city: null, reason: "plus de chauffage" })).toBe(
      "Bonjour, ici votre secrétaire. Urgence de Paul : plus de chauffage. Je vous passe l'appel.",
    );
  });
});

describe("fiche d'un appel : transfert et SMS", () => {
  it("lit l'état renvoyé par la base", () => {
    expect(
      parseSecretaryRelay({ transfert: "lance", sms_appelant: "envoye", sms_artisan: null }),
    ).toEqual({ transfer: "en_cours", callerSms: "envoye", urgentSms: null });
    expect(parseSecretaryRelay({ transfert: "echec", sms_artisan: "echec" })).toEqual({
      transfer: "echec",
      callerSms: null,
      urgentSms: "echec",
    });
    expect(parseSecretaryRelay(null)).toEqual({
      transfer: null,
      callerSms: null,
      urgentSms: null,
    });
    expect(parseSecretaryRelay({ transfert: "inconnu" }).transfer).toBeNull();
  });
});

describe("nom de l'entreprise dit par la voix (F-279)", () => {
  it("« & » devient « et », les autres signes lus de travers sont remplacés", () => {
    expect(spokenCompanyName("Marchetti Plâtrerie & Clim")).toBe("Marchetti Plâtrerie et Clim");
    expect(spokenCompanyName("Durand&Fils")).toBe("Durand et Fils");
    expect(spokenCompanyName("Clim+ Services")).toBe("Clim plus Services");
    expect(spokenCompanyName("Plomberie / Chauffage_Azur")).toBe("Plomberie Chauffage Azur");
    expect(spokenSymbols("Dépannage 24/24")).toBe("Dépannage 24/24");
    expect(spokenSymbols("Bâti n°1")).toBe("Bâti numéro 1");
  });

  it("le nom prononcé de l'artisan remplace le nom affiché", () => {
    expect(spokenCompanyName("Marchetti Plâtrerie & Clim", "Marketti Plâtrerie et Clim")).toBe(
      "Marketti Plâtrerie et Clim",
    );
    expect(spokenCompanyName("Marchetti & Clim", "  ")).toBe("Marchetti et Clim");
    expect(spokenCompanyName("Marchetti", null)).toBe("Marchetti");
    expect(spokenCompanyName(null)).toBe("");
  });
});

describe("réponse des outils de la secrétaire : SMS annoncé seulement s'il est parti (F-279)", () => {
  it("message : SMS annoncé seulement s'il est parti, l'artisan prévenu dans son application", () => {
    const sent = secretarySavedResult({ kind: "message", callerSms: true });
    expect(sent).toContain(SECRETARY_CALLER_SMS_NOTE);
    expect(sent).toContain("dans son application");
    const none = secretarySavedResult({ kind: "message", callerSms: false });
    expect(none).not.toContain(SECRETARY_CALLER_SMS_NOTE);
    expect(none).toContain("Ne parle pas de SMS.");
    expect(none).not.toMatch(/par SMS/);
  });

  it("message : la consigne « En ce moment » est rappelée, seulement s'il y en a une", () => {
    expect(
      secretarySavedResult({
        kind: "message",
        callerSms: false,
        notice: " Je rappelle à partir\nde lundi. ",
      }),
    ).toContain("« Je rappelle à partir de lundi. »");
    expect(secretarySavedResult({ kind: "message", callerSms: false, notice: "" })).not.toContain(
      "consigne",
    );
  });

  it("rendez-vous : le créneau dit, SMS selon l'envoi", () => {
    const text = secretarySavedResult({
      kind: "rendez_vous",
      when: "mardi douze janvier à dix heures",
      callerSms: false,
    });
    expect(text).toMatch(/^Rendez-vous réservé le mardi douze janvier à dix heures\./);
    expect(text).not.toContain(SECRETARY_CALLER_SMS_NOTE);
    expect(secretarySavedResult({ kind: "rendez_vous", when: "lundi", callerSms: true })).toContain(
      SECRETARY_CALLER_SMS_NOTE,
    );
  });

  it("urgence : « par SMS » seulement si le SMS d'urgence est parti", () => {
    const none = secretaryUrgentResult({ artisanSms: false, callerSms: false });
    expect(none).not.toMatch(/par SMS/);
    expect(none).not.toContain(SECRETARY_CALLER_SMS_NOTE);
    expect(none).toContain("Ne parle pas de SMS.");
    expect(secretaryUrgentResult({ artisanSms: true, callerSms: false })).toContain(
      "dans son application et par SMS",
    );
    expect(secretaryUrgentResult({ artisanSms: false, callerSms: true })).toContain(
      SECRETARY_CALLER_SMS_NOTE,
    );
  });
});

describe("fermeture annoncée dès la première phrase (F-279)", () => {
  it("phrase par défaut : avant la question finale", () => {
    expect(
      secretaryGreetingWhenClosed(
        "Marchetti Plâtrerie et Clim, bonjour ! Ici Claire. Que puis-je faire pour vous ?",
        "fermé jusqu'à lundi huit heures",
      ),
    ).toBe(
      "Marchetti Plâtrerie et Clim, bonjour ! Ici Claire. Nous sommes fermés jusqu'à lundi huit heures, mais je peux quand même vous aider. Que puis-je faire pour vous ?",
    );
  });

  it("phrase de l'artisan sans question : à la fin ; ouvert : inchangée", () => {
    expect(secretaryGreetingWhenClosed("Plomberie Paul, bonjour.", "fermé pour le moment")).toBe(
      "Plomberie Paul, bonjour. Nous sommes fermés pour le moment, mais je peux quand même vous aider.",
    );
    expect(
      secretaryGreetingWhenClosed("Allô, Plomberie Paul ?", "fermé jusqu'à quatorze heures"),
    ).toBe(
      "Allô, Plomberie Paul ? Nous sommes fermés jusqu'à quatorze heures, mais je peux quand même vous aider.",
    );
    expect(secretaryGreetingWhenClosed("Plomberie Paul, bonjour !", "")).toBe(
      "Plomberie Paul, bonjour !",
    );
  });
});

describe("consigne du moment (F-424)", () => {
  it("après les consignes de tous les jours, avec sa date de fin", () => {
    expect(secretaryInstructions({ instructions: "Pas de prix au téléphone." })).toBe(
      "Pas de prix au téléphone.",
    );
    expect(
      secretaryInstructions({
        instructions: "Pas de prix au téléphone.",
        notice: "Urgences seulement",
        until: "2027-08-15",
      }),
    ).toBe("Pas de prix au téléphone. En ce moment, jusqu'au 15 août inclus : Urgences seulement");
    expect(secretaryInstructions({ notice: "Fermé", until: "2027-05-01" })).toBe(
      "En ce moment, jusqu'au 1er mai inclus : Fermé",
    );
    expect(secretaryInstructions({ notice: "Chantier en retard" })).toBe(
      "En ce moment : Chantier en retard",
    );
    expect(secretaryInstructions({})).toBe("");
  });
});
