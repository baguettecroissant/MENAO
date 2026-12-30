import {
  addDays,
  memberName,
  parisDateTime,
  parisToday,
  type TeamDay,
  type TeamInstruction,
  type WeatherDay,
} from "@menao/core";

/** Journée de l'équipe et météo (F-487, ADR 0648), comme sur le site : ce que l'écran en montre. */

/** Le temps de finir la journée, puis l'écran regarde demain. */
const EVENING = 17 * 60;
export const isEvening = (now: Date): boolean => parisDateTime(now).minutes >= EVENING;

/** Un jour lu ; les journées gardées sur le téléphone peuvent dater d'hier. */
export const dayOn = (days: readonly TeamDay[], date: string): TeamDay | undefined =>
  days.find((d) => d.date === date);

/** Aujourd'hui tant que la journée n'est pas finie, demain ensuite. */
export function comingWeather(
  days: readonly WeatherDay[] | null | undefined,
  now: Date,
): { day: WeatherDay; tomorrow: boolean } | null {
  const today = parisToday(now);
  const day = isEvening(now) ? undefined : days?.find((d) => d.date === today);
  if (day) return { day, tomorrow: false };
  const next = days?.find((d) => d.date === addDays(today, 1));
  return next ? { day: next, tomorrow: true } : null;
}

export type InstructionPerson = {
  userId: string;
  name: string;
  /** Chantiers où la personne travaille ces jours-ci. */
  sites: { id: string; title: string }[];
};

/** Personnes à qui donner une consigne, avec leurs chantiers d'aujourd'hui et de demain. */
export const instructionPeople = (days: readonly TeamDay[]): InstructionPerson[] =>
  (days[0]?.members ?? [])
    .filter((m) => !m.me)
    .map((m) => ({
      userId: m.userId,
      name: m.firstName ?? memberName(m),
      sites: [
        ...new Map(
          days
            .flatMap((d) => d.members.filter((x) => x.userId === m.userId))
            .flatMap((x) => x.works.map((w) => [w.chantierId, w.title] as const)),
        ),
      ].map(([id, title]) => ({ id, title })),
    }));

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
