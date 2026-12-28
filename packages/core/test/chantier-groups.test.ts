import { describe, expect, it } from "vitest";
import {
  chantierGroup,
  chantierTask,
  groupChantiers,
  type GroupableChantier,
} from "../src/chantier-groups";
import { CHANTIER_STATUSES, type ChantierStatus } from "../src/chantier-state";

const now = new Date("2026-12-28T12:00:00Z");
const c = (status: ChantierStatus, more: Partial<GroupableChantier> = {}): GroupableChantier => ({
  status,
  appointment_at: null,
  start_at: null,
  ...more,
});

describe("chantiers rangés par qui doit agir (F-454)", () => {
  it("le geste attendu de l'artisan", () => {
    const past = "2026-12-20T09:00:00Z";
    const future = "2027-01-05T09:00:00Z";
    expect(chantierTask(c("rdv_planifie", { appointment_at: past }), now)).toBe("faire_devis");
    expect(chantierTask(c("rdv_planifie", { appointment_at: future }), now)).toBeNull();
    expect(chantierTask(c("rdv_planifie", { origin: "client" }), now)).toBe("faire_devis");
    expect(chantierTask(c("devis_en_revision"), now)).toBe("revoir_devis");
    expect(chantierTask(c("acompte_paye"), now)).toBe("fixer_date");
    expect(chantierTask(c("planifie"), now)).toBe("fixer_date");
    expect(chantierTask(c("planifie", { start_at: future }), now)).toBeNull();
    expect(chantierTask(c("reserves_a_lever"), now)).toBe("lever_reserves");
    // Client MENAO : c'est lui qui réceptionne ; client du carnet : l'artisan note la réception.
    expect(chantierTask(c("travaux_termines"), now)).toBeNull();
    expect(chantierTask(c("travaux_termines", { origin: "client" }), now)).toBe("noter_reception");
  });

  it("fin des travaux : le dernier jour posé, jamais dès le premier", () => {
    expect(chantierTask(c("en_cours"), now)).toBeNull();
    expect(chantierTask(c("en_cours", { works_end_at: "2027-01-07T16:00:00Z" }), now)).toBeNull();
    expect(chantierTask(c("en_cours", { works_end_at: "2026-12-28T16:00:00Z" }), now)).toBe(
      "declarer_fin",
    );
  });

  it("chaque état a son groupe", () => {
    expect(Object.fromEntries(CHANTIER_STATUSES.map((s) => [s, chantierGroup(c(s), now)]))).toEqual(
      {
        demande_envoyee: "en_cours",
        rdv_planifie: "en_cours",
        devis_envoye: "attente_client",
        devis_en_revision: "a_vous",
        devis_refuse: "termines",
        devis_signe: "attente_client",
        acompte_paye: "a_vous",
        planifie: "a_vous",
        en_cours: "en_cours",
        travaux_termines: "attente_client",
        reserves_a_lever: "a_vous",
        receptionne: "attente_client",
        cloture: "termines",
        en_litige: "en_cours",
        annule: "termines",
      },
    );
  });

  it("sans le droit de faire le geste, le chantier est simplement en cours", () => {
    expect(chantierGroup(c("acompte_paye"), now, () => false)).toBe("en_cours");
    expect(chantierGroup(c("travaux_termines", { origin: "client" }), now, () => false)).toBe(
      "attente_client",
    );
  });

  it("en cours : travaux d'abord, puis la date la plus proche", () => {
    const rows = [
      c("rdv_planifie", { appointment_at: "2027-01-19T08:30:00Z" }),
      c("planifie", { start_at: "2027-01-10T07:00:00Z" }),
      c("rdv_planifie", { appointment_at: "2026-12-29T16:30:00Z" }),
      c("en_cours", { works_end_at: "2027-01-07T16:00:00Z" }),
      c("cloture"),
    ];
    const groups = groupChantiers(rows, now);
    expect(groups.en_cours).toEqual([rows[3], rows[2], rows[1], rows[0]]);
    expect(groups.termines).toEqual([rows[4]]);
    expect(groups.a_vous).toEqual([]);
  });
});
