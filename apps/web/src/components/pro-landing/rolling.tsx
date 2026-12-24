import type { CSSProperties } from "react";

/**
 * Nombre à molettes (F-348) : chaque chiffre roule jusqu'à sa valeur, à l'arrivée du bloc à
 * l'écran (voir InView) ou quand la valeur change. Le vrai chiffre reste dans la page, transparent :
 * largeur, copie et lecture d'écran ne changent pas ; la molette est dessinée par le style.
 */
export function Rolling({
  value,
  proportional = false,
  className = "",
}: {
  value: string;
  /** Chiffres serrés à leur largeur : pour un très grand nombre qui ne change pas. */
  proportional?: boolean;
  className?: string;
}) {
  const characters = [...value];
  return (
    <span className={`${proportional ? "" : "tabular-nums"} ${className}`}>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true" className="whitespace-nowrap">
        {characters.map((character, i) => {
          // Rang compté depuis la fin : les unités gardent leur molette quand le nombre s'allonge.
          const rank = characters.length - i;
          return /\d/.test(character) ? (
            <span
              key={rank}
              className="pl-roll"
              style={{ "--n": Number(character), "--k": i } as CSSProperties}
            >
              {character}
            </span>
          ) : (
            <span key={rank}>{character}</span>
          );
        })}
      </span>
    </span>
  );
}
