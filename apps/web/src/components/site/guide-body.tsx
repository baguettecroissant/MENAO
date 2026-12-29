import { Fragment, type ReactNode } from "react";
import { CircleAlert, Sparkles } from "lucide-react";
import type { GuideBlock } from "@/content/guides";
import { frenchSpacing } from "@/lib/site/typography";
import { DecisionFigure, DocumentFigure, FlowFigure, PeriodsFigure } from "./guide-figures";
import { RichText } from "./rich-text";

/** Présentation : la page du site, ou le guide de l'espace commercial (cartes de l'application). */
const LOOKS = {
  site: {
    body: "gap-5 text-[1.0625rem] leading-[1.65] lg:gap-6 lg:text-[1.1875rem]",
    title: "ga-title pt-7 first:pt-0 lg:pt-10",
    table: "rounded-2xl border-foreground/14",
    note: { menao: "ga-note mt-3", warning: "ga-note mt-3" },
    noteTitle: "text-lg font-bold tracking-tight lg:text-xl",
    noteIcon: "hidden",
  },
  app: {
    body: "gap-5 text-[1.0625rem] leading-relaxed",
    title:
      "scroll-mt-24 pt-6 text-[1.5rem] leading-tight font-bold tracking-tight text-balance sm:text-[1.75rem]",
    table: "rounded-card border-border shadow-card",
    note: {
      menao: "gap-3 rounded-card border border-primary-soft bg-primary-softer p-5 text-[0.9375rem]",
      warning: "gap-3 rounded-card border border-warning/30 bg-warning-soft p-5 text-[0.9375rem]",
    },
    noteTitle: "font-semibold",
    noteIcon: "",
  },
} as const;

/**
 * Corps d'un guide (ADR 0135) : intertitres ancrés, paragraphes, listes, tableaux, encadrés et
 * schémas (ADR 0150).
 */
export function GuideBody({
  blocks,
  look = "app",
  checkList,
}: {
  blocks: readonly GuideBlock[];
  look?: keyof typeof LOOKS;
  /** Rend les listes à cocher du guide des commerciaux (F-464) ; sinon, une liste ordinaire. */
  checkList?: (name: string, items: readonly string[]) => ReactNode;
}) {
  const style = LOOKS[look];
  return (
    <div className={`flex flex-col text-foreground/90 ${style.body}`}>
      {blocks.map((block, i) => {
        switch (block.type) {
          case "h2":
            return (
              <h2 key={block.id} id={block.id} className={`text-foreground ${style.title}`}>
                {frenchSpacing(block.text)}
              </h2>
            );
          case "p":
            return (
              <p key={i} className="text-pretty">
                <RichText text={block.text} />
              </p>
            );
          case "list": {
            if (block.check && checkList)
              return <Fragment key={i}>{checkList(block.check, block.items)}</Fragment>;
            const Tag = block.ordered ? "ol" : "ul";
            return (
              <Tag
                key={i}
                className={`flex flex-col gap-2 pl-6 ${block.ordered ? "list-decimal" : "list-disc"} marker:text-primary`}
              >
                {block.items.map((item) => (
                  <li key={item} className="pl-1 text-pretty">
                    <RichText text={item} />
                  </li>
                ))}
              </Tag>
            );
          }
          case "table": {
            // Guide des conseillers, au téléphone : trois colonnes serrées ne se lisent pas devant un
            // artisan ; chaque ligne devient une carte (F-462).
            const cards = look === "app" && block.head.length > 2;
            return (
              <Fragment key={i}>
                {cards && (
                  <ul aria-label={block.caption} className="flex flex-col gap-3 sm:hidden">
                    {block.rows.map((row) => (
                      <li
                        key={row.join("|")}
                        className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card"
                      >
                        <p className="text-[1.125rem] leading-snug font-bold text-foreground">
                          {frenchSpacing(row[0] ?? "")}
                        </p>
                        {row.slice(1).map((cell, c) => (
                          <p key={c} className="text-base leading-normal">
                            <span className="block text-sm font-semibold text-primary-strong">
                              {frenchSpacing(block.head[c + 1] ?? "")}
                            </span>
                            <RichText text={cell} />
                          </p>
                        ))}
                      </li>
                    ))}
                  </ul>
                )}
                <div
                  role="group"
                  aria-label={block.caption}
                  tabIndex={0}
                  className={`overflow-x-auto border bg-surface ${style.table} ${cards ? "max-sm:hidden" : ""}`}
                >
                  <table className="w-full border-collapse text-left text-sm sm:text-[0.9375rem]">
                    <caption className="sr-only">{block.caption}</caption>
                    <thead className="bg-primary-softer text-sm text-primary-strong">
                      <tr>
                        {block.head.map((cell) => (
                          <th key={cell} scope="col" className="px-3 py-3 font-semibold sm:px-4">
                            {frenchSpacing(cell)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {block.rows.map((row) => (
                        <tr key={row.join("|")}>
                          {row.map((cell, c) =>
                            c === 0 ? (
                              <th
                                key={c}
                                scope="row"
                                className="px-3 py-3 align-top font-medium text-foreground sm:px-4"
                              >
                                {frenchSpacing(cell)}
                              </th>
                            ) : (
                              <td key={c} className="px-3 py-3 align-top text-pretty sm:px-4">
                                <RichText text={cell} />
                              </td>
                            ),
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Fragment>
            );
          }
          case "periods":
            return <PeriodsFigure key={i} block={block} />;
          case "decision":
            return <DecisionFigure key={i} block={block} />;
          case "flow":
            return <FlowFigure key={i} block={block} />;
          case "document":
            return <DocumentFigure key={i} block={block} />;
          case "callout": {
            const tone = block.tone === "menao" ? "menao" : "warning";
            const Icon = tone === "menao" ? Sparkles : CircleAlert;
            return (
              <aside key={i} data-tone={tone} className={`flex ${style.note[tone]}`}>
                <Icon
                  aria-hidden="true"
                  className={`mt-0.5 size-5 shrink-0 ${tone === "menao" ? "text-primary" : "text-warning"} ${style.noteIcon}`}
                />
                <div className="flex flex-col gap-1">
                  <p className={`text-foreground ${style.noteTitle}`}>
                    {frenchSpacing(block.title)}
                  </p>
                  <p className="text-pretty">
                    <RichText text={block.text} />
                  </p>
                </div>
              </aside>
            );
          }
        }
      })}
    </div>
  );
}
