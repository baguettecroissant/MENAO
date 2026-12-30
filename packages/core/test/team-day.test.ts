import { describe, expect, it } from "vitest";
import {
  agentTeamText,
  openInstructions,
  parseSiteInstructions,
  parseTeamDays,
} from "../src/team-day";

const RAW = [
  {
    jour: "2027-01-05",
    personnes: [
      {
        user_id: "u1",
        prenom: "Karim",
        nom: "Benali",
        role: "ouvrier",
        moi: false,
        travaux: [
          {
            chantier_id: "c1",
            genre: "travaux",
            debut: "2027-01-05T07:00:00Z",
            fin: "2027-01-05T16:00:00Z",
            titre: "Salle de bain",
            adresse: "12 rue des Lilas",
            code_postal: "06000",
            ville: "Nice",
          },
        ],
        consignes: [
          {
            id: "i1",
            texte: "Prends le perforateur",
            pour_le: "2027-01-04",
            fait_le: null,
            mot: null,
          },
          {
            id: "i2",
            texte: "Bâche",
            pour_le: "2027-01-05",
            fait_le: "2027-01-05T10:00:00Z",
            mot: "Manque du ruban",
          },
        ],
      },
      {
        user_id: "u2",
        prenom: null,
        nom: null,
        role: "chef",
        moi: true,
        travaux: [],
        consignes: [],
      },
    ],
  },
];

describe("journée de l'équipe", () => {
  it("lit qui est où, avec les consignes", () => {
    const [day] = parseTeamDays(RAW) ?? [];
    const karim = day?.members[0];
    expect(karim?.works[0]).toMatchObject({
      title: "Salle de bain",
      town: "Nice",
      kind: "travaux",
    });
    expect(karim && openInstructions(karim).map((i) => i.id)).toEqual(["i1"]);
    expect(day?.members[1]?.me).toBe(true);
    expect(parseTeamDays({ code: "42501" })).toBeNull();
    expect(parseSiteInstructions([{ id: "i1", texte: "x", pour_le: "2027-01-05" }])).toEqual([]);
  });
  it("le dit à l'assistante, avec les repères", () => {
    const said = agentTeamText(parseTeamDays(RAW) ?? [], "2027-01-05", (k, id) => `${k}:${id}`);
    expect(said).toContain(
      "Karim Benali, ouvrier : 8 h travaux « Salle de bain » [chantier:c1] à Nice",
    );
    expect(said).toContain("demandée pour lundi 4 janvier : pas faite");
    expect(said).toContain("son mot : « Manque du ruban »");
    expect(said).toContain("Lui-même, chef d'équipe : rien de prévu");
    expect(
      agentTeamText([{ date: "2027-01-05", members: [] }], "2027-01-05", (_, id) => id),
    ).toContain("inviter");
  });
});
