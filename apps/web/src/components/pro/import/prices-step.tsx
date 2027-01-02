"use client";

import { importRolesFor } from "@menao/core";
import { useState } from "react";
import { money } from "@/components/pro/quote-ui";
import { fr } from "@/i18n/fr";
import { reprise } from "@/i18n/reprise";
import { withRole } from "@/lib/artisan/data-import";
import { answerFile, answerPrices } from "@/lib/artisan/data-import-take";
import { Choices, Columns, Foot, Head, nextAfter, useImport } from "./import-kit";

const t = reprise.prices;
const SHOWN = 6;
/** Au-delà, la liste n'apprend plus rien et alourdit l'écran. */
const MORE = 200;

const unitName = (unit: string) =>
  (fr.pro.quote.unitsShort as Record<string, string | undefined>)[unit] ?? unit;

/** « Vos prix » : que faire des prix déjà dans la bibliothèque, et ce que MENAO a lu. */
export function PricesStep() {
  const { ctx, state, model, go, say } = useImport();
  const { prix } = model;
  const [all, setAll] = useState(false);
  const [columns, setColumns] = useState(false);
  const shown = prix.lines.slice(0, all ? MORE : SHOWN);
  const rest = prix.count - shown.length;
  const open = columns || prix.incomplete;
  return (
    <div className="page s-prix">
      <Head title={t.title} back={{ label: reprise.piles.all, onClick: () => go("verifier") }} />
      <div className={prix.conflicts > 0 || open ? "two w" : undefined}>
        {(prix.conflicts > 0 || open) && (
          <div className="grp">
            {prix.conflicts > 0 && (
              <section className="card">
                <div className="ct">
                  <h2>{t.conflicts(prix.conflicts)}</h2>
                </div>
                <Choices
                  className="pad choices"
                  label={t.choices}
                  value={prix.update}
                  options={[
                    { value: true, title: t.take, note: t.takeNote },
                    { value: false, title: t.keep, note: t.keepNote(prix.count - prix.conflicts) },
                  ]}
                  onChange={async (update) => {
                    const id = state.current?.id;
                    if (id && !(await answerPrices(ctx, id, update))) say(reprise.failed);
                  }}
                />
              </section>
            )}
            {open &&
              prix.files.map((file) => (
                <Columns
                  key={file.file.id}
                  columns={file.columns}
                  roles={importRolesFor(file.kind).map((r) => [r, t.roles[r]] as const)}
                  none="ignore"
                  recognized={0}
                  alert={file.complete ? null : t.missing}
                  onChange={async (index, role) => {
                    const next = withRole(file.roles, index, role, [], "ignore");
                    if (!(await answerFile(ctx, file.file, { roles: next }))) say(reprise.failed);
                  }}
                />
              ))}
          </div>
        )}
        {prix.count > 0 && (
          <section className="card">
            <div className="ct">
              <h2>{t.read(prix.count)}</h2>
            </div>
            {shown.map((line, i) => {
              const kept = line.here !== null && prix.update === false;
              return (
                <div key={i} className="row pr">
                  <span className="t">
                    <b>{line.designation}</b>
                    {line.here !== null && (
                      <span>
                        {kept ? t.kept : t.here} : {money(line.here)}
                      </span>
                    )}
                  </span>
                  <b className={kept ? "am off" : "am"}>
                    {money(line.cents)}
                    <small> / {unitName(line.unit)}</small>
                  </b>
                </div>
              );
            })}
            {rest > 0 &&
              (all ? (
                <p className="more">{t.others(rest)}</p>
              ) : (
                <button type="button" className="more act" onClick={() => setAll(true)}>
                  {t.others(rest)}
                </button>
              ))}
          </section>
        )}
      </div>
      {prix.skipped > 0 && <p className="muted">{t.skipped(prix.skipped)}</p>}
      <Foot label={t.ok} onClick={() => go(nextAfter(model, "prix"))} disabled={!prix.ok} />
      {!open && (
        <button type="button" className="link" onClick={() => setColumns(true)}>
          {t.columns}
        </button>
      )}
    </div>
  );
}
