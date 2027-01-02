import { OBJECTS } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import { FIELD_SPACE_PATH } from "@/lib/commercial/field-space";

const t = fr.appShell.spaceSwitch;

/**
 * Passage de l'administration à l'espace terrain, et retour (F-516, ADR 0675). Vrai lien, sans
 * préchargement : chaque espace a sa coque, et l'adresse du terrain referme une démo.
 */
export function SpaceSwitch({
  to,
  collapsed = false,
}: {
  to: "terrain" | "admin";
  collapsed?: boolean;
}) {
  return (
    <a
      href={to === "terrain" ? FIELD_SPACE_PATH : "/admin"}
      title={collapsed ? t[to] : undefined}
      aria-label={t[to]}
      className="wk-item focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none"
    >
      <span aria-hidden="true" className="wk-object">
        {/* eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4) */}
        <img src={OBJECTS[to === "terrain" ? "carte_routiere" : "cafe"].src} alt="" />
      </span>
      {!collapsed && <span>{t[to]}</span>}
    </a>
  );
}
