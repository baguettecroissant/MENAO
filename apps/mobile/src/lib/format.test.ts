import { describe, expect, it } from "vitest";
import {
  formatAgo,
  formatCents,
  formatCentsWhole,
  formatClock,
  formatDateNumeric,
  formatDay,
  formatDayAndTime,
  formatDayLabel,
  formatDayMonth,
  formatDayMonthNumeric,
  formatDayMonthShort,
  formatDuration,
  formatHour,
  formatListDate,
  formatMonthName,
  formatPhone,
  formatTime,
  formatWeekShort,
  formatWeekdayDay,
  isParisToday,
  formatSignedCentsWhole,
  parisDateTime,
} from "./format";

describe("mise en forme", () => {
  it("affiche les montants en euros à partir des centimes", () => {
    expect(formatCents(9185).replace(/\s/g, " ")).toBe("91,85 €");
    expect(formatCents(0).replace(/\s/g, " ")).toBe("0,00 €");
  });

  it("arrondit à l'euro les chiffres en bref et signe les écarts (lot 37)", () => {
    expect(formatCentsWhole(482000).replace(/\s/g, " ")).toBe("4 820 €");
    expect(formatCentsWhole(1801562).replace(/\s/g, " ")).toBe("18 016 €");
    expect(formatSignedCentsWhole(124000).replace(/\s/g, " ")).toBe("+1 240 €");
    expect(formatSignedCentsWhole(-98000).replace(/\s/g, " ")).toBe("\u2212980 €");
    expect(formatSignedCentsWhole(0).replace(/\s/g, " ")).toBe("0 €");
  });

  it("affiche les dates à l'heure de Paris", () => {
    expect(formatDateNumeric("2026-10-25T06:30:00Z")).toBe("25/10/2026");
    // Minuit et demi à Paris : encore le 24 octobre en temps universel.
    expect(formatDay("2026-10-24T22:30:00Z")).toBe("25 octobre 2026");
    expect(formatDayAndTime("2026-10-25T06:30:00Z")).toEqual({
      day: "dimanche 25 octobre",
      time: "07h30",
    });
  });

  it("dit depuis combien de temps", () => {
    const now = new Date("2026-10-13T12:00:00Z");
    expect(formatAgo("2026-10-13T11:59:40Z", now)).toBe("à l'instant");
    expect(formatAgo("2026-10-13T11:55:00Z", now)).toBe("il y a 5 min");
    expect(formatAgo("2026-10-13T09:00:00Z", now)).toBe("il y a 3\u00a0h");
    expect(formatAgo("2026-10-12T09:00:00Z", now)).toBe("hier");
    expect(formatAgo("2026-10-09T09:00:00Z", now)).toBe("il y a 4 jours");
    // Envoyé hier soir à 20 h : « hier », comme sur le site, et pas « il y a 18 h ».
    expect(formatAgo("2026-10-12T18:00:00Z", now)).toBe("hier");
    expect(formatAgo("2026-10-03T18:00:00Z", now)).toBe("il y a 10 jours");
  });

  it("sépare les jours d'une conversation, à l'heure de Paris", () => {
    const now = new Date("2026-10-13T12:00:00Z");
    expect(formatTime("2026-10-13T06:30:00Z")).toBe("08h30");
    expect(formatDayLabel("2026-10-13T06:30:00Z", now)).toBe("Aujourd'hui");
    // 23h30 à Paris le 12 octobre.
    expect(formatDayLabel("2026-10-12T21:30:00Z", now)).toBe("Hier");
    expect(formatDayLabel("2026-10-05T10:00:00Z", now)).toBe("lundi 5 octobre");
    // Une autre année : elle est dite.
    expect(formatDayLabel("2025-12-01T10:00:00Z", now)).toBe("lundi 1er décembre 2025");
  });

  it("jour même à l'heure de Paris (groupe « Aujourd'hui » des notifications)", () => {
    const now = new Date("2026-10-13T10:00:00Z");
    // 0h30 à Paris le 13 octobre : déjà aujourd'hui.
    expect(isParisToday("2026-10-12T22:30:00Z", now)).toBe(true);
    // 23h30 à Paris le 12 octobre : la veille.
    expect(isParisToday("2026-10-12T21:30:00Z", now)).toBe(false);
  });

  it("durées et mois du tableau de bord, comme sur le site", () => {
    const plain = (text: string) => text.replace(/\u00a0/g, " ");
    expect(plain(formatDuration(35))).toBe("35 min");
    expect(plain(formatDuration(135))).toBe("2 h 15");
    expect(plain(formatDuration(120))).toBe("2 h");
    expect(plain(formatDuration(27 * 60))).toBe("1 j 3 h");
    expect(formatMonthName("2026-09")).toBe("septembre");
  });

  it("pré-remplit la date et l'heure de Paris d'un instant", () => {
    // 07h30 UTC en octobre (heure d'été) : 09h30 à Paris.
    expect(parisDateTime("2026-10-20T07:30:00Z")).toEqual({ date: "2026-10-20", time: "09:30" });
    // 23h30 UTC le 31 décembre : déjà le 1er janvier à Paris.
    expect(parisDateTime("2026-12-31T23:30:00Z")).toEqual({ date: "2027-01-01", time: "00:30" });
  });
});

describe("dates de l'agenda", () => {
  it("affiche le jour et le mois, comme sur le site", () => {
    expect(formatDayMonth("2026-10-12")).toBe("12 octobre");
    expect(formatDayMonth("2026-11-01")).toBe("1er novembre");
  });

  it("abrège le jour et le mois au fil d'une phrase", () => {
    expect(formatDayMonthShort("2026-10-13")).toBe("mar. 13 oct.");
  });

  it("abrège le jour du prochain rendez-vous, heure de Paris", () => {
    expect(formatWeekdayDay("2026-11-10T08:00:00Z")).toBe("Mar. 10");
    expect(formatWeekdayDay("2026-11-09T23:30:00Z")).toBe("Mar. 10");
  });

  it("affiche le jour et le mois en chiffres, heure de Paris", () => {
    expect(formatDayMonthNumeric("2026-10-13T22:30:00Z")).toBe("14/10");
  });

  it("affiche une heure HH:MM", () => {
    expect(formatClock("09:00")).toBe("09h00");
    expect(formatClock("18:30:00")).toBe("18h30");
  });

  it("affiche les heures et la semaine de l'agenda « Nette »", () => {
    expect(formatHour("08:00")).toBe("8\u00a0h");
    expect(formatHour("10:30")).toBe("10\u00a0h\u00a030");
    expect(formatWeekShort("2026-11-09", "2026-11-15")).toBe("9 – 15 nov.");
    expect(formatWeekShort("2026-10-26", "2026-11-01")).toBe("26 oct. – 1er nov.");
  });

  it("date d'une ligne de messages et numéro de téléphone", () => {
    const now = new Date("2026-12-06T10:00:00Z"); // dimanche
    expect(formatListDate("2026-12-06T08:05:00Z", now)).toBe(formatTime("2026-12-06T08:05:00Z"));
    expect(formatListDate("2026-12-05T18:00:00Z", now)).toBe("Hier");
    expect(formatListDate("2026-12-04T18:00:00Z", now)).toBe("ven.");
    expect(formatListDate("2026-11-20T18:00:00Z", now)).toBe("20 nov.");
    expect(formatListDate("2025-11-20T18:00:00Z", now)).toBe("20/11/2025");
    expect(formatPhone("+33612345678")).toBe("06 12 34 56 78");
    expect(formatPhone("0612345678")).toBe("06 12 34 56 78");
    expect(formatPhone("+41 21 000 00 00")).toBe("+41 21 000 00 00");
  });
});
