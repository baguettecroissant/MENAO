import { PencilTick, RealObject, STEP_OBJECTS } from "@/components/objects/objects";

const card = "rounded-card border border-border bg-surface p-5 shadow-card sm:p-6";

type Item = readonly [title: string, text: string];

/** « Comment ça marche » : trois étapes, chacune avec son objet (accueil et « Démarrer un chantier »). */
export function StepsCard({
  title,
  items,
  stacked = false,
}: {
  title: string;
  items: readonly Item[];
  /** L'une sous l'autre, dans une colonne étroite. */
  stacked?: boolean;
}) {
  return (
    <section aria-labelledby="comment" className={card}>
      <h2 id="comment" className="text-lg font-bold tracking-tight">
        {title}
      </h2>
      <ol className={`mt-4 grid gap-5 ${stacked ? "" : "sm:grid-cols-3 sm:gap-6"}`}>
        {items.map(([name, text], i) => (
          <li
            key={name}
            className={`flex items-start gap-4 ${stacked ? "" : "sm:flex-col sm:gap-3"}`}
          >
            <RealObject
              name={STEP_OBJECTS[i]!}
              className={stacked ? "size-16" : "size-16 sm:size-[5.5rem]"}
            />
            <div className="flex flex-col gap-1.5">
              <h3 className="flex items-baseline gap-2 font-sans text-base font-bold">
                <span aria-hidden="true" className="text-primary-strong tabular-nums">
                  {i + 1}
                </span>
                {name}
              </h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** « Vos garanties » : une ligne par garantie, cochée au crayon. */
export function GuaranteesCard({
  title,
  items,
  wide = false,
}: {
  title: string;
  items: readonly Item[];
  /** Côte à côte dès que la place le permet. */
  wide?: boolean;
}) {
  return (
    <section aria-labelledby="garanties" className={`flex flex-col gap-4 ${card}`}>
      <h2 id="garanties" className="text-lg font-bold tracking-tight">
        {title}
      </h2>
      <ul className={`grid gap-4 ${wide ? "xl:grid-cols-3 xl:gap-6" : ""}`}>
        {items.map(([name, text]) => (
          <li key={name} className="flex items-start gap-3">
            <PencilTick className="mt-0.5 w-[1.375rem]" />
            <span className="flex flex-col gap-0.5">
              <b className="text-[0.875rem] font-semibold">{name}</b>
              <span className="text-[0.8125rem] leading-snug text-muted-foreground">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
