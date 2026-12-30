"use client";

import {
  TEAM_GESTURES,
  TEAM_JOBS,
  TEAM_RIGHT_KEYS,
  isTeamGesture,
  nextTeamLevel,
  type MenaoRole,
  type TeamLevel,
  type TeamRightKey,
  type TeamRights,
} from "@menao/core";
import { useOptimistic, useState, useTransition } from "react";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { setTeamRight } from "@/lib/admin/staff-actions";

const t = fr.admin.team;

/**
 * Ce que chaque rôle peut faire (F-479, ADR 0640) : une case par rubrique (rien, voir, agir) et par
 * geste grave (oui ou non). La direction touche une case, le droit change tout de suite pour tout le
 * monde ; ses propres droits ne se règlent pas.
 */
export function TeamRightsTable({
  rights,
  members,
}: {
  rights: Record<MenaoRole, TeamRights>;
  /** Prénoms de l'équipe, par rôle. */
  members: Partial<Record<MenaoRole, string[]>>;
}) {
  const [shown, change] = useOptimistic(
    rights,
    (now, next: { role: MenaoRole; key: TeamRightKey; level: TeamLevel }) => ({
      ...now,
      [next.role]: { ...now[next.role], [next.key]: next.level },
    }),
  );
  const [, start] = useTransition();
  const [failed, setFailed] = useState(false);
  // L'ancien rôle « Vérification » ne s'affiche que si quelqu'un l'a encore.
  const roles: MenaoRole[] = [
    ...TEAM_JOBS,
    ...(members.verification ? ["verification" as const] : []),
  ];
  const press = (role: MenaoRole, key: TeamRightKey) => {
    const level = nextTeamLevel(key, shown[role][key]);
    setFailed(false);
    start(async () => {
      change({ role, key, level });
      const { error } = await setTeamRight(role, key, level);
      if (error) setFailed(true);
    });
  };
  return (
    <section className="ad-card">
      <div className="ad-card-head">
        <h2>{t.rights}</h2>
      </div>
      <p className="px-6 text-muted-foreground max-sm:px-4.5">{t.rightsHint}</p>
      {failed && (
        <div className="px-6 pt-3">
          <Alert tone="error">{t.failed}</Alert>
        </div>
      )}
      <div className="ad-rights">
        <table>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">{t.right}</span>
              </th>
              {roles.map((role) => (
                <th key={role} scope="col">
                  {t.jobs[role]}
                  <small>{members[role]?.join(" et ") ?? t.vacant}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TEAM_RIGHT_KEYS.map((key) => (
              <tr key={key} data-gesture={key === TEAM_GESTURES[0] || undefined}>
                <th scope="row">{t.keys[key]}</th>
                {roles.map((role) => {
                  const level = shown[role][key];
                  const label = (isTeamGesture(key) ? t.gesture : t.levels)[level] ?? "";
                  return (
                    <td key={role}>
                      <button
                        type="button"
                        disabled={role === "admin"}
                        data-level={level}
                        aria-label={t.cell(t.keys[key], t.jobs[role] ?? role, label)}
                        onClick={() => press(role, key)}
                        className="ad-level"
                      >
                        {label}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
