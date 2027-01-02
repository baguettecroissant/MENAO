"use client";

import {
  CLIENT_ROLES,
  type ClientGap,
  type ClientToFix,
  parseImportEmail,
  parseImportPhone,
} from "@menao/core";
import { Check } from "lucide-react";
import { type FormEvent, useState } from "react";
import { reprise } from "@/i18n/reprise";
import {
  type ImportFile,
  isRecognized,
  REPEATED_CLIENT_ROLES,
  shownColumns,
  withRole,
} from "@/lib/artisan/data-import";
import { answerFile } from "@/lib/artisan/data-import-take";
import { Columns, Foot, Head, More, nextAfter, useImport } from "./import-kit";

const t = reprise.clients;
const KNOWN_SHOWN = 6;
const FIX_SHOWN = 12;

type Fix = ClientToFix & { file: ImportFile };
/** Corrections déjà faites, pour les revoir à leur place. */
type Kept = { key: string; label: string; field: string; value: string };

/** Ce qu'il manque à la fiche : pour un téléphone court, combien de chiffres. */
function why({ gap, value }: Fix): string {
  if (gap === "tel") {
    const digits = value.replace(/\D/g, "").length;
    if (digits >= 6 && digits < 10) return t.missingDigits(10 - digits);
  }
  return t.gaps[gap].why;
}
const isGood = (gap: ClientGap, value: string) =>
  gap === "nom"
    ? value.length > 1
    : value === "" || Boolean(gap === "tel" ? parseImportPhone(value) : parseImportEmail(value));

/** « Vos clients » : compléter ce qui manque, voir les fiches connues et les colonnes. */
export function ClientsStep() {
  const { ctx, model, go, say } = useImport();
  const { clients } = model;
  const [kept, setKept] = useState<Kept[]>([]);
  const left = clients.toFix.length;

  async function save(fix: Fix, value: string) {
    const line = String(fix.line);
    const fixes = { ...fix.file.answers.fixes };
    fixes[line] = { ...fixes[line], [fix.gap]: value };
    setKept((all) => [
      ...all,
      {
        key: `${fix.file.id}:${line}:${fix.gap}`,
        label: fix.gap === "nom" ? value : fix.label,
        field: t.gaps[fix.gap].label,
        value: value || t.empty,
      },
    ]);
    if (!(await answerFile(ctx, fix.file, { fixes }))) say(reprise.failed);
  }
  async function skip(fix: Fix) {
    const lines = [...(fix.file.answers.skip ?? []), fix.line];
    if (!(await answerFile(ctx, fix.file, { skip: lines }))) say(reprise.failed);
  }

  return (
    <div className="page">
      <Head title={t.title} back={{ label: reprise.piles.all, onClick: () => go("verifier") }} />
      {clients.ok && (
        <p className="okb">
          <Check aria-hidden="true" size={20} />
          <b>{t.ready(clients.ready)}</b>
        </p>
      )}
      <div className="two w">
        <div className="grp">
          {(left > 0 || kept.length > 0) && (
            <section className="card">
              <div className="ct">
                <h2>{t.toFix}</h2>
                <span className={left ? "tag o" : "tag g"}>{left || t.done}</span>
              </div>
              {kept.map((k) => (
                <div key={k.key} className="row fx">
                  <span className="t">
                    <b>{k.label}</b>
                    <span>
                      {k.field} : {k.value}
                    </span>
                  </span>
                  <span className="round okr">
                    <Check aria-hidden="true" size={20} />
                  </span>
                </div>
              ))}
              <More items={clients.toFix} first={FIX_SHOWN} label={t.more}>
                {(fix) => (
                  <FixRow
                    key={`${fix.file.id}:${fix.line}:${fix.gap}`}
                    fix={fix}
                    onKeep={(value) => void save(fix, value)}
                    onSkip={() => void skip(fix)}
                    onBad={say}
                  />
                )}
              </More>
            </section>
          )}
          {clients.known.length > 0 && (
            <section className="card">
              <div className="ct">
                <h2>{t.known}</h2>
                <span className="tag">{clients.known.length}</span>
              </div>
              <More items={clients.known} first={KNOWN_SHOWN} label={t.more}>
                {(k, i) => (
                  <div key={i} className="row">
                    <span className="t">
                      <b>{k.label}</b>
                      <span>{t.by[k.by]}</span>
                    </span>
                    <span className={k.completed ? "tag b" : "tag"}>
                      {k.completed ? t.completed : t.unchanged}
                    </span>
                  </div>
                )}
              </More>
            </section>
          )}
          {clients.repeated > 0 && <p className="muted">{t.repeated(clients.repeated)}</p>}
          {clients.files.some((f) => f.file.reading?.tooLong) && (
            <p className="muted">{t.tooLong}</p>
          )}
        </div>
        <div className="grp">
          {clients.files.map(({ file, columns, roles, named }) => (
            <Columns
              key={file.id}
              columns={columns}
              roles={CLIENT_ROLES.map((r) => [r, t.roles[r]] as const)}
              none="non"
              recognized={
                shownColumns(columns).filter((c) => c.role !== "non" && isRecognized(c)).length
              }
              alert={named ? null : t.nameMissing}
              onChange={async (index, role) => {
                const next = withRole(roles, index, role, REPEATED_CLIENT_ROLES, "non");
                if (!(await answerFile(ctx, file, { roles: next }))) say(reprise.failed);
              }}
            />
          ))}
        </div>
      </div>
      <Foot label={t.ok} onClick={() => go(nextAfter(model, "clients"))} disabled={!clients.ok} />
      {!clients.ok && (
        <button type="button" className="link" onClick={() => go(nextAfter(model, "clients"))}>
          {t.later}
        </button>
      )}
    </div>
  );
}

function FixRow({
  fix,
  onKeep,
  onSkip,
  onBad,
}: {
  fix: Fix;
  onKeep: (value: string) => void;
  onSkip: () => void;
  onBad: (text: string) => void;
}) {
  const [value, setValue] = useState(fix.value);
  const [bad, setBad] = useState(false);
  const field = t.gaps[fix.gap];
  const label = fix.gap === "nom" && fix.label ? t.unnamed(fix.label) : fix.label;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = value.trim();
    if (isGood(fix.gap, text)) return onKeep(text);
    setBad(true);
    event.currentTarget.querySelector("input")?.focus();
    onBad(field.bad);
  }
  return (
    <form className="row fx" onSubmit={submit} noValidate>
      <span className="t">
        <b>{label}</b>
        <span>{[why(fix), fix.place].filter(Boolean).join(", ")}</span>
      </span>
      <label className={bad ? "field bad" : "field"}>
        <span className="sr">{field.label}</span>
        <input
          value={value}
          placeholder={field.label}
          autoComplete="off"
          inputMode={fix.gap === "tel" ? "tel" : fix.gap === "mail" ? "email" : undefined}
          aria-invalid={bad || undefined}
          onChange={(event) => {
            setValue(event.target.value);
            setBad(false);
          }}
        />
      </label>
      <button className="btn">{value.trim() || fix.gap === "nom" ? t.keep : t.empty}</button>
      {fix.gap === "nom" && (
        <button type="button" className="btn w" onClick={onSkip}>
          {t.skip}
        </button>
      )}
    </form>
  );
}
