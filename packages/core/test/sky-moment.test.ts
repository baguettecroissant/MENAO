import { describe, expect, it } from "vitest";
import { skyMoment, sunOverNice } from "../src/sky-moment";

const at = (iso: string) => new Date(iso);

describe("sunOverNice", () => {
  it("retrouve la hauteur du soleil à midi solaire, aux solstices et à l'équinoxe", () => {
    // Midi solaire à Nice : vers 11 h 33 UTC en juin, 11 h 29 en décembre, 11 h 38 en mars.
    expect(sunOverNice(at("2026-06-21T11:33:00Z")).altitude).toBeCloseTo(69.7, 0);
    expect(sunOverNice(at("2026-12-21T11:29:00Z")).altitude).toBeCloseTo(22.9, 0);
    expect(sunOverNice(at("2026-03-20T11:38:00Z")).altitude).toBeCloseTo(46.3, 0);
  });

  it("monte le matin, descend l'après-midi", () => {
    expect(sunOverNice(at("2026-12-24T09:00:00Z")).rising).toBe(true);
    expect(sunOverNice(at("2026-12-24T14:00:00Z")).rising).toBe(false);
  });

  it("place le lever et le coucher aux heures de Nice", () => {
    // 24 décembre : lever à 8 h 00, coucher à 16 h 58 (UTC + 1), à un degré près.
    expect(Math.abs(sunOverNice(at("2026-12-24T07:00:00Z")).altitude + 0.8)).toBeLessThan(1);
    expect(Math.abs(sunOverNice(at("2026-12-24T15:58:00Z")).altitude + 0.8)).toBeLessThan(1);
    // 21 juin : lever à 5 h 48, coucher à 21 h 15 (UTC + 2).
    expect(Math.abs(sunOverNice(at("2026-06-21T03:48:00Z")).altitude + 0.8)).toBeLessThan(1);
    expect(Math.abs(sunOverNice(at("2026-06-21T19:15:00Z")).altitude + 0.8)).toBeLessThan(1);
  });
});

describe("skyMoment", () => {
  it("suit la journée de Noël à Nice", () => {
    expect(skyMoment(at("2026-12-25T03:00:00+01:00"))).toBe("night");
    expect(skyMoment(at("2026-12-25T08:05:00+01:00"))).toBe("dawn");
    expect(skyMoment(at("2026-12-25T12:00:00+01:00"))).toBe("day");
    expect(skyMoment(at("2026-12-25T16:50:00+01:00"))).toBe("evening");
    expect(skyMoment(at("2026-12-25T18:30:00+01:00"))).toBe("night");
  });

  it("garde le jour plus longtemps en été", () => {
    expect(skyMoment(at("2026-07-14T06:00:00+02:00"))).toBe("dawn");
    expect(skyMoment(at("2026-07-14T19:30:00+02:00"))).toBe("day");
    expect(skyMoment(at("2026-07-14T21:00:00+02:00"))).toBe("evening");
    expect(skyMoment(at("2026-07-14T23:00:00+02:00"))).toBe("night");
  });

  it("ne dépend pas du fuseau de l'appareil", () => {
    // Même instant, écrit à l'heure de Paris et à celle de l'île Maurice.
    expect(skyMoment(at("2026-12-25T12:00:00+01:00"))).toBe(
      skyMoment(at("2026-12-25T15:00:00+04:00")),
    );
  });
});
