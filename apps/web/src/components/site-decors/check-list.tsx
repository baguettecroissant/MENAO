import { frenchSpacing } from "@/lib/site/typography";
import { InView } from "../pro-landing/in-view";

const MARKS = {
  yes: ["M4 12.5l5.2 5.2L20 6.8"],
  no: ["M6 6l12 12", "M18 6L6 18"],
} as const;

/** Liste à filets dont les coches (ou les croix) se tracent une à une à l'arrivée à l'écran. */
export function CheckList({
  title,
  items,
  mark = "yes",
}: {
  title?: string;
  items: readonly string[];
  mark?: keyof typeof MARKS;
}) {
  return (
    <InView amount={0.3}>
      {title && (
        <h3 className="mb-5 text-2xl font-bold tracking-tight lg:mb-7 lg:text-3xl">
          {frenchSpacing(title)}
        </h3>
      )}
      <ul>
        {items.map((item, i) => (
          <li
            key={item}
            className="flex gap-4 border-t border-foreground/14 py-4 text-lg leading-snug font-medium lg:gap-5 lg:py-5 lg:text-xl"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`mt-0.5 size-6 shrink-0 ${mark === "yes" ? "stroke-primary" : "stroke-danger"}`}
            >
              {MARKS[mark].map((path, k) => (
                <path
                  key={path}
                  d={path}
                  pathLength={1}
                  className="pl-draw"
                  style={{ "--d": 180 + i * 170 + k * 120, "--t": "0.45s" } as React.CSSProperties}
                />
              ))}
            </svg>
            <span className="text-pretty">{frenchSpacing(item)}</span>
          </li>
        ))}
      </ul>
    </InView>
  );
}
