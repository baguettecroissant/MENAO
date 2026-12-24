import "./city-sign.css";

/** Les noms longs passent à la ligne au trait d'union le plus proche du milieu. */
function cutOf(name: string): number {
  if (name.length <= 14) return 0;
  const middle = name.length / 2;
  const cuts = [...name.matchAll(/-/g)].map((match) => match.index + 1);
  return cuts.reduce((best, cut) => {
    return Math.abs(cut - middle) <= Math.abs(best - middle) ? cut : best;
  }, 0);
}

/** Panneau d'entrée d'agglomération, comme au bord de la route (F-03). */
export function CitySign({ name }: { name: string }) {
  const cut = cutOf(name);
  return (
    <h2 className="cs-sign">
      <span className="cs-plate">
        {cut > 0 ? (
          <>
            {name.slice(0, cut)}
            <span className="cs-line">{name.slice(cut)}</span>
          </>
        ) : (
          name
        )}
      </span>
    </h2>
  );
}
