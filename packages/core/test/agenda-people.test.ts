import { describe, expect, it } from "vitest";
import type { AgendaItemKind } from "../src/agenda";
import { AGENDA_MINE, agendaPeople, agendaPersonFor, parseAgendaTeam } from "../src/agenda-people";

const context = {
  equipe: {
    patron: { user_id: "patron", prenom: "Marc" },
    membres: [
      { user_id: "chef", prenom: "Léa", role: "chef" },
      { user_id: "ouvrier", prenom: null, role: "ouvrier" },
      { user_id: "inconnu", prenom: "X", role: "autre" },
    ],
    attributions: [
      { chantier_id: "c1", user_id: "chef" },
      { chantier_id: "c1", user_id: "ouvrier" },
      { chantier_id: "c2", user_id: "ouvrier" },
    ],
  },
};
const item = (kind: AgendaItemKind, chantierId: string | null = null) => ({ kind, chantierId });
const people = (selfId: string) => {
  const team = parseAgendaTeam(context, selfId);
  if (!team) throw new Error("équipe attendue");
  return agendaPeople(team);
};

describe("agenda de l'entreprise et du patron (F-493, ADR 0654)", () => {
  it("lit l'équipe ; rien pour un ouvrier ou un patron seul", () => {
    expect(parseAgendaTeam(context, "patron")?.members).toEqual([
      { userId: "chef", name: "Léa", role: "chef" },
      { userId: "ouvrier", name: "", role: "ouvrier" },
    ]);
    expect(parseAgendaTeam({ equipe: null }, "ouvrier")).toBeNull();
    expect(parseAgendaTeam({ equipe: { ...context.equipe, membres: [] } }, "patron")).toBeNull();
    expect(parseAgendaTeam(null, null)).toBeNull();
  });

  it("« Mes rendez-vous » du patron : ses créneaux et ce qui n'est attribué à personne", () => {
    const mine = agendaPersonFor(people("patron"), AGENDA_MINE);
    expect(mine?.name).toBe("Marc");
    expect(mine?.has(item("creneau"))).toBe(true);
    expect(mine?.has(item("occupe"))).toBe(true);
    expect(mine?.has(item("propose"))).toBe(true);
    expect(mine?.has(item("visite", "c3"))).toBe(true);
    expect(mine?.has(item("chantier", "c1"))).toBe(false);
  });

  it("« Mes rendez-vous » d'un chef d'équipe : ses chantiers, jamais les créneaux du patron", () => {
    const mine = agendaPersonFor(people("chef"), AGENDA_MINE);
    expect(mine?.name).toBe("Léa");
    expect(mine?.has(item("chantier", "c1"))).toBe(true);
    expect(mine?.has(item("chantier", "c2"))).toBe(false);
    expect(mine?.has(item("creneau"))).toBe(false);
  });

  it("toute l'entreprise par défaut, et quand la personne gardée a quitté l'équipe", () => {
    const all = people("patron");
    expect(agendaPersonFor(all, null)).toBeNull();
    expect(agendaPersonFor(all, "")).toBeNull();
    expect(agendaPersonFor(all, "parti")).toBeNull();
    expect(agendaPersonFor(null, AGENDA_MINE)).toBeNull();
    expect(agendaPersonFor(all, "ouvrier")?.key).toBe("ouvrier");
  });
});
