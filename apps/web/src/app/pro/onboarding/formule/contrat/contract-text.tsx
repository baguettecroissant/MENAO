import type { ContractBlock, ContractBody } from "@menao/documents";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";

type Row = Extract<ContractBlock, { k: "row" }>;

/** Points d'une liste et lignes d'un tableau regroupés, dans l'ordre du texte. */
function render(blocks: readonly ContractBlock[]): ReactNode[] {
  const out: ReactNode[] = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    if (!block) continue;
    if (block.k === "li") {
      const items: string[] = [];
      let j = i;
      for (let next = blocks[j]; next?.k === "li"; next = blocks[(j += 1)]) items.push(next.t);
      out.push(
        <ul key={i} className="flex list-disc flex-col gap-1.5 pl-5">
          {items.map((item, n) => (
            <li key={n}>{item}</li>
          ))}
        </ul>,
      );
      i = j - 1;
    } else if (block.k === "row") {
      const rows: Row[] = [];
      let j = i;
      for (let next = blocks[j]; next?.k === "row"; next = blocks[(j += 1)]) rows.push(next);
      const head = rows[0]?.h ? rows[0] : null;
      // Quatre colonnes de texte (liste des sous-traitants) : le tableau garde des colonnes lisibles.
      const wide = rows.some((row) => row.c.length > 3 && row.c.some((cell) => cell.length > 60));
      out.push(
        <div
          key={i}
          role="group"
          aria-label={head?.c.join(", ")}
          tabIndex={0}
          className="overflow-x-auto"
        >
          <table
            className={`w-full border-collapse text-left text-[0.8125rem] ${wide ? "min-w-[40rem]" : ""}`}
          >
            {head && (
              <thead>
                <tr className="bg-primary-soft">
                  {head.c.map((cell, n) => (
                    <th key={n} scope="col" className="px-2.5 py-2 font-bold">
                      {cell}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {rows.slice(head ? 1 : 0).map((row, r) => (
                <tr key={r} className="border-b border-border">
                  {row.c.map((cell, n) =>
                    n === 0 ? (
                      <th key={n} scope="row" className="px-2.5 py-2 font-medium">
                        {cell}
                      </th>
                    ) : (
                      <td key={n} className="px-2.5 py-2">
                        {cell}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      i = j - 1;
    } else if (block.k === "h1") {
      out.push(
        <h4 key={i} className="pt-4 text-base font-bold tracking-tight">
          {block.t}
        </h4>,
      );
    } else if (block.k === "h2") {
      out.push(
        <h5 key={i} className="pt-1.5 text-sm font-bold">
          {block.t}
        </h5>,
      );
    } else {
      out.push(<p key={i}>{block.t}</p>);
    }
  }
  return out;
}

/** Texte complet du contrat et de ses annexes, déjà rempli (F-337, ADR 0520). */
export function ContractText({ title, body }: { title: string; body: ContractBody }) {
  return (
    <div className="flex flex-col gap-3 text-sm leading-relaxed text-foreground/90">
      <Logo />
      <h3
        id="titre-contrat"
        className="pt-2 pb-1 font-display text-xl leading-tight font-bold tracking-tight"
      >
        {title}
      </h3>
      {render(body.blocks)}
      {body.annexes.map((annex) => (
        <section
          key={annex.title}
          aria-label={annex.title}
          className="mt-6 flex flex-col gap-3 border-t-2 border-border pt-6"
        >
          <h4 className="font-display text-lg leading-tight font-bold tracking-tight">
            {annex.title}
          </h4>
          {render(annex.blocks)}
        </section>
      ))}
    </div>
  );
}
