import { describe, expect, it } from "vitest";
import {
  timeToMinutes,
  SUGGESTED_HOURS,
  absenceError,
  absenceOn,
  HOURS_PRESETS,
  addDays,
  agendaItemsFrom,
  copyMondayToWeekdays,
  hoursGroups,
  hoursOfWeek,
  hoursSpan,
  nextDayRange,
  weekHours,
  weeklyMinutes,
  availabilityStatus,
  availableFromChoices,
  blockedSlotError,
  hoursErrors,
  mondayOf,
  parisDateTime,
  slotConflicts,
  slotWarnings,
  START_CHECK_MINUTES,
  suggestSlots,
  visitConfirmation,
  weekDates,
  weekdayOf,
  withinHours,
} from "../src/agenda";
import { dayHours } from "../src/agenda-planning";
import { buildCalendar } from "../src/ics";

describe("calendrier de la semaine (F-44)", () => {
  it("jour de la semaine, lundi et dates de la semaine", () => {
    expect(weekdayOf("2026-10-12")).toBe(1);
    expect(weekdayOf("2026-10-18")).toBe(7);
    expect(mondayOf("2026-10-14")).toBe("2026-10-12");
    expect(mondayOf("2026-10-12")).toBe("2026-10-12");
    expect(mondayOf("2026-10-18")).toBe("2026-10-12");
    expect(addDays("2026-10-31", 1)).toBe("2026-11-01");
    expect(weekDates("2026-10-26")).toEqual([
      "2026-10-26",
      "2026-10-27",
      "2026-10-28",
      "2026-10-29",
      "2026-10-30",
      "2026-10-31",
      "2026-11-01",
    ]);
  });

  it("date et heure de Paris d'un instant, en été comme en hiver", () => {
    expect(parisDateTime(new Date("2026-10-13T13:20:00Z"))).toEqual({
      date: "2026-10-13",
      minutes: 15 * 60 + 20,
    });
    expect(parisDateTime(new Date("2026-12-01T23:30:00Z"))).toEqual({
      date: "2026-12-02",
      minutes: 30,
    });
  });
});

describe("horaires de travail (F-44)", () => {
  it("plages valides : format, ordre, trois plages par jour au plus, sans chevauchement", () => {
    expect(hoursErrors(SUGGESTED_HOURS)).toBeNull();
    expect(hoursErrors([])).toBeNull();
    expect(hoursErrors([{ weekday: 1, start: "8h", end: "12:00" }])).toBe("format");
    expect(hoursErrors([{ weekday: 1, start: "12:00", end: "08:00" }])).toBe("ordre");
    expect(
      hoursErrors([
        { weekday: 2, start: "08:00", end: "12:00" },
        { weekday: 2, start: "11:30", end: "17:00" },
      ]),
    ).toBe("chevauchement");
    expect(
      hoursErrors(
        [
          ["06:00", "08:00"],
          ["09:00", "11:00"],
          ["12:00", "14:00"],
          ["15:00", "17:00"],
        ].map(([start = "", end = ""]) => ({ weekday: 3 as const, start, end })),
      ),
    ).toBe("trop_de_plages");
  });

  it("créneau dans les horaires du jour, plages bout à bout acceptées", () => {
    expect(withinHours(SUGGESTED_HOURS, "2026-10-13", 8 * 60, 9 * 60)).toBe(true);
    expect(withinHours(SUGGESTED_HOURS, "2026-10-13", 11 * 60 + 30, 12 * 60 + 30)).toBe(false);
    expect(withinHours(SUGGESTED_HOURS, "2026-10-17", 9 * 60, 10 * 60)).toBe(false);
    expect(
      hoursErrors([
        { weekday: 6, start: "08:00", end: "12:00" },
        { weekday: 6, start: "12:00", end: "14:00" },
      ]),
    ).toBeNull();
  });
});

describe("absences et statut de disponibilité (F-44)", () => {
  const absences = [
    { startsOn: "2026-10-20", endsOn: "2026-10-24", label: "Congés" },
    { startsOn: "2026-10-25", endsOn: "2026-10-26", label: null },
  ];

  it("saisie d'une absence : dates valides, dans l'ordre, pas finie, un an au plus", () => {
    const today = "2026-10-11";
    expect(absenceError("2026-10-20", "2026-10-24", today)).toBeNull();
    // Commencée hier, elle se termine demain : acceptée.
    expect(absenceError("2026-10-10", "2026-10-12", today)).toBeNull();
    expect(absenceError("2026-10-32", "2026-10-24", today)).toBe("invalide");
    expect(absenceError("2026-10-24", "2026-10-20", today)).toBe("ordre");
    expect(absenceError("2026-10-01", "2026-10-10", today)).toBe("passee");
    expect(absenceError("2026-11-01", "2027-11-01", today)).toBe("trop_longue");
    expect(absenceError("2027-10-13", "2027-10-14", today)).toBe("trop_loin");
  });

  it("absence couvrant une date, bornes incluses", () => {
    expect(absenceOn(absences, "2026-10-20")?.label).toBe("Congés");
    expect(absenceOn(absences, "2026-10-24")?.label).toBe("Congés");
    expect(absenceOn(absences, "2026-10-19")).toBeNull();
  });

  it("pause, puis congés (absences consécutives réunies), puis date de reprise", () => {
    expect(
      availabilityStatus({ paused: true, availableFrom: null, absences, today: "2026-10-21" }),
    ).toEqual({ kind: "pause" });
    expect(
      availabilityStatus({ paused: false, availableFrom: null, absences, today: "2026-10-21" }),
    ).toEqual({ kind: "conges", until: "2026-10-26", label: "Congés" });
    expect(
      availabilityStatus({
        paused: false,
        availableFrom: "2026-11-02",
        absences,
        today: "2026-10-15",
      }),
    ).toEqual({ kind: "a_partir_du", date: "2026-11-02" });
    expect(
      availabilityStatus({
        paused: false,
        availableFrom: "2026-10-01",
        absences,
        today: "2026-10-15",
      }),
    ).toEqual({ kind: "disponible" });
  });

  it("raccourcis de la date « nouveaux chantiers à partir du »", () => {
    expect(availableFromChoices("2026-10-11")).toEqual([
      { key: "maintenant", date: null },
      { key: "semaine", date: "2026-10-18" },
      { key: "deux_semaines", date: "2026-10-25" },
      { key: "mois", date: "2026-11-11" },
    ]);
  });
});

describe("créneaux de rendez-vous (F-18, F-44)", () => {
  const hours = SUGGESTED_HOURS;

  it("avertissements : hors horaires, absence, autre rendez-vous", () => {
    const busy = [{ start: "2026-10-13T13:20:00Z", durationMinutes: 60 }];
    // Mardi 13 octobre 15 h 30 à Paris : pendant la visite de 15 h 20.
    expect(
      slotWarnings({
        start: new Date("2026-10-13T13:30:00Z"),
        durationMinutes: 60,
        hours,
        absences: [],
        busy,
      }),
    ).toEqual(["conflit"]);
    // Samedi : hors horaires.
    expect(
      slotWarnings({
        start: new Date("2026-10-17T08:00:00Z"),
        durationMinutes: 60,
        hours,
        absences: [],
        busy: [],
      }),
    ).toEqual(["hors_horaires"]);
    // Pendant une absence.
    expect(
      slotWarnings({
        start: new Date("2026-10-21T08:00:00Z"),
        durationMinutes: 60,
        hours,
        absences: [{ startsOn: "2026-10-20", endsOn: "2026-10-24" }],
        busy: [],
      }),
    ).toEqual(["absence"]);
    // Sans horaires renseignés : pas d'avertissement d'horaires.
    expect(
      slotWarnings({
        start: new Date("2026-10-17T08:00:00Z"),
        durationMinutes: 60,
        hours: [],
        absences: [],
        busy: [],
      }),
    ).toEqual([]);
  });

  it("démarrage d'un chantier : seule l'heure d'arrivée compte (F-268)", () => {
    // Mardi 13 octobre 11 h 30 à Paris, matinée jusqu'à midi.
    const start = new Date("2026-10-13T09:30:00Z");
    const check = (durationMinutes: number) =>
      slotWarnings({ start, durationMinutes, hours, absences: [], busy: [] });
    expect(check(60)).toEqual(["hors_horaires"]);
    expect(check(START_CHECK_MINUTES)).toEqual([]);
  });

  it("journée de travaux : la pause de midi reste dans les horaires (F-451)", () => {
    // Mardi 13 octobre à Paris, de l'ouverture à la fermeture.
    const check = (start: string, durationMinutes: number, workDay: boolean) =>
      slotWarnings({
        start: new Date(start),
        durationMinutes,
        hours,
        absences: [],
        busy: [],
        workDay,
      });
    const day = dayHours(hours, "2026-10-13");
    const length = timeToMinutes(day.end) - timeToMinutes(day.start);
    const at = `2026-10-13T${day.start}:00+02:00`;
    expect(check(at, length, true)).toEqual([]);
    expect(check(at, length, false)).toEqual(["hors_horaires"]);
    expect(check(at, length + 30, true)).toEqual(["hors_horaires"]);
    // Samedi, jour fermé.
    expect(check("2026-10-17T08:00:00+02:00", 60, true)).toEqual(["hors_horaires"]);
  });

  it("créneau bloqué : heures valides, début avant la fin, pas déjà terminé", () => {
    const now = new Date("2026-10-13T08:00:00Z"); // mardi 10 h à Paris
    expect(blockedSlotError("2026-10-13", "14:00", "16:00", now)).toBeNull();
    // Commencé, pas fini : accepté.
    expect(blockedSlotError("2026-10-13", "09:00", "11:00", now)).toBeNull();
    expect(blockedSlotError("2026-10-13", "9h", "11:00", now)).toBe("invalide");
    expect(blockedSlotError("2026-10-13", "16:00", "14:00", now)).toBe("ordre");
    expect(blockedSlotError("2026-10-13", "08:00", "09:30", now)).toBe("passe");
    expect(blockedSlotError("2027-10-20", "08:00", "09:00", now)).toBe("trop_loin");
  });

  it("éléments en conflit, pour les nommer", () => {
    const busy = [
      { id: "visite", start: "2026-10-13T13:20:00Z", durationMinutes: 60 },
      { id: "creneau", start: "2026-10-13T15:00:00Z", durationMinutes: 30 },
    ];
    expect(slotConflicts(new Date("2026-10-13T14:00:00Z"), 90, busy).map((b) => b.id)).toEqual([
      "visite",
      "creneau",
    ]);
    // Entre la fin de l'un et le début de l'autre : pas de conflit.
    expect(slotConflicts(new Date("2026-10-13T14:20:00Z"), 40, busy)).toEqual([]);
  });

  it("suggestions : jours travaillés, hors absences et rendez-vous, un le matin, un l'après-midi", () => {
    // Vendredi 9 octobre, 18 h à Paris.
    const now = new Date("2026-10-09T16:00:00Z");
    const slots = suggestSlots({
      hours,
      absences: [{ startsOn: "2026-10-12", endsOn: "2026-10-12" }],
      busy: [{ start: "2026-10-13T06:00:00Z", durationMinutes: 60 }],
      now,
      count: 4,
    });
    expect(slots.map((d) => parisDateTime(d))).toEqual([
      // Lundi 12 : absent. Mardi 13 : 8 h occupé, 8 h 30 chevauche aussi la visite de 8 h à 9 h.
      { date: "2026-10-13", minutes: 9 * 60 },
      { date: "2026-10-13", minutes: 13 * 60 + 30 },
      { date: "2026-10-14", minutes: 8 * 60 },
      { date: "2026-10-14", minutes: 13 * 60 + 30 },
    ]);
  });

  it("suggestions : jamais un jour férié d'office", () => {
    // Mercredi 30 décembre, 18 h à Paris : jeudi 31, puis lundi 4 janvier.
    const slots = suggestSlots({
      hours,
      absences: [],
      busy: [],
      now: new Date("2026-12-30T17:00:00Z"),
      count: 4,
    });
    expect([...new Set(slots.map((d) => parisDateTime(d).date))]).toEqual([
      "2026-12-31",
      "2027-01-04",
    ]);
  });
});

describe("agenda à synchroniser (.ics, F-44)", () => {
  it("rendez-vous horaires et absences sur la journée, dans un seul calendrier", () => {
    const ics = buildCalendar("MENAO, agenda de Noé", [
      {
        uid: "visite-1",
        start: new Date("2026-10-13T13:20:00Z"),
        durationMinutes: 60,
        summary: "Visite : fuite sous l'évier",
        location: "Nice",
        stamp: new Date("2026-10-11T10:00:00Z"),
      },
      {
        uid: "absence-1",
        startDate: "2026-10-20",
        endDate: "2026-10-24",
        summary: "Congés",
        stamp: new Date("2026-10-11T10:00:00Z"),
      },
    ]);
    expect(ics).toContain("X-WR-CALNAME:MENAO\\, agenda de Noé");
    expect(ics).toContain("DTSTART:20261013T132000Z");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261020");
    // Fin exclusive : le lendemain du dernier jour.
    expect(ics).toContain("DTEND;VALUE=DATE:20261025");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});

describe("éléments de l'agenda (F-44)", () => {
  const from = new Date("2026-10-12T00:00:00+02:00");
  const to = new Date("2026-10-19T00:00:00+02:00");
  const chantier = {
    chantierId: "c1",
    status: "rdv_planifie",
    title: "Salle de bain",
    codePostal: "06000",
    villeNom: "Nice",
    appointmentAt: "2026-10-14T07:30:00Z",
    startAt: null,
  };

  it("réunit visites, démarrages et créneaux bloqués de la semaine, triés par heure", () => {
    const items = agendaItemsFrom({
      chantiers: [
        chantier,
        {
          ...chantier,
          chantierId: "c2",
          status: "planifie",
          appointmentAt: null,
          startAt: "2026-10-13T06:00:00Z",
        },
      ],
      blocked: [
        { id: "b1", startsAt: "2026-10-15T12:00:00Z", endsAt: "2026-10-15T14:00:00Z", label: null },
      ],
      from,
      to,
    });
    expect(items.map((i) => [i.id, i.kind, i.durationMinutes])).toEqual([
      ["demarrage-c2", "demarrage", 60],
      ["visite-c1", "visite", 60],
      ["b1", "creneau", 120],
    ]);
    expect(items[1]).toMatchObject({
      title: "Salle de bain",
      place: "06000 Nice",
      chantierId: "c1",
    });
    expect(items[2]).toMatchObject({ title: null, place: null, chantierId: null });
  });

  it("écarte les chantiers annulés, hors période ou en cours de modification", () => {
    const items = agendaItemsFrom({
      chantiers: [
        { ...chantier, status: "annule" },
        { ...chantier, chantierId: "c3", appointmentAt: "2026-10-19T08:00:00Z" },
        { ...chantier, chantierId: "c4" },
      ],
      blocked: [],
      from,
      to,
      excludeChantierId: "c4",
    });
    expect(items).toEqual([]);
  });

  it("n'affiche pas de lieu vide", () => {
    const [item] = agendaItemsFrom({
      chantiers: [{ ...chantier, codePostal: null, villeNom: null }],
      blocked: [],
      from,
      to,
    });
    expect(item?.place).toBeNull();
  });

  it("visite : rendez-vous et réponse du client au rappel (F-333)", () => {
    const [confirmed, waiting, none] = agendaItemsFrom({
      chantiers: [
        { ...chantier, appointmentId: "a1", clientConfirmation: "confirme", reminderSentAt: "x" },
        {
          ...chantier,
          chantierId: "c5",
          appointmentAt: "2026-10-14T09:00:00Z",
          appointmentId: "a2",
          reminderSentAt: "2026-10-13T17:00:00Z",
        },
        { ...chantier, chantierId: "c6", appointmentAt: "2026-10-14T11:00:00Z" },
      ],
      blocked: [],
      from,
      to,
    });
    expect(confirmed).toMatchObject({ appointmentId: "a1", confirmation: "confirme" });
    expect(waiting).toMatchObject({ appointmentId: "a2", confirmation: "en_attente" });
    expect(none?.appointmentId).toBeUndefined();
    expect(none?.confirmation).toBeUndefined();
  });
});

describe("réponse du client au rappel (F-333)", () => {
  it("confirmé ou à décaler d'abord, en attente une fois le rappel parti, rien sinon", () => {
    expect(visitConfirmation("confirme", null)).toBe("confirme");
    expect(visitConfirmation("a_decaler", "2026-10-13T17:00:00Z")).toBe("a_decaler");
    expect(visitConfirmation(null, "2026-10-13T17:00:00Z")).toBe("en_attente");
    expect(visitConfirmation(null, null)).toBeNull();
    expect(visitConfirmation("autre", undefined)).toBeNull();
  });
});

describe("éditeur d'horaires (F-44)", () => {
  it("range les horaires par jour, dans l'ordre de la journée, et les remet à plat", () => {
    const week = weekHours([
      { weekday: 1, start: "13:30", end: "17:30" },
      { weekday: 1, start: "08:00", end: "12:00" },
      { weekday: 6, start: "08:00", end: "12:00" },
    ]);
    expect(week[1]).toEqual([
      { start: "08:00", end: "12:00" },
      { start: "13:30", end: "17:30" },
    ]);
    expect(week[2]).toEqual([]);
    expect(hoursOfWeek(week)).toEqual([
      { weekday: 1, start: "08:00", end: "12:00" },
      { weekday: 1, start: "13:30", end: "17:30" },
      { weekday: 6, start: "08:00", end: "12:00" },
    ]);
  });

  it("propose des modèles valides", () => {
    expect(weeklyMinutes(HOURS_PRESETS.semaine)).toBe(5 * 8 * 60);
    expect(weeklyMinutes(HOURS_PRESETS.samedi)).toBe(5 * 8 * 60 + 4 * 60);
    expect(weeklyMinutes(HOURS_PRESETS.continue)).toBe(5 * 8.5 * 60);
    expect(HOURS_PRESETS.vide).toEqual([]);
    for (const preset of Object.values(HOURS_PRESETS)) expect(hoursErrors(preset)).toBeNull();
  });

  it("ajoute une plage une heure après la dernière, pour deux heures", () => {
    expect(nextDayRange([])).toEqual({ start: "08:00", end: "10:00" });
    expect(nextDayRange([{ start: "08:00", end: "12:00" }])).toEqual({
      start: "13:00",
      end: "15:00",
    });
    expect(nextDayRange([{ start: "18:00", end: "22:30" }])).toEqual({
      start: "21:00",
      end: "23:00",
    });
  });

  it("recopie le lundi du mardi au vendredi, sans toucher au week-end", () => {
    const week = copyMondayToWeekdays(
      weekHours([
        ...HOURS_PRESETS.continue.slice(0, 1),
        { weekday: 6, start: "09:00", end: "11:00" },
      ]),
    );
    for (const d of [1, 2, 3, 4, 5] as const)
      expect(week[d]).toEqual([{ start: "07:30", end: "16:00" }]);
    expect(week[6]).toEqual([{ start: "09:00", end: "11:00" }]);
    const tuesday = week[2][0];
    if (tuesday) tuesday.start = "08:00";
    expect(week[1][0]?.start).toBe("07:30");
  });
});

describe("agenda idéal : durées, jours de travaux, créneaux proposés, répétition (F-200)", () => {
  const from = new Date("2026-11-30T00:00:00+01:00");
  const to = new Date("2026-12-07T00:00:00+01:00");
  const chantier = {
    chantierId: "c1",
    status: "planifie",
    title: "Salle de bains",
    codePostal: "06160",
    villeNom: "Juan-les-Pins",
    appointmentAt: null,
    startAt: "2026-11-30T07:00:00Z",
  };

  it("donne aux visites leur vraie durée", () => {
    const [item] = agendaItemsFrom({
      chantiers: [
        {
          ...chantier,
          status: "rdv_planifie",
          appointmentAt: "2026-12-01T13:00:00Z",
          appointmentMinutes: 90,
          startAt: null,
        },
      ],
      blocked: [],
      from,
      to,
    });
    expect(item).toMatchObject({ kind: "visite", durationMinutes: 90 });
  });

  it("affiche chaque jour de travaux avec son rang, à la place du démarrage", () => {
    const items = agendaItemsFrom({
      chantiers: [chantier],
      blocked: [],
      workSlots: [
        {
          id: "w2",
          chantierId: "c1",
          startsAt: "2026-12-01T07:00:00Z",
          endsAt: "2026-12-01T11:00:00Z",
        },
        {
          id: "w1",
          chantierId: "c1",
          startsAt: "2026-11-30T07:00:00Z",
          endsAt: "2026-11-30T11:00:00Z",
        },
        // Troisième jour hors de la semaine : compté dans le total, pas affiché.
        {
          id: "w3",
          chantierId: "c1",
          startsAt: "2026-12-08T07:00:00Z",
          endsAt: "2026-12-08T15:00:00Z",
        },
        // Jour d'un chantier inconnu (non attribué à cet ouvrier) : ignoré.
        {
          id: "wx",
          chantierId: "cx",
          startsAt: "2026-12-02T07:00:00Z",
          endsAt: "2026-12-02T08:00:00Z",
        },
      ],
      from,
      to,
    });
    expect(items.map((i) => [i.id, i.kind, i.durationMinutes, i.workDay])).toEqual([
      ["chantier-w1", "chantier", 240, { index: 1, count: 3 }],
      ["chantier-w2", "chantier", 240, { index: 2, count: 3 }],
    ]);
    expect(items[0]).toMatchObject({
      title: "Salle de bains",
      place: "06160 Juan-les-Pins",
      chantierId: "c1",
    });
  });

  it("garde le démarrage d'un chantier sans jours de travaux", () => {
    const items = agendaItemsFrom({ chantiers: [chantier], blocked: [], workSlots: [], from, to });
    expect(items.map((i) => i.kind)).toEqual(["demarrage"]);
  });

  it("montre les créneaux proposés au client tant qu'il n'a pas choisi", () => {
    const items = agendaItemsFrom({
      chantiers: [],
      blocked: [],
      proposals: [
        {
          id: "p1",
          requestId: "r1",
          slots: ["2026-12-03T08:00:00Z", "2026-12-03T13:00:00Z", "2026-12-09T08:00:00Z"],
          title: "Peinture salon",
          place: "06400 Cannes",
        },
      ],
      from,
      to,
    });
    expect(items.map((i) => [i.id, i.kind, i.requestId, i.durationMinutes])).toEqual([
      ["propose-p1-0", "propose", "r1", 60],
      ["propose-p1-1", "propose", "r1", 60],
    ]);
  });

  it("répète chaque semaine un créneau perso jusqu'à sa date de fin, à heure fixe malgré l'heure d'hiver", () => {
    const items = agendaItemsFrom({
      chantiers: [],
      blocked: [
        {
          id: "b1",
          // Lundi 19 octobre 2026, 17 h 30 – 18 h 30 à Paris (heure d'été).
          startsAt: "2026-10-19T15:30:00Z",
          endsAt: "2026-10-19T16:30:00Z",
          label: "Point P",
          place: "Antibes",
          repeatUntil: "2026-12-14",
        },
      ],
      from,
      to,
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: "b1~2026-11-30",
      kind: "creneau",
      // 17 h 30 à Paris en heure d'hiver.
      start: "2026-11-30T16:30:00.000Z",
      durationMinutes: 60,
      title: "Point P",
      place: "Antibes",
      seriesId: "b1",
      repeatUntil: "2026-12-14",
    });
  });

  it("n'invente pas d'occurrence après la date de fin", () => {
    expect(
      agendaItemsFrom({
        chantiers: [],
        blocked: [
          {
            id: "b1",
            startsAt: "2026-10-19T15:30:00Z",
            endsAt: "2026-10-19T16:30:00Z",
            label: null,
            repeatUntil: "2026-11-29",
          },
        ],
        from,
        to,
      }),
    ).toEqual([]);
  });

  it("saute un jour retiré de la série (« Supprimer ce jour »)", () => {
    const slot = {
      id: "b1",
      startsAt: "2026-10-19T15:30:00Z",
      endsAt: "2026-10-19T16:30:00Z",
      label: null,
      repeatUntil: "2026-12-14",
    };
    const blocked = [
      {
        id: "b1",
        startsAt: "2026-10-19T15:30:00Z",
        endsAt: "2026-10-19T16:30:00Z",
        label: null,
        repeatUntil: "2026-12-14",
        skippedDates: ["2026-11-30"],
      },
    ];
    expect(agendaItemsFrom({ chantiers: [], blocked, from, to })).toEqual([]);
    expect(
      agendaItemsFrom({
        chantiers: [],
        blocked: [{ ...slot, skippedDates: ["2026-11-23"] }],
        from,
        to,
      }).map((i) => i.id),
    ).toEqual(["b1~2026-11-30"]);
  });
});

describe("la semaine d'un coup d'œil (F-454)", () => {
  it("regroupe les jours qui se suivent avec les mêmes horaires", () => {
    const groups = hoursGroups(weekHours(HOURS_PRESETS.samedi));
    expect(groups.map(({ from, to }) => [from, to])).toEqual([
      [1, 5],
      [6, 6],
    ]);
    // Mercredi fermé : deux groupes, jamais « lundi à vendredi ».
    const closed = weekHours(HOURS_PRESETS.semaine.filter((h) => h.weekday !== 3));
    expect(hoursGroups(closed).map(({ from, to }) => [from, to])).toEqual([
      [1, 2],
      [4, 5],
    ]);
    expect(hoursGroups(weekHours([]))).toEqual([]);
  });

  it("dessine la journée avec une heure de marge, sans dépasser minuit", () => {
    expect(hoursSpan(HOURS_PRESETS.semaine)).toEqual({ start: 7 * 60, end: 19 * 60 });
    expect(hoursSpan([{ weekday: 1, start: "00:15", end: "23:45" }])).toEqual({
      start: 0,
      end: 24 * 60,
    });
    expect(hoursSpan([])).toEqual({ start: 7 * 60, end: 19 * 60 });
  });
});
