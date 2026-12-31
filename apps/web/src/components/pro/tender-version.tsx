"use client";

import {
  type DpgfRevision,
  dpgfVersionShare,
  formatQuantity,
  lineTotalHtCents,
  markOptions,
  type OptionLine,
  type PricedDpgfLine,
  type TenderLineAmounts,
  tenderTotals,
} from "@menao/core";
import { ArrowRight, ChevronRight, History, LoaderCircle, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useId, useRef, useState, useTransition } from "react";
import { Drawer, DrawerFooter } from "@/components/drawer";
import { DropZone } from "@/components/pro/file-drop";
import { TenderPiece } from "@/components/pro/tender-piece";
import { Alert, Button, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  applyDpgfVersion,
  dropDpgfVersion,
  readDpgfVersion,
  type ReadVersion,
} from "@/lib/artisan/dpgf-version-client";
import { dismissTenderVersion } from "@/lib/artisan/tender-actions";
import type { TenderLine, TenderVersion } from "@/lib/artisan/tenders";
import { DPGF_ACCEPT } from "@/lib/upload/dpgf-upload";
import { reachServer } from "@/lib/reach-server";

const t = fr.pro.tenders;
const v = t.version;
const ORANGE = "#c2410c";
const OPEN = "menao:nouvelle-version";
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);
const measure = (milli: number | null | undefined, unit: string | null) =>
  milli === null || milli === undefined
    ? v.noQuantity
    : [formatQuantity(milli), unit].filter(Boolean).join(" ");

/** « Nouvelle version », à côté de l'origine du DPGF : ouvre le tiroir de l'éditeur (F-396). */
export function NewVersionButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN))}
      className="-my-1 inline-flex min-h-9 items-center gap-1.5 rounded-chip px-2 text-xs font-bold text-primary-strong hover:bg-primary-soft focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
    >
      <RefreshCw aria-hidden="true" className="size-3.5" />
      {v.open}
    </button>
  );
}

/**
 * Nouvelle version du DPGF (F-396, ADR 0565) : le fichier renvoyé par l'architecte est comparé à ce
 * qui est à l'écran ; l'artisan voit ce qui change, puis remplace. Rien ne bouge avant son accord.
 */
export function TenderVersionDrawer({
  tenderId,
  artisanId,
  before,
  vatRateBp,
  onReplaced,
}: {
  tenderId: string;
  artisanId: string;
  /** Postes tels qu'ils sont à l'écran, saisies non enregistrées comprises. */
  before: () => PricedDpgfLine[];
  vatRateBp: number;
  onReplaced: () => void;
}) {
  const id = useId();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"idle" | "reading" | "slow" | "applying">("idle");
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<{ read: ReadVersion; lines: PricedDpgfLine[] } | null>(null);
  // Tiroir fermé pendant une lecture : son résultat est abandonné.
  const turn = useRef(0);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN, show);
    return () => window.removeEventListener(OPEN, show);
  }, []);

  function reset() {
    turn.current++;
    if (found) void dropDpgfVersion(found.read);
    setFound(null);
    setError(null);
    setStep("idle");
  }

  async function read(file: File | undefined) {
    if (!file) return;
    reset();
    const mine = turn.current;
    const lines = before();
    setStep("reading");
    const result = await readDpgfVersion(tenderId, artisanId, file, lines, () => {
      if (turn.current === mine) setStep("slow");
    }).catch(() => ({ error: t.errors.generic ?? "" }));
    if (turn.current !== mine) {
      if (!("error" in result)) void dropDpgfVersion(result);
      return;
    }
    setStep("idle");
    if ("error" in result) setError(result.error);
    else setFound({ read: result, lines });
  }

  async function apply() {
    if (!found) return;
    setStep("applying");
    setError(null);
    const failed = await applyDpgfVersion(
      tenderId,
      found.read,
      totalOf(found.lines, vatRateBp),
    ).catch(() => t.errors.generic ?? "");
    setStep("idle");
    if (failed) {
      setError(failed);
      return;
    }
    // Le fichier est celui de l'appel d'offres : il ne s'efface plus en fermant.
    setFound(null);
    setOpen(false);
    onReplaced();
    router.replace(`/pro/demandes/appels-offres/${tenderId}`);
    router.refresh();
  }

  const busy = step !== "idle";
  return (
    <Drawer
      open={open}
      onClose={() => {
        if (step === "applying") return;
        setOpen(false);
        reset();
      }}
      title={v.title}
      backLabel={v.close}
      side
    >
      {error && <Alert tone="error">{error}</Alert>}
      {step === "reading" || step === "slow" ? (
        <p role="status" className="flex items-start gap-3 rounded-input bg-background p-4">
          <LoaderCircle
            aria-hidden="true"
            className="mt-0.5 size-5 shrink-0 animate-spin text-primary-strong motion-reduce:animate-none"
          />
          <span className="flex flex-col gap-0.5">
            <b>{v.reading}</b>
            {step === "slow" && <span className="text-sm text-muted-foreground">{v.slow}</span>}
          </span>
        </p>
      ) : found ? (
        <VersionSummary read={found.read} before={found.lines} vatRateBp={vatRateBp} />
      ) : (
        <>
          <p className="text-[0.9375rem] text-label">{v.intro}</p>
          <DropZone
            id={`${id}-version`}
            label={v.field}
            multiple={false}
            accept={DPGF_ACCEPT}
            title={t.drop.choose}
            hint={t.drop.dpgfHint}
            onFiles={(files) => void read(files[0])}
          />
        </>
      )}
      {found && (
        <DrawerFooter>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="ghost" block={false} disabled={busy} onClick={reset}>
              {v.another}
            </Button>
            <Button type="button" block={false} disabled={busy} onClick={() => void apply()}>
              {step === "applying" ? v.applying : v.apply}
            </Button>
          </div>
        </DrawerFooter>
      )}
    </Drawer>
  );
}

const totalOf = (lines: readonly (TenderLineAmounts & OptionLine)[], vatRateBp: number) =>
  tenderTotals(markOptions(lines), vatRateBp).totalHtCents;

/** Ce qui change, avant de remplacer : quatre nombres, le total, puis chaque poste concerné. */
function VersionSummary({
  read: { version, warnings, name },
  before,
  vatRateBp,
}: {
  read: ReadVersion;
  before: PricedDpgfLine[];
  vatRateBp: number;
}) {
  const { counts, lines, removed } = version;
  const changed = lines.filter((line) => line.revision && !line.revision.new);
  const added = lines.filter((line) => line.revision?.new);
  const posts = before.filter((line) => line.kind === "poste" && !line.added).length;
  const unchanged = changed.length + added.length + removed.length === 0;
  return (
    <div className="flex flex-col gap-5">
      <p className="-mt-2 text-sm break-words text-muted-foreground">{name}</p>
      {dpgfVersionShare(before, version) < 0.5 && (
        <Alert tone="error">{v.otherProject(posts - removed.length, posts)}</Alert>
      )}
      {warnings.map(
        (w) =>
          t.warnings[w] && (
            <Alert key={w} tone="info">
              {t.warnings[w]}
            </Alert>
          ),
      )}
      {unchanged ? (
        <Alert tone="success">{v.unchanged}</Alert>
      ) : (
        <>
          <dl className="grid grid-cols-4 gap-px overflow-hidden rounded-[1.125rem] border border-border bg-border text-center">
            <Count value={counts.same} label={v.counts.same(counts.same)} />
            <Count value={changed.length} label={v.counts.changed(changed.length)} strong />
            <Count value={added.length} label={v.counts.added(added.length)} strong />
            <Count value={removed.length} label={v.counts.removed(removed.length)} strong />
          </dl>
          <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <span className="text-sm font-semibold text-label">{v.total}</span>
            <span className="flex flex-wrap items-center gap-2 tabular-nums">
              <span className="text-muted-foreground">{money(totalOf(before, vatRateBp))}</span>
              <ArrowRight aria-label={v.becomes} className="size-4 text-muted-foreground" />
              <b className="font-display text-xl font-extrabold">
                {money(totalOf(lines, vatRateBp))}
              </b>
            </span>
          </p>
          <Posts title={v.changedTitle}>
            {changed.map((line, i) => (
              <Post key={line.previousId ?? i} line={line} amount={amountOf(line)}>
                {line.revision && (
                  <Revision revision={line.revision} unitLabel={line.unitLabel} after={line} />
                )}
              </Post>
            ))}
          </Posts>
          <Posts title={v.addedTitle}>
            {added.map((line, i) => (
              <Post key={i} line={line} amount={amountOf(line)}>
                {measure(line.quantityMilli, line.unitLabel)}
              </Post>
            ))}
          </Posts>
          <Posts title={v.removedTitle}>
            {removed.map((line) => (
              <Post key={line.id} line={line} amount={amountOf(line)} gone>
                {measure(line.quantityMilli, line.unitLabel)}
              </Post>
            ))}
          </Posts>
        </>
      )}
      <p className="text-sm text-muted-foreground">{v.kept}</p>
    </div>
  );
}

type Amounts = { quantityMilli: number | null; unitPriceHtCents: number | null };
const amountOf = ({ quantityMilli, unitPriceHtCents }: Amounts) =>
  unitPriceHtCents === null || quantityMilli === null
    ? null
    : lineTotalHtCents(quantityMilli, unitPriceHtCents);

function Count({
  value,
  label,
  strong = false,
}: {
  value: number;
  label: string;
  strong?: boolean;
}) {
  return (
    <div className="flex flex-col-reverse bg-surface px-1.5 py-3">
      <dt className="text-xs text-label">{label}</dt>
      <dd
        className="font-display text-2xl leading-tight font-extrabold tabular-nums"
        style={strong && value > 0 ? { color: ORANGE } : undefined}
      >
        {value}
      </dd>
    </div>
  );
}

function Posts({ title, children }: { title: string; children: ReactNode[] }) {
  if (children.length === 0) return null;
  return (
    <section className="flex flex-col">
      <h3 className="pb-1 text-sm font-semibold">{title}</h3>
      <ul className="flex flex-col divide-y divide-border border-y border-border">{children}</ul>
    </section>
  );
}

function Post({
  line,
  amount,
  gone = false,
  children,
}: {
  line: { code: string | null; designation: string };
  amount: number | null;
  gone?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="flex items-start justify-between gap-4 py-2.5 text-sm">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className={`font-medium break-words ${gone ? "text-muted-foreground" : ""}`}>
          {[line.code, line.designation].filter(Boolean).join(" ")}
        </span>
        <span className="text-muted-foreground">{children}</span>
      </span>
      <span
        className={`shrink-0 tabular-nums ${gone ? "text-muted-foreground line-through" : "font-semibold"}`}
        style={amount === null && !gone ? { color: ORANGE } : undefined}
      >
        {amount === null ? (gone ? "" : t.source.none) : money(amount)}
      </span>
    </li>
  );
}

/** Ce que l'architecte a changé sur un poste ; `after`, dans le résumé : la nouvelle valeur aussi. */
function Revision({
  revision,
  unitLabel,
  after,
}: {
  revision: DpgfRevision;
  unitLabel: string | null;
  after?: { quantityMilli: number | null };
}) {
  const unit = revision.unitLabel === undefined ? unitLabel : revision.unitLabel;
  return (
    <span className="flex flex-col gap-0.5">
      {revision.quantityMilli !== undefined && (
        <span>
          {v.quantityWas(
            measure(revision.quantityMilli, unit),
            after ? measure(after.quantityMilli, unitLabel) : null,
          )}
          {after &&
            revision.ownQuantityMilli !== undefined &&
            ` ${v.ownWas(measure(revision.ownQuantityMilli, unit))}`}
        </span>
      )}
      {revision.unitLabel !== undefined && (
        <span>{v.unitWas(revision.unitLabel ?? "—", unitLabel ?? "—")}</span>
      )}
      {revision.designation !== undefined && <span>{v.textWas(revision.designation)}</span>}
    </span>
  );
}

/** Sur la ligne d'un poste, tant que l'artisan n'a pas dit « C'est vu ». */
export function TenderRevision({
  line,
  quantityMilli,
  onTake,
}: {
  line: TenderLine;
  /** Quantité à l'écran. */
  quantityMilli: number | null;
  /** Reprend la quantité que l'artisan avait mesurée pour la version d'avant. */
  onTake: (quantityMilli: number) => void;
}) {
  if (!line.revision) return null;
  if (line.revision.new) return <StatusBadge tone="warning">{v.newPost}</StatusBadge>;
  const own = line.revision.unitLabel === undefined ? line.revision.ownQuantityMilli : undefined;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
      <span className="flex items-start gap-1.5" style={{ color: ORANGE }}>
        <History aria-hidden="true" className="mt-px size-3.5 shrink-0" />
        <Revision revision={line.revision} unitLabel={line.unit_label} />
      </span>
      {own !== undefined && own !== quantityMilli && (
        <button
          type="button"
          aria-label={v.takeOwnOf(measure(own, line.unit_label), line.designation)}
          onClick={() => onTake(own)}
          className="-my-1 rounded-chip px-1.5 py-1.5 font-bold text-primary-strong hover:bg-primary-soft focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
        >
          {v.takeOwn(measure(own, line.unit_label))}
        </button>
      )}
    </span>
  );
}

/** Sur la page, après le remplacement : ce qui a changé, à voir puis à refermer. */
export function TenderVersionBar({
  tenderId,
  version,
  lines,
  totalHtCents,
  onShow,
  onSeen,
}: {
  tenderId: string;
  version: TenderVersion;
  lines: TenderLine[];
  totalHtCents: number;
  onShow: () => void;
  onSeen: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const added = lines.filter((line) => line.revision?.new).length;
  const changed = lines.filter((line) => line.revision && !line.revision.new).length;
  const { removed } = version;
  return (
    <section
      aria-label={v.title}
      className="flex flex-col gap-3 rounded-[1.375rem] border border-[#fed7aa] bg-[#fff7ed] px-4 py-3.5 sm:px-5"
    >
      <div className="flex gap-x-4 gap-y-3 max-md:flex-col md:items-center">
        <TenderPiece icon={<RefreshCw className="size-5" />} title={v.title}>
          {v.changes(changed, added, removed.length)}{" "}
          {version.totalHtCents !== null && version.totalHtCents !== totalHtCents && (
            <span className="tabular-nums">
              {v.totalWas(money(version.totalHtCents), money(totalHtCents))}
            </span>
          )}
        </TenderPiece>
        <span className="flex shrink-0 flex-wrap gap-2">
          {changed + added > 0 && (
            <Button type="button" variant="secondary" block={false} onClick={onShow}>
              {v.show}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            block={false}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const failed = (await reachServer(dismissTenderVersion(tenderId))).error;
                setError(failed ?? null);
                if (!failed) onSeen();
              })
            }
          >
            {v.seen}
          </Button>
        </span>
      </div>
      {removed.length > 0 && (
        <details className="group/removed text-sm">
          <summary className="flex cursor-pointer list-none items-center gap-1 py-1 font-semibold [&::-webkit-details-marker]:hidden">
            <ChevronRight
              aria-hidden="true"
              className="size-4 transition-transform group-open/removed:rotate-90"
            />
            {v.removedList(removed.length)}
          </summary>
          <ul className="mt-1 flex flex-col divide-y divide-[#fed7aa]">
            {removed.map((line, i) => (
              <Post key={i} line={line} amount={amountOf(line)} gone>
                {measure(line.quantityMilli, line.unitLabel)}
              </Post>
            ))}
          </ul>
        </details>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </section>
  );
}
