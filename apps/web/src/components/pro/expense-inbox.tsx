"use client";

import {
  EXPENSE_BULK_MAX_FILES,
  expenseInboxCounts,
  expensePieceAlert,
  expensePieceChantier,
  expensePieceSourceLabel,
  expensePieceTitle,
  expensePieceTtcCents,
  shortChantierTitle,
  type ExpenseChantierOption,
  type ExpensePiece,
  type ExpensePieceSource,
} from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Files, Mail, Sparkles, User, Zap, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import { useRef, useState, useTransition } from "react";
import { MoreMenu } from "@/components/more-menu";
import { Alert, Button, ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { agendaActivityQuery } from "@/lib/artisan/agenda-queries";
import {
  depositExpensePiece,
  dismissExpensePiece,
  validateExpensePiece,
  validateExpensePieces,
} from "@/lib/artisan/expense-actions";
import { uploadExpenseDocument } from "@/lib/artisan/expense-upload";
import {
  MONEY_KEY,
  expenseChantierOptions,
  expenseInboxKey,
  type ExpenseInboxData,
} from "@/lib/artisan/money-data";
import { formatCentsSigned, formatDayMonthAbbr } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { useProSpace } from "./app/space-context";

const t = fr.pro.expenses;
const b = t.inbox;

/**
 * Tuile de la source (maquette P115Boite) : e-mail bleu, dépôt groupé violet, équipe vert ;
 * facture électronique bleue (maquette P119Reception).
 */
const SOURCE_TILES: Record<ExpensePieceSource, { icon: LucideIcon; className: string }> = {
  email: { icon: Mail, className: "bg-primary-soft text-primary-strong" },
  depot_groupe: { icon: Files, className: "bg-[#efe8ff] text-[#7c3aed]" },
  ticket: { icon: User, className: "bg-success-soft text-success" },
  facture_electronique: { icon: Zap, className: "bg-primary-soft text-primary-strong" },
};

/** Boutons en pilule de 40 px de la maquette. */
const pill = "!min-h-10 !rounded-pill !px-4 !text-sm";

/**
 * « Zéro saisie » (lot 115 C, F-302, ADR 0495, maquette P115Boite) : le dépôt groupé (jusqu'à 20
 * factures, lues une par une) et la boîte « À vérifier ». Une pièce en attente ne compte nulle
 * part : elle devient une dépense quand le patron la valide. Doublons et « Tout valider » :
 * @menao/core (expense-inbox). `emailAddress` (F-304, ADR 0497) : adresse de transfert de
 * l'entreprise, à droite du dépôt ; null tant que la réception par e-mail n'est pas en service.
 */
export function ExpenseInbox({
  inbox,
  emailAddress = null,
}: {
  inbox: ExpenseInboxData;
  emailAddress?: string | null;
}) {
  const { artisanId } = useProSpace();
  const queryClient = useQueryClient();
  const [supabase] = useState(createClient);
  // Chantiers de l'artisan, déjà en cache pour la liste des chantiers : sert au chantier proposé.
  const { data: chantiers } = useQuery({
    ...agendaActivityQuery(supabase, artisanId),
    select: (activity) => expenseChantierOptions(activity.chantiers),
  });
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [acting, startAction] = useTransition();

  const refresh = () => queryClient.invalidateQueries({ queryKey: MONEY_KEY });

  async function deposit(list: FileList | null | undefined) {
    const all = Array.from(list ?? []);
    if (all.length === 0 || progress) return;
    const files = all.slice(0, EXPENSE_BULK_MAX_FILES);
    const notices: string[] = [];
    if (all.length > files.length) notices.push(b.tooMany(EXPENSE_BULK_MAX_FILES));
    let failed = 0;
    setNotice(null);
    for (const [index, file] of files.entries()) {
      setProgress({ done: index + 1, total: files.length });
      const uploaded = await uploadExpenseDocument(file);
      if ("error" in uploaded) {
        failed += 1;
        continue;
      }
      const status = await depositExpensePiece(uploaded.path);
      if (status === "rate_limited") {
        notices.push(b.rateLimited);
        break;
      }
      if (status === "ok") {
        void queryClient.invalidateQueries({ queryKey: expenseInboxKey(artisanId) });
      } else failed += 1;
    }
    if (failed > 0) notices.push(b.failed(failed));
    setProgress(null);
    setNotice(notices.length > 0 ? notices.join(" ") : null);
    if (fileInput.current) fileInput.current.value = "";
    await refresh();
  }

  const act = (action: () => Promise<boolean>) =>
    startAction(async () => {
      setNotice(null);
      const done = await action();
      if (!done) setNotice(b.actionFailed);
      await refresh();
    });

  const { pieces, recorded } = inbox;
  const counts = expenseInboxCounts(pieces, recorded);
  const rows = pieces.map((piece) => ({
    piece,
    alert: expensePieceAlert(piece, recorded, pieces),
    chantier: chantiers ? expensePieceChantier(piece, chantiers) : null,
  }));
  const busy = acting || progress !== null || !chantiers;

  const validateAll = () =>
    act(async () => {
      const choices = rows
        .filter((row) => !row.alert.incomplete && row.alert.duplicate === null)
        .map((row) => ({ id: row.piece.id, chantierId: row.chantier?.chantierId ?? null }));
      return (await validateExpensePieces(choices)) === choices.length;
    });

  return (
    <>
      <input
        ref={fileInput}
        type="file"
        multiple
        accept="application/pdf,image/jpeg,image/png"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => void deposit(event.target.files)}
      />
      <div className="flex flex-col gap-3.5 lg:flex-row">
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void deposit(event.dataTransfer.files);
          }}
          className={`flex min-w-0 flex-1 flex-wrap items-center gap-3.5 rounded-[1.125rem] border-2 border-dashed p-[1.125rem] transition-colors ${
            dragging ? "border-primary bg-primary-softer" : "border-border bg-surface"
          }`}
        >
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#efe8ff] text-[#7c3aed]"
          >
            <Files className="size-[1.375rem]" />
          </span>
          <span className="flex min-w-48 flex-1 flex-col">
            <b className="text-[0.9375rem]">{b.dropTitle}</b>
            <span className="text-[0.8125rem] text-label">{b.dropText}</span>
          </span>
          <Button
            type="button"
            variant="secondary"
            block={false}
            className={pill}
            disabled={progress !== null}
            onClick={() => fileInput.current?.click()}
          >
            {b.choose}
          </Button>
        </div>
        {emailAddress && <EmailForward address={emailAddress} />}
      </div>
      {progress && <Alert tone="info">{b.progress(progress.done, progress.total)}</Alert>}
      {notice && <Alert tone="error">{notice}</Alert>}

      {pieces.length > 0 && (
        <section
          aria-labelledby="depenses-a-verifier"
          className="flex flex-col rounded-card border border-border bg-surface px-5 pt-[1.125rem] pb-1.5 shadow-card sm:px-[1.375rem]"
        >
          <div className="flex min-h-10 items-center justify-between gap-3 pb-2">
            <span className="flex items-center gap-2.5">
              <h2
                id="depenses-a-verifier"
                className="font-sans text-base font-bold tracking-normal"
              >
                {b.title}
              </h2>
              <span className="inline-flex items-center rounded-full bg-[#ffedd5] px-2.5 py-1 text-[0.78125rem] leading-none font-bold text-[#ea580c]">
                {counts.pending}
              </span>
            </span>
            {counts.validatable > 0 && (
              <Button
                type="button"
                variant="secondary"
                block={false}
                className={pill}
                disabled={busy}
                onClick={validateAll}
              >
                {b.validateAll(counts.validatable)}
              </Button>
            )}
          </div>
          <ul className="flex flex-col">
            {rows.map(({ piece, alert, chantier }) => (
              <PieceRow
                key={piece.id}
                piece={piece}
                warning={
                  alert.duplicate?.of === "depense"
                    ? b.duplicateRecorded(formatDayMonthAbbr(alert.duplicate.recordedOn))
                    : alert.duplicate
                      ? b.duplicatePending
                      : alert.incomplete
                        ? b.incomplete
                        : null
                }
                chantier={
                  chantier?.chantierId
                    ? (chantiers?.find((option) => option.id === chantier.chantierId) ?? null)
                    : null
                }
                chantiersReady={chantiers !== undefined}
                validatable={!alert.incomplete}
                busy={busy}
                onValidate={() =>
                  act(() => validateExpensePiece(piece.id, chantier?.chantierId ?? null))
                }
                onDismiss={() => {
                  if (!window.confirm(b.dismissConfirm)) return;
                  act(() => dismissExpensePiece(piece.id));
                }}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/**
 * « Ou transférez-les par e-mail » (maquette P115Boite, F-304) : l'adresse de l'entreprise, à
 * donner à ses fournisseurs ou pour transférer ses factures, et le bouton « Copier ».
 */
function EmailForward({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Copie refusée par le navigateur : l'adresse reste sélectionnable.
    }
  }
  const at = address.lastIndexOf("@");
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3.5 rounded-[1.125rem] border border-border bg-surface p-[1.125rem]">
      <span
        aria-hidden="true"
        className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-strong"
      >
        <Mail className="size-[1.375rem]" />
      </span>
      <span className="flex min-w-48 flex-1 flex-col">
        <b id="depenses-adresse-email" className="text-[0.9375rem]">
          {b.emailTitle}
        </b>
        {/* Coupée de préférence avant « @ » quand la place manque. */}
        <span className="font-mono text-[0.8125rem] font-semibold [overflow-wrap:anywhere] text-primary-strong select-all">
          {address.slice(0, at)}
          <wbr />
          {address.slice(at)}
        </span>
      </span>
      <Button
        type="button"
        variant="secondary"
        block={false}
        className={pill}
        aria-describedby="depenses-adresse-email"
        onClick={() => void copy()}
      >
        <span aria-live="polite">{copied ? b.emailCopied : b.emailCopy}</span>
      </Button>
    </div>
  );
}

function PieceRow({
  piece,
  warning,
  chantier,
  chantiersReady,
  validatable,
  busy,
  onValidate,
  onDismiss,
}: {
  piece: ExpensePiece;
  warning: string | null;
  chantier: ExpenseChantierOption | null;
  chantiersReady: boolean;
  validatable: boolean;
  busy: boolean;
  onValidate: () => void;
  onDismiss: () => void;
}) {
  const tile = SOURCE_TILES[piece.source];
  const ttc = expensePieceTtcCents(piece);
  // Facture électronique (lot 119) : sa source est dite par la pastille, à côté du fournisseur.
  const received = piece.source === "facture_electronique";
  // « Facture FA-88213 · 12 janv. · Reçue par e-mail »
  const detail = [
    piece.kind ? [t.kinds[piece.kind], piece.reference].filter(Boolean).join(" ") : null,
    piece.issued_on ? formatDayMonthAbbr(piece.issued_on) : null,
    received ? null : expensePieceSourceLabel(piece, b.sources),
  ]
    .filter(Boolean)
    .join(" · ");
  const place = !chantiersReady ? null : chantier ? (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-[0.8125rem] text-label">
      <Sparkles aria-hidden="true" className="size-3 shrink-0" />
      <span className="truncate">{shortChantierTitle(chantier.title)}</span>
    </span>
  ) : (
    <span className="inline-flex items-center rounded-full bg-[#ffedd5] px-2.5 py-1 text-[0.78125rem] leading-none font-bold whitespace-nowrap text-[#ea580c]">
      {t.toClassify}
    </span>
  );
  return (
    <li className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 border-t border-[#ece8df] py-[0.8125rem]">
      <span className="flex min-w-56 flex-1 items-center gap-3.5">
        <span
          aria-hidden="true"
          className={`flex size-[2.375rem] shrink-0 items-center justify-center rounded-xl ${tile.className}`}
        >
          <tile.icon className="size-[1.1875rem]" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-center gap-2">
            <b className="truncate text-[0.90625rem]">{expensePieceTitleOrUnread(piece)}</b>
            {received && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-[0.71875rem] font-bold whitespace-nowrap text-primary-strong">
                <Zap aria-hidden="true" className="size-3" />
                {b.sources.facture_electronique}
              </span>
            )}
          </span>
          <span className="text-[0.8125rem] text-muted-foreground">{detail}</span>
          {warning && (
            <span className="inline-flex items-center gap-1 text-[0.78125rem] font-semibold text-[#ea580c]">
              <CircleAlert aria-hidden="true" className="size-[0.8125rem] shrink-0" />
              {warning}
            </span>
          )}
          <span className="mt-1 lg:hidden">{place}</span>
        </span>
      </span>
      <span className="hidden w-[13.125rem] min-w-0 lg:flex">{place}</span>
      <b
        className={`w-[6.25rem] text-right text-[0.90625rem] tabular-nums ${ttc !== null && ttc < 0 ? "text-danger" : ""}`}
      >
        {ttc === null ? "—" : formatCentsSigned(ttc)}
      </b>
      <span className="flex items-center justify-end gap-2 lg:w-[14.5rem]">
        <ButtonLink
          href={`/pro/depenses/nouvelle?piece=${piece.id}` as Route}
          variant="secondary"
          className={pill}
        >
          {b.open}
        </ButtonLink>
        {validatable && (
          <Button type="button" block={false} className={pill} disabled={busy} onClick={onValidate}>
            {b.validate}
          </Button>
        )}
        <MoreMenu
          compact
          label={fr.pro.lists.more}
          items={[
            // Une facture électronique ne s'écarte pas : elle se refuse, depuis la pièce ouverte.
            received
              ? {
                  kind: "link",
                  label: t.received.refuse,
                  href: `/pro/depenses/nouvelle?piece=${piece.id}&refuser`,
                }
              : { kind: "action", label: b.dismiss, onSelect: onDismiss },
          ]}
        />
      </span>
    </li>
  );
}

/** Fournisseur lu (ou titre), sinon « Pièce non lue ». */
function expensePieceTitleOrUnread(piece: ExpensePiece): string {
  return piece.supplier_name?.trim() || expensePieceTitle(piece) || b.unread;
}
