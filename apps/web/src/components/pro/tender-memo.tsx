"use client";

import {
  MEMO_MAX_WORKERS,
  memoEquipment,
  memoLotDays,
  type MemoLot,
  memoLots,
  memoOwnEquipment,
  memoOwnLots,
} from "@menao/core";
import { Check, LoaderCircle, Plus } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { DrawerFooter } from "@/components/drawer";
import { Button, focusRing, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { saveMemoSettings } from "@/lib/artisan/tender-actions";
import { buildMemo, type MemoCctp, type MemoPayload, readMemo } from "@/lib/documents/memo";

const t = fr.pro.tenders.memo;

/**
 * Contenu du tiroir « Mémoire technique » (F-401, ADR 0570). MENAO sait déjà presque tout : on ne
 * montre que ce qui change d'un chantier à l'autre, rempli d'avance.
 */
export function TenderMemo({ tenderId, cctp }: { tenderId: string; cctp: MemoCctp }) {
  const [payload, setPayload] = useState<MemoPayload | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    readMemo(tenderId).then(
      (read) => alive && setPayload(read),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [tenderId, attempt]);

  if (failed) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="text-sm text-danger">
          {t.loadError}
        </p>
        <Button
          type="button"
          variant="secondary"
          block={false}
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        >
          {t.retry}
        </Button>
      </div>
    );
  }
  if (!payload) {
    return (
      <p role="status" className="flex items-center gap-2.5 text-sm text-muted-foreground">
        <LoaderCircle
          aria-hidden="true"
          className="size-4 animate-spin motion-reduce:animate-none"
        />
        {t.loading}
      </p>
    );
  }
  return <MemoForm payload={payload} cctp={cctp} />;
}

const DAYS_MAX = 999;
const SHORT = 8;
const whole = (value: string, max: number) => {
  const number = Number.parseInt(value.replace(/\D/g, ""), 10);
  return Number.isFinite(number) && number > 0 ? Math.min(number, max) : null;
};

function MemoForm({ payload, cctp }: { payload: MemoPayload; cctp: MemoCctp }) {
  const id = useId();
  const { settings, companyTrades } = payload;
  const lots = useMemo(() => memoLots(payload.lines, companyTrades), [payload, companyTrades]);
  const [picked, setPicked] = useState<readonly string[]>(() => memoOwnLots(lots, companyTrades));
  const [workers, setWorkers] = useState(String(settings.workers));
  /** Durées changées à la main ; les autres suivent le nombre de personnes. */
  const [typed, setTyped] = useState<ReadonlyMap<string, string>>(new Map());
  const [equipment, setEquipment] = useState<readonly string[]>(settings.equipment);
  const [added, setAdded] = useState<readonly string[]>([]);
  const [all, setAll] = useState(false);
  const [extra, setExtra] = useState("");
  const [team, setTeam] = useState(settings.team);
  const [references, setReferences] = useState(settings.references);
  const [startsOn, setStartsOn] = useState("");
  const [state, setState] = useState<"idle" | "working" | "error" | { todos: number }>("idle");

  const people = whole(workers, MEMO_MAX_WORKERS) ?? 1;
  const daysOf = (lot: MemoLot) => {
    const own = typed.get(lot.key);
    return own === undefined ? memoLotDays(lot, people) : whole(own, DAYS_MAX);
  };
  const chosen = lots.filter((lot) => picked.includes(lot.key));
  const total = chosen.reduce((sum, lot) => sum + (daysOf(lot) ?? 0), 0);
  const proposed = [
    // Un lève-plaque retenu pour un autre dossier n'a rien à faire dans un lot d'électricité.
    ...new Set([
      ...memoEquipment(chosen, companyTrades),
      ...memoOwnEquipment(settings.equipment),
      ...added,
    ]),
  ];
  // Un dossier de quatre lots propose vingt outils : les premiers, et ceux déjà cochés.
  const shown = proposed.filter((item, at) => all || at < SHORT || equipment.includes(item));
  const toggle = (list: readonly string[], item: string) =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
  const addExtra = () => {
    const item = extra.trim().slice(0, 100);
    if (item && !equipment.includes(item)) setEquipment([...equipment, item]);
    if (item) setAdded([...added, item]);
    setExtra("");
  };
  const working = state === "working";

  async function download() {
    setState("working");
    try {
      const { file, todos } = await buildMemo(
        payload,
        {
          workers: people,
          team,
          equipment: proposed.filter((item) => equipment.includes(item)),
          references,
          startsOn,
          lots: chosen.map((lot) => ({ lot, days: daysOf(lot) })),
        },
        cctp,
      );
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.click();
      // Laisse au navigateur le temps d'ouvrir le fichier avant de libérer l'adresse.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setState({ todos });
      // Repris au prochain appel d'offres ; un échec ne change rien à ce document.
      void saveMemoSettings({
        workers: people,
        team,
        equipment: equipment.slice(0, 40),
        references,
      }).catch(() => false);
    } catch {
      setState("error");
    }
  }

  const label = "flex flex-col gap-1.5 text-sm font-semibold";
  const hint = "text-sm font-normal text-muted-foreground";
  return (
    <>
      <p className="text-sm text-label">{t.intro}</p>

      <div className="grid grid-cols-2 gap-4">
        <label className={label}>
          {t.workers}
          <input
            inputMode="numeric"
            value={workers}
            onChange={(e) => setWorkers(e.target.value)}
            onBlur={() => setWorkers(String(people))}
            className={`${inputClasses} mt-auto`}
          />
        </label>
        <label className={label}>
          {t.start}
          <input
            type="date"
            value={startsOn}
            onChange={(e) => setStartsOn(e.target.value)}
            className={`${inputClasses} mt-auto`}
          />
        </label>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold">{t.lots}</legend>
        <p className={hint}>{t.lotsHint}</p>
        <ul className="flex flex-col divide-y divide-border rounded-input border border-border">
          {lots.map((lot) => {
            const name = lot.name || t.lotName;
            const on = picked.includes(lot.key);
            return (
              <li key={lot.key} className="flex items-center gap-3 px-3 py-2">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-1">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => setPicked(toggle(picked, lot.key))}
                    className="size-5 shrink-0 accent-primary"
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-sm font-semibold break-words">{name}</span>
                    {on && lot.untimed > 0 && !typed.has(lot.key) && (
                      <span className="text-xs text-warning">
                        {t.untimed(lot.untimed, lot.posts)}
                      </span>
                    )}
                  </span>
                </label>
                {on && (
                  <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground">
                    <span className="w-16">
                      <input
                        inputMode="numeric"
                        aria-label={t.days(name)}
                        value={typed.get(lot.key) ?? String(memoLotDays(lot, people) ?? "")}
                        onChange={(e) => setTyped(new Map(typed).set(lot.key, e.target.value))}
                        className={`${inputClasses} px-2 text-center`}
                      />
                    </span>
                    {t.daysUnit}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {chosen.length === 0 ? (
          <p role="alert" className="text-sm text-danger">
            {t.noLots}
          </p>
        ) : (
          total > 0 && <p className={`${hint} text-right`}>{t.total(total)}</p>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold">{t.equipment}</legend>
        <p className={hint}>{t.equipmentHint}</p>
        <div className="flex flex-wrap gap-2">
          {shown.map((item) => {
            const on = equipment.includes(item);
            return (
              <button
                key={item}
                type="button"
                aria-pressed={on}
                onClick={() => setEquipment(toggle(equipment, item))}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-pill border px-3.5 text-left text-sm ${focusRing} ${
                  on
                    ? "border-primary bg-primary-soft font-semibold text-primary-strong"
                    : "border-border bg-surface hover:border-primary/40"
                }`}
              >
                {on && <Check aria-hidden="true" className="size-4 shrink-0" />}
                {item}
              </button>
            );
          })}
          {shown.length < proposed.length && (
            <button
              type="button"
              onClick={() => setAll(true)}
              className={`min-h-10 rounded-pill px-3.5 text-sm font-semibold text-primary-strong hover:underline ${focusRing}`}
            >
              {t.moreEquipment(proposed.length - shown.length)}
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <input
            value={extra}
            aria-label={t.addEquipment}
            placeholder={t.addEquipment}
            maxLength={100}
            onChange={(e) => setExtra(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              addExtra();
            }}
            className={inputClasses}
          />
          <Button
            type="button"
            variant="secondary"
            block={false}
            aria-label={t.add}
            disabled={!extra.trim()}
            onClick={addExtra}
          >
            <Plus aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </fieldset>

      {(
        [
          ["team", t.team, t.teamHint, team, setTeam, 2000],
          ["references", t.references, t.referencesHint, references, setReferences, 3000],
        ] as const
      ).map(([key, title, help, value, set, max]) => (
        <div key={key} className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-${key}`} className="text-sm font-semibold">
            {title}
          </label>
          <p id={`${id}-${key}-aide`} className={hint}>
            {help}
          </p>
          <textarea
            id={`${id}-${key}`}
            aria-describedby={`${id}-${key}-aide`}
            rows={3}
            maxLength={max}
            value={value}
            onChange={(e) => set(e.target.value)}
            className={`${inputClasses} h-auto py-3`}
          />
        </div>
      ))}

      <DrawerFooter>
        <div className="flex flex-col gap-2.5">
          {typeof state === "object" && (
            <p role="status" className="text-sm font-semibold text-success">
              {t.done(state.todos)}
            </p>
          )}
          {state === "error" && (
            <p role="alert" className="text-sm text-danger">
              {t.error}
            </p>
          )}
          <Button
            type="button"
            disabled={working || chosen.length === 0}
            onClick={() => void download()}
          >
            {working ? t.working : t.download}
          </Button>
        </div>
      </DrawerFooter>
    </>
  );
}
