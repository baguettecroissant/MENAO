import { frenchSpacing } from "@/lib/site/typography";

/** Lignes à filets : un titre et son texte, sans carte ni icône. */
export function RuleRows({
  items,
}: {
  items: readonly { readonly title: string; readonly text: string }[];
}) {
  return (
    <ul>
      {items.map((item) => (
        <li
          key={item.title}
          className="grid gap-1.5 border-t border-foreground/14 py-5 lg:gap-2 lg:py-7"
        >
          <h3 className="text-xl font-bold tracking-tight lg:text-2xl">
            {frenchSpacing(item.title)}
          </h3>
          <p className="text-[1.0625rem] leading-relaxed text-pretty text-label lg:text-lg lg:leading-relaxed">
            {frenchSpacing(item.text)}
          </p>
        </li>
      ))}
    </ul>
  );
}
