import { describe, expect, it } from "vitest";
import {
  CHANTIER_STEPS,
  chantierStepIndex,
  clientChantierAction,
  isChantierFinished,
  paymentProgress,
  workDayRank,
} from "../src/chantier-progress";
import { CHANTIER_STATUSES } from "../src/chantier-state";
import { googleCalendarUrl, outlookCalendarUrl } from "../src/ics";

describe("avancement du chantier (F-12)", () => {
  it("stepper en 5 étapes déduit de l'état (spec §9)", () => {
    expect(CHANTIER_STEPS).toEqual([
      "signature",
      "paiement",
      "planification",
      "travaux",
      "reception",
    ]);
    const steps = Object.fromEntries(CHANTIER_STATUSES.map((s) => [s, chantierStepIndex(s)]));
    expect(steps).toEqual({
      demande_envoyee: 0,
      rdv_planifie: 0,
      devis_envoye: 0,
      devis_en_revision: 0,
      devis_refuse: null,
      devis_signe: 1,
      acompte_paye: 2,
      planifie: 2,
      en_cours: 3,
      travaux_termines: 4,
      reserves_a_lever: 4,
      receptionne: 4,
      cloture: 5,
      en_litige: null,
      annule: null,
    });
  });

  it("chantiers terminés : clôturés, annulés ou devis refusé", () => {
    expect(CHANTIER_STATUSES.filter(isChantierFinished)).toEqual([
      "devis_refuse",
      "cloture",
      "annule",
    ]);
  });

  it("devis expiré : une nouvelle version à demander, le dernier jour reste valable (F-491)", () => {
    const sent = {
      quoteId: "q1",
      status: "devis_envoye" as const,
      quoteStatus: "envoye",
      depositCents: 9900,
      depositStatus: null,
    };
    const kind = (quoteValidUntil: string | null) =>
      clientChantierAction({ ...sent, quoteValidUntil }, "2026-12-31")?.kind;
    expect(kind("2026-12-30")).toBe("devis_expire");
    expect(kind("2026-12-31")).toBe("signer_devis");
    expect(kind(null)).toBe("signer_devis");
    // Déjà signé : la fin de validité ne compte plus.
    expect(
      clientChantierAction(
        { ...sent, status: "devis_signe", quoteStatus: "signe", quoteValidUntil: "2026-12-01" },
        "2026-12-31",
      )?.kind,
    ).toBe("payer_acompte");
  });

  it("action attendue du client : signer le devis, puis payer l'acompte", () => {
    const base = { quoteId: "q1", depositCents: 9900, depositStatus: null };
    expect(
      clientChantierAction({ ...base, status: "devis_envoye", quoteStatus: "envoye" }),
    ).toEqual({
      kind: "signer_devis",
      quoteId: "q1",
    });
    expect(clientChantierAction({ ...base, status: "devis_signe", quoteStatus: "signe" })).toEqual({
      kind: "payer_acompte",
      quoteId: "q1",
      amountCents: 9900,
    });
    // Paiement abandonné : à refaire ; paiement différé en cours de confirmation : rien à faire.
    expect(
      clientChantierAction({
        ...base,
        status: "devis_signe",
        quoteStatus: "signe",
        depositStatus: "annule",
      }),
    ).toMatchObject({ kind: "payer_acompte" });
    expect(
      clientChantierAction({
        ...base,
        status: "devis_signe",
        quoteStatus: "signe",
        depositStatus: "en_cours",
      }),
    ).toBeNull();
    expect(
      clientChantierAction({ ...base, status: "acompte_paye", quoteStatus: "signe" }),
    ).toBeNull();
    expect(
      clientChantierAction({
        ...base,
        status: "devis_en_revision",
        quoteStatus: "revision_demandee",
      }),
    ).toBeNull();
    expect(
      clientChantierAction({ ...base, quoteId: null, status: "devis_envoye", quoteStatus: null }),
    ).toBeNull();
  });

  it("chantier réceptionné : payer le solde, sauf s'il est payé ou en cours de confirmation", () => {
    const base = {
      quoteId: "q1",
      quoteStatus: "signe",
      depositCents: 9900,
      depositStatus: "paye" as const,
      balanceCents: 23100,
    };
    expect(clientChantierAction({ ...base, status: "receptionne", balanceStatus: null })).toEqual({
      kind: "payer_solde",
      quoteId: "q1",
      amountCents: 23100,
    });
    expect(
      clientChantierAction({ ...base, status: "receptionne", balanceStatus: "en_cours" }),
    ).toBeNull();
    expect(
      clientChantierAction({ ...base, status: "receptionne", balanceStatus: "paye" }),
    ).toBeNull();
    expect(
      clientChantierAction({ ...base, status: "reserves_a_lever", balanceStatus: null }),
    ).toBeNull();
    expect(
      clientChantierAction({
        ...base,
        status: "receptionne",
        balanceCents: 0,
        balanceStatus: null,
      }),
    ).toBeNull();
  });

  it("paiement au démarrage : pendant les travaux, s'il est prévu et pas encore payé (F-146)", () => {
    const base = {
      quoteId: "q1",
      quoteStatus: "signe",
      depositCents: 9900,
      depositStatus: "paye" as const,
      startCents: 13200,
    };
    expect(clientChantierAction({ ...base, status: "en_cours", startStatus: null })).toEqual({
      kind: "payer_demarrage",
      quoteId: "q1",
      amountCents: 13200,
    });
    expect(clientChantierAction({ ...base, status: "en_cours", startStatus: "paye" })).toBeNull();
    expect(
      clientChantierAction({ ...base, status: "en_cours", startStatus: "en_cours" }),
    ).toBeNull();
    expect(clientChantierAction({ ...base, status: "planifie", startStatus: null })).toBeNull();
    expect(
      clientChantierAction({ ...base, status: "en_cours", startCents: null, startStatus: null }),
    ).toBeNull();
  });

  it("devis sans acompte : rien à payer à la signature", () => {
    expect(
      clientChantierAction({
        status: "devis_signe",
        quoteId: "q1",
        quoteStatus: "signe",
        depositCents: null,
        depositStatus: null,
      }),
    ).toBeNull();
  });

  it("échéancier : déjà payé et restant à payer, toujours calculés", () => {
    expect(paymentProgress(33000, [{ status: "paye", amountCents: 9900 }])).toEqual({
      paidCents: 9900,
      remainingCents: 23100,
    });
    expect(
      paymentProgress(33000, [
        { status: "annule", amountCents: 9900 },
        { status: "en_cours", amountCents: 9900 },
      ]),
    ).toEqual({ paidCents: 0, remainingCents: 33000 });
    expect(
      paymentProgress(33000, [
        { status: "paye", amountCents: 9900 },
        { status: "paye", amountCents: 23100 },
      ]),
    ).toEqual({ paidCents: 33000, remainingCents: 0 });
  });
});

describe("liens d'agenda (F-12)", () => {
  const event = {
    start: new Date("2026-10-22T06:30:00Z"),
    durationMinutes: 60,
    summary: "Démarrage des travaux : Prises",
    location: "1 Rue de l'Exemple 06000 Nice",
    description: "Artisan : Jean",
  };

  it("Google Agenda : dates UTC, titre, lieu et description", () => {
    const url = new URL(googleCalendarUrl(event));
    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      action: "TEMPLATE",
      text: "Démarrage des travaux : Prises",
      dates: "20261022T063000Z/20261022T073000Z",
      details: "Artisan : Jean",
      location: "1 Rue de l'Exemple 06000 Nice",
    });
  });

  it("Outlook : début et fin ISO, sans lieu s'il est absent", () => {
    const url = new URL(outlookCalendarUrl({ ...event, location: null }));
    expect(url.origin + url.pathname).toBe("https://outlook.live.com/calendar/0/deeplink/compose");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      path: "/calendar/action/compose",
      rru: "addevent",
      subject: "Démarrage des travaux : Prises",
      startdt: "2026-10-22T06:30:00.000Z",
      enddt: "2026-10-22T07:30:00.000Z",
      body: "Artisan : Jean",
    });
  });
});

describe("actions attendues du client (compteur du menu)", () => {
  it("compte les chantiers avec un devis à signer, un acompte ou un solde à payer", async () => {
    const { clientPendingActions } = await import("../src/chantier-progress");
    const base = {
      quoteId: "q",
      depositCents: 30000,
      depositStatus: null,
      balanceCents: 70000,
      balanceStatus: null,
    };
    expect(
      clientPendingActions([
        { ...base, status: "devis_envoye", quoteStatus: "envoye" },
        { ...base, status: "devis_signe", quoteStatus: "signe" },
        { ...base, status: "receptionne", quoteStatus: "signe" },
        { ...base, status: "en_cours", quoteStatus: "signe" },
        { ...base, status: "devis_signe", quoteStatus: "signe", depositStatus: "paye" },
      ]),
    ).toBe(3);
    expect(clientPendingActions([])).toBe(0);
  });
});

describe("nextIntervention", () => {
  it("annonce le rendez-vous, puis le démarrage confirmé", async () => {
    const { nextIntervention } = await import("../src/chantier-progress");
    const at = "2026-10-20T08:30:00Z";
    expect(nextIntervention({ status: "rdv_planifie", appointmentAt: at, startAt: null })).toEqual({
      kind: "rendez_vous",
      startsAt: at,
    });
    expect(nextIntervention({ status: "planifie", appointmentAt: null, startAt: at })).toEqual({
      kind: "demarrage",
      startsAt: at,
    });
    expect(nextIntervention({ status: "en_cours", appointmentAt: at, startAt: at })).toBeNull();
    expect(
      nextIntervention({ status: "rdv_planifie", appointmentAt: null, startAt: null }),
    ).toBeNull();
  });
});

describe("upcomingIntervention", () => {
  const now = new Date("2026-12-06T10:00:00Z");
  it("garde la prochaine intervention du stade du chantier", async () => {
    const { upcomingIntervention } = await import("../src/chantier-progress");
    const at = "2026-12-10T08:00:00Z";
    expect(
      upcomingIntervention({ status: "rdv_planifie", appointmentAt: at, startAt: null }, now),
    ).toEqual({ kind: "rendez_vous", startsAt: at });
  });
  it("montre un rendez-vous à venir même chantier commencé, le plus proche d'abord", async () => {
    const { upcomingIntervention } = await import("../src/chantier-progress");
    expect(
      upcomingIntervention(
        {
          status: "en_cours",
          appointmentAt: "2026-12-09T08:00:00Z",
          startAt: "2026-12-02T08:00:00Z",
        },
        now,
      ),
    ).toEqual({ kind: "rendez_vous", startsAt: "2026-12-09T08:00:00Z" });
    expect(
      upcomingIntervention(
        {
          status: "devis_envoye",
          appointmentAt: "2026-12-20T08:00:00Z",
          startAt: "2026-12-12T08:00:00Z",
        },
        now,
      ),
    ).toEqual({ kind: "demarrage", startsAt: "2026-12-12T08:00:00Z" });
  });
  it("annonce le prochain jour de travaux plutôt qu'une visite oubliée (F-268)", async () => {
    const { upcomingIntervention } = await import("../src/chantier-progress");
    const slots = [
      { startsAt: "2026-12-06T07:00:00Z" },
      { startsAt: "2026-12-07T07:00:00Z" },
      { startsAt: "2026-12-08T07:00:00Z" },
    ];
    expect(
      upcomingIntervention(
        { status: "en_cours", appointmentAt: "2026-12-10T12:30:00Z", startAt: null },
        now,
        slots,
      ),
    ).toEqual({ kind: "travaux", startsAt: "2026-12-07T07:00:00Z" });
    // Chantier terminé : plus rien, même avec des jours posés.
    expect(
      upcomingIntervention(
        { status: "travaux_termines", appointmentAt: null, startAt: null },
        now,
        slots,
      ),
    ).toBeNull();
  });
  it("ignore le passé et les chantiers terminés", async () => {
    const { upcomingIntervention } = await import("../src/chantier-progress");
    expect(
      upcomingIntervention(
        { status: "en_cours", appointmentAt: "2026-12-01T08:00:00Z", startAt: null },
        now,
      ),
    ).toBeNull();
    expect(
      upcomingIntervention(
        { status: "annule", appointmentAt: "2026-12-09T08:00:00Z", startAt: null },
        now,
      ),
    ).toBeNull();
  });
});

describe("rang du jour de travaux (F-454)", () => {
  const slots = [
    // Matin et après-midi du même jour : un seul jour.
    { startsAt: "2026-12-28T07:00:00Z" },
    { startsAt: "2026-12-28T13:00:00Z" },
    { startsAt: "2026-12-30T07:00:00Z" },
    { startsAt: "2026-12-29T07:00:00Z" },
  ];

  it("compte les jours distincts, à Paris", () => {
    expect(workDayRank(slots, new Date("2026-12-28T10:00:00Z"))).toEqual({ index: 1, count: 3 });
    expect(workDayRank(slots, new Date("2026-12-30T06:00:00Z"))).toEqual({ index: 3, count: 3 });
    // Minuit passé à Paris, pas encore en UTC.
    expect(workDayRank(slots, new Date("2026-12-28T23:30:00Z"))).toEqual({ index: 2, count: 3 });
  });

  it("garde le dernier jour passé, et rien avant le premier jour ou sans jours posés", () => {
    expect(workDayRank(slots, new Date("2027-01-04T10:00:00Z"))).toEqual({ index: 3, count: 3 });
    expect(workDayRank(slots, new Date("2026-12-27T10:00:00Z"))).toBeNull();
    expect(workDayRank([], new Date("2026-12-28T10:00:00Z"))).toBeNull();
  });
});
