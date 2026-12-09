import { describe, expect, it } from "vitest";
import { requestAgendaDay, takeAgendaDay } from "./agenda-jump";

describe("retour dans l'agenda au jour enregistré (F-263)", () => {
  it("donne le jour une seule fois", () => {
    requestAgendaDay("2026-12-12", 1000);
    expect(takeAgendaDay(2000)).toBe("2026-12-12");
    expect(takeAgendaDay(3000)).toBeNull();
  });

  it("ignore une demande trop ancienne", () => {
    requestAgendaDay("2026-12-12", 0);
    expect(takeAgendaDay(120_000)).toBeNull();
  });
});
