"use client";

import { detectedOptions, searchText, tenderOptionGroups } from "@menao/core";
import { Search } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { DrawerFooter } from "@/components/drawer";
import { Alert, Button, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { setTenderOptions } from "@/lib/artisan/tender-actions";
import { reachServer } from "@/lib/reach-server";

const t = fr.pro.tenders.options;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);

export type OptionRow = {
  id: string;
  kind: "titre" | "poste";
  lot: string | null;
  code: string | null;
  designation: string;
  added?: boolean;
  isOption: boolean;
  /** Montant HT à l'écran ; null : à chiffrer. */
  amountCents: number | null;
};
type Section = { key: string; name: string; posts: OptionRow[] };

const nameOf = (row: OptionRow) => [row.code, row.designation].filter(Boolean).join(" ");
const sumOf = (rows: readonly OptionRow[]) =>
  rows.reduce((sum, row) => sum + (row.amountCents ?? 0), 0);

/**
 * « Options et variantes » d'un DPGF (F-414) : celles que MENAO a repérées, à décocher si elles font
 * partie de l'offre, puis tout le reste du DPGF, titre par titre, si l'architecte les a écrites
 * autrement. Les deux totaux suivent chaque case.
 */
export function TenderOptions({
  tenderId,
  rows,
  onSaved,
}: {
  tenderId: string;
  rows: readonly OptionRow[];
  onSaved: () => void;
}) {
  const posts = useMemo(() => rows.filter((row) => row.kind === "poste"), [rows]);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(
    () => new Set(posts.filter((row) => row.isOption).map((row) => row.id)),
  );
  // Une option décochée reste à sa place : l'artisan peut se raviser.
  const [found] = useState<Section[]>(() =>
    tenderOptionGroups(rows.map((row) => ({ ...row, option: row.isOption }))).map((group) => ({
      key: String(group.posts[0]),
      name: group.name,
      posts: group.posts.flatMap((at) => rows[at] ?? []),
    })),
  );
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  const sections = useMemo(() => {
    const wanted = searchText(query);
    const all: Section[] = [];
    let title = "";
    for (const row of rows) {
      if (row.kind === "titre") title = nameOf(row);
      const last = all[all.length - 1];
      if (row.kind === "titre" || !last) all.push({ key: row.id, name: title, posts: [] });
      if (row.kind === "poste") all[all.length - 1]?.posts.push(row);
    }
    return all
      .map((section) => ({
        ...section,
        posts: searchText(section.name).includes(wanted)
          ? section.posts
          : section.posts.filter((row) => searchText(nameOf(row)).includes(wanted)),
      }))
      .filter((section) => section.posts.length > 0);
  }, [rows, query]);

  const toggle = (list: readonly OptionRow[], on: boolean) =>
    setChosen((all) => {
      const next = new Set(all);
      for (const row of list) {
        if (on) next.add(row.id);
        else next.delete(row.id);
      }
      return next;
    });
  const optional = posts.filter((row) => chosen.has(row.id));

  function save() {
    setError(null);
    // Seul ce qui diffère des titres du DPGF se garde : le reste suivra sa prochaine version.
    const detected = detectedOptions(rows);
    const own = rows.flatMap((row, at) =>
      row.kind === "poste" && chosen.has(row.id) !== (detected[at] ?? false) ? [row.id] : [],
    );
    startSaving(async () => {
      const reply = await reachServer(
        setTenderOptions(
          tenderId,
          own.filter((id) => chosen.has(id)),
          own.filter((id) => !chosen.has(id)),
        ),
      );
      if (reply.error) setError(reply.error);
      else onSaved();
    });
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      <p className="-mt-2 text-sm text-label">{t.hint}</p>
      <section className="flex flex-col gap-2">
        {found.length === 0 ? (
          <p className="rounded-input bg-background px-4 py-3 text-sm">{t.none}</p>
        ) : (
          <>
            <h3 className="text-sm font-semibold">{t.found}</h3>
            <ul className="flex flex-col divide-y divide-border rounded-input border border-border">
              {found.map((group) => (
                <li key={group.key} className="px-3 py-1.5">
                  <Choice rows={group.posts} name={group.name} chosen={chosen} onToggle={toggle} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <details className="group" open={found.length === 0}>
        <summary className="cursor-pointer py-1 text-sm font-semibold text-primary-strong">
          {t.more}
        </summary>
        <div className="mt-2 flex flex-col gap-3">
          <label className="relative">
            <span className="sr-only">{t.search}</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.search}
              className={`${inputClasses} !pl-10`}
            />
          </label>
          {sections.length === 0 && <p className="text-sm text-muted-foreground">{t.noMatch}</p>}
          <ul className="flex flex-col gap-3">
            {sections.map((section) => (
              <li key={section.key} className="rounded-input border border-border">
                {section.name && (
                  <div className="border-b border-border bg-background px-3 py-1">
                    <Choice
                      rows={section.posts}
                      name={section.name}
                      chosen={chosen}
                      onToggle={toggle}
                    />
                  </div>
                )}
                <ul className="px-3 py-1">
                  {section.posts.map((row) => (
                    <li key={row.id} className={section.name ? "pl-4" : ""}>
                      <Choice
                        rows={[row]}
                        name={nameOf(row)}
                        chosen={chosen}
                        onToggle={toggle}
                        single
                      />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      </details>

      <DrawerFooter>
        <div className="flex flex-col gap-3">
          {error && <Alert tone="error">{error}</Alert>}
          <dl className="flex flex-col gap-1 text-sm tabular-nums">
            <div className="flex justify-between gap-4">
              <dt className="font-semibold">{t.base}</dt>
              <dd className="font-semibold">
                {fr.pro.tenders.board.sheet.totalHt(money(sumOf(posts) - sumOf(optional)))}
              </dd>
            </div>
            <div className="flex justify-between gap-4 text-label">
              <dt>{t.total}</dt>
              <dd>{fr.pro.tenders.board.sheet.totalHt(money(sumOf(optional)))}</dd>
            </div>
          </dl>
          <Button type="button" onClick={save} disabled={saving}>
            {saving ? t.saving : t.save}
          </Button>
        </div>
      </DrawerFooter>
    </div>
  );
}

/** Une option, un titre ou un poste à cocher ; un titre à moitié coché le montre. */
function Choice({
  rows,
  name,
  chosen,
  onToggle,
  single = false,
}: {
  rows: readonly OptionRow[];
  name: string;
  chosen: ReadonlySet<string>;
  onToggle: (rows: readonly OptionRow[], on: boolean) => void;
  single?: boolean;
}) {
  const count = rows.filter((row) => chosen.has(row.id)).length;
  const all = count === rows.length;
  const ready = rows.every((row) => row.amountCents !== null);
  return (
    <label className="flex cursor-pointer items-center gap-3 py-2 text-sm">
      <input
        type="checkbox"
        checked={all}
        ref={(box) => {
          if (box) box.indeterminate = count > 0 && !all;
        }}
        onChange={() => onToggle(rows, !all)}
        className="size-5 shrink-0 accent-primary"
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={`break-words ${single ? "" : "font-semibold"}`}>{name}</span>
        {!single && <span className="text-xs text-muted-foreground">{t.posts(rows.length)}</span>}
      </span>
      <span className="shrink-0 text-right text-label tabular-nums">
        {ready ? money(sumOf(rows)) : t.toPrice}
      </span>
    </label>
  );
}
