/**
 * La journée de l'équipe (F-487, ADR 0648) : qui est où, et les consignes de chacun. Le patron et
 * les chefs voient tout le monde, un ouvrier se voit seul.
 */
import { minutesToTime, parisDateTime } from "./agenda";
import { agentDay, agentTime } from "./space-agent-values";

export const INSTRUCTION_MAX = 600;
export const INSTRUCTION_NOTE_MAX = 300;

export type TeamInstruction = {
  id: string;
  text: string;
  dueOn: string;
  doneAt: string | null;
  /** Mot laissé en cochant. */
  note: string | null;
  chantierId: string | null;
  chantier: string | null;
  /** Prénom de qui l'a donnée. */
  from: string | null;
};
export type TeamWork = {
  chantierId: string;
  kind: "travaux" | "demarrage" | "rdv";
  start: string;
  end: string | null;
  title: string;
  address: string | null;
  postalCode: string | null;
  town: string | null;
};
export type TeamMemberDay = {
  userId: string;
  firstName: string | null;
  lastName: string | null;
  role: "chef" | "ouvrier";
  me: boolean;
  works: TeamWork[];
  instructions: TeamInstruction[];
};
export type TeamDay = { date: string; members: TeamMemberDay[] };

type Raw = Record<string, unknown>;
const record = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.map(record) : []);
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

function parseInstruction(r: Raw): TeamInstruction[] {
  const [id, body, dueOn] = [text(r.id), text(r.texte), text(r.pour_le)];
  return id && body && dueOn
    ? [
        {
          id,
          text: body,
          dueOn,
          doneAt: text(r.fait_le),
          note: text(r.mot),
          chantierId: text(r.chantier_id),
          chantier: text(r.chantier),
          from: text(r.de),
        },
      ]
    : [];
}

/** `null` : base pas encore à jour, ou pas un compte d'artisan. */
export function parseTeamDays(raw: unknown): TeamDay[] | null {
  if (!Array.isArray(raw)) return null;
  return list(raw).flatMap((d) => {
    const date = text(d.jour);
    if (!date) return [];
    return [
      {
        date,
        members: list(d.personnes).flatMap((p) => {
          const userId = text(p.user_id);
          if (!userId) return [];
          return [
            {
              userId,
              firstName: text(p.prenom),
              lastName: text(p.nom),
              role: p.role === "chef" ? ("chef" as const) : ("ouvrier" as const),
              me: p.moi === true,
              works: list(p.travaux).flatMap((w): TeamWork[] => {
                const [chantierId, start] = [text(w.chantier_id), text(w.debut)];
                return chantierId && start
                  ? [
                      {
                        chantierId,
                        kind: w.genre === "rdv" || w.genre === "demarrage" ? w.genre : "travaux",
                        start,
                        end: text(w.fin),
                        title: text(w.titre) ?? "Chantier",
                        address: text(w.adresse),
                        postalCode: text(w.code_postal),
                        town: text(w.ville),
                      },
                    ]
                  : [];
              }),
              instructions: list(p.consignes).flatMap(parseInstruction),
            },
          ];
        }),
      },
    ];
  });
}

export type SiteInstruction = TeamInstruction & {
  userId: string;
  firstName: string | null;
  me: boolean;
};
/** Consignes d'un chantier (`chantier_instructions`). */
export const parseSiteInstructions = (raw: unknown): SiteInstruction[] =>
  list(raw).flatMap((r) => {
    const userId = text(r.user_id);
    return userId
      ? parseInstruction(r).map((i) => ({
          ...i,
          userId,
          firstName: text(r.prenom),
          me: r.moi === true,
        }))
      : [];
  });

export const memberName = (m: { firstName: string | null; lastName: string | null }) =>
  [m.firstName, m.lastName].filter(Boolean).join(" ") || "Membre sans nom";

/** « 8 h ». */
export const workTime = (iso: string) =>
  agentTime(minutesToTime(parisDateTime(new Date(iso)).minutes));

/** « 12 rue des Lilas, 06000 Nice ». */
export const workPlace = (w: Pick<TeamWork, "address" | "postalCode" | "town">) =>
  [w.address, [w.postalCode, w.town].filter(Boolean).join(" ")].filter(Boolean).join(", ") || null;

export const openInstructions = (m: Pick<TeamMemberDay, "instructions">) =>
  m.instructions.filter((i) => !i.doneAt);

/** Ce que l'assistante lit de l'équipe. */
export function agentTeamText(
  days: readonly TeamDay[],
  today: string,
  ref: (kind: "equipier" | "consigne" | "chantier", id: string) => string,
): string {
  if (!days.some((d) => d.members.length)) {
    return "Personne d'autre dans l'équipe. Il peut inviter quelqu'un depuis Réglages, Équipe.";
  }
  return days
    .map((d) =>
      [
        `${agentDay(d.date, today)} (${d.date}) :`,
        ...d.members.map((m) =>
          [
            `- [${ref("equipier", m.userId)}] ${m.me ? "Lui-même" : memberName(m)}, ${m.role === "chef" ? "chef d'équipe" : "ouvrier"} : ${
              m.works
                .map(
                  (w) =>
                    `${workTime(w.start)} ${w.kind === "rdv" ? "visite" : "travaux"} « ${w.title} » [${ref("chantier", w.chantierId)}]${w.town ? ` à ${w.town}` : ""}`,
                )
                .join(" ; ") || "rien de prévu"
            }`,
            ...m.instructions.map(
              (i) =>
                `  consigne [${ref("consigne", i.id)}] « ${i.text} »${i.dueOn < d.date ? `, demandée pour ${agentDay(i.dueOn, today)}` : ""} : ${i.doneAt ? "faite" : "pas faite"}${i.note ? `, son mot : « ${i.note} »` : ""}`,
            ),
          ].join("\n"),
        ),
      ].join("\n"),
    )
    .join("\n");
}

/** Même ordre qu'à l'ouverture du mot à laisser : la ligne ne file pas sous le clavier. */
export function inOrder<T extends Pick<TeamInstruction, "id">>(
  items: readonly T[],
  ids: readonly string[],
): T[] {
  const rank = (item: T) => {
    const at = ids.indexOf(item.id);
    return at < 0 ? ids.length : at;
  };
  return [...items].sort((a, b) => rank(a) - rank(b));
}
