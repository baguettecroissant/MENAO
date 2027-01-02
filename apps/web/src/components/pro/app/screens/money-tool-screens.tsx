"use client";

import {
  artisanDay,
  defaultExpenseChantier,
  expensePieceChantier,
  expensePiecePrefill,
  expensePieceTitle,
  expensePrefillValues,
  formatEurosInput,
  parisToday,
} from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { PageLoading } from "@/components/page-loading";
import { ExpenseForm } from "@/components/pro/expense-form";
import { type InvoiceChangeView, InvoicePrices } from "@/components/pro/invoice-prices";
import { LibraryImport } from "@/components/pro/library-import";
import { LibraryRaise } from "@/components/pro/library-raise";
import { LockedPage, PlanLocked } from "@/components/pro/plan-locked";
import { QuoteSettings } from "@/components/pro/quote-settings";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { ficheQuery } from "@/lib/artisan/fiche-queries";
import { libraryQuery } from "@/lib/artisan/library-queries";
import { quoteSettingsQuery } from "@/lib/artisan/quote-settings-queries";
import { agendaActivityQuery, agendaItemsQuery } from "@/lib/artisan/agenda-queries";
import {
  expenseChantierOptions,
  expenseInboxKey,
  fetchEInvoiceOriginalUrl,
  fetchExpenseInbox,
  fetchExpensePieceDocumentUrl,
} from "@/lib/artisan/money-data";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/client";
import { useProSpace } from "../space-context";
import { Gone } from "../gone";
import type { ScreenProps } from "./registry";

/**
 * Outils de la Bibliothèque et formulaires des dépenses, affichés par le navigateur (navigation
 * sans serveur, lot C, ADR 0416). La Bibliothèque, déjà en cache, apporte les droits de la
 * formule et les prix repérés : les outils s'ouvrent sans autre lecture.
 */

/** Page d'un outil de la Bibliothèque : retour, titre, contenu. */
function ToolPage({
  title,
  back = "/pro/bibliotheque",
  children,
}: {
  title: string;
  back?: string;
  children: ReactNode;
}) {
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href={back as AnyRoute}
          className="self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          ← {fr.pro.library.work.back}
        </Link>
        <h1 className="text-[1.75rem] leading-[1.05] sm:text-[2rem]">{title}</h1>
        {children}
      </div>
    </main>
  );
}

/**
 * Augmenter ses prix en un geste (F-149, ADR 0312, maquette lot 43) : ouvrages à prix fixé et/ou
 * prix d'achat, aperçu avant/après, annulable 24 h. Premium et Ultimate (ADR 0363).
 */
export function LibraryRaiseScreen() {
  const t = fr.pro.library.raise;
  const { data } = useQuery(libraryQuery);
  if (!data) return <PageLoading />;
  if (!data.rights.priceUpdates) {
    return (
      <LockedPage title={t.title}>
        <PlanLocked title={fr.pro.planLocked.raiseTitle} text={fr.pro.planLocked.raiseText} />
      </LockedPage>
    );
  }
  return (
    <ToolPage title={t.title}>
      <LibraryRaise
        works={data.library.works.map((w) => ({
          id: w.id,
          designation: w.designation,
          unit: w.unit,
          manualPriceCents: w.manual_price_cents,
        }))}
        supplies={data.library.supplies.map((s) => ({
          id: s.id,
          designation: s.designation,
          unit: s.unit,
          purchasePriceCents: s.purchase_price_cents,
        }))}
      />
    </ToolPage>
  );
}

/**
 * Importer son catalogue (F-148, ADR 0309-0310, maquette lot 42) : fichier Excel ou CSV, colonnes
 * reconnues, vérification, import. Premium et Ultimate (ADR 0363).
 */
export function LibraryImportScreen() {
  const t = fr.pro.library.importer;
  const { artisanId } = useProSpace();
  const params = useSearchParams();
  const { data } = useQuery(libraryQuery);
  if (!data) return <PageLoading />;
  return (
    <ToolPage title={t.title}>
      {data.rights.catalogImport ? (
        <LibraryImport
          artisanId={artisanId}
          initialKind={params.get("type") === "fournitures" ? "fournitures" : "ouvrages"}
        />
      ) : (
        <PlanLocked title={fr.pro.planLocked.importTitle} text={fr.pro.planLocked.importText} />
      )}
    </ToolPage>
  );
}

/**
 * Prix d'achat repérés dans les factures (F-149, ADR 0311, maquette lot 43) : factures lues dans
 * « Dépenses » rapprochées des fournitures ; l'artisan coche et met à jour.
 */
export function InvoicePricesScreen() {
  const t = fr.pro.library.invoices;
  const { data } = useQuery(libraryQuery);
  if (!data) return <PageLoading />;
  if (!data.rights.priceUpdates) {
    return (
      <LockedPage title={t.title}>
        <PlanLocked title={fr.pro.planLocked.pricesTitle} text={fr.pro.planLocked.pricesText} />
      </LockedPage>
    );
  }
  const prices = data.invoicePrices;
  const supplies = new Map(data.library.supplies.map((s) => [s.id, s]));
  const changes: InvoiceChangeView[] = prices.changes.map((c) => ({
    ...c,
    designation: supplies.get(c.supplyId)?.designation ?? "",
    reference: supplies.get(c.supplyId)?.reference ?? null,
  }));
  const empty = changes.length === 0 && prices.fresh.length === 0;
  return (
    <ToolPage title={t.title} back="/pro/bibliotheque?vue=fournitures">
      {empty ? (
        <div className="flex flex-col items-start gap-4 rounded-card border border-border bg-surface p-6">
          <p className="text-sm text-muted-foreground">{t.empty}</p>
          <ButtonLink
            href={"/pro/depenses" as AnyRoute}
            size="sm"
            variant="secondary"
            block={false}
          >
            {t.toExpenses}
          </ButtonLink>
        </div>
      ) : (
        <InvoicePrices
          changes={changes}
          fresh={prices.fresh}
          since={prices.since}
          works={prices.works}
        />
      )}
    </ToolPage>
  );
}

/** Chantiers proposés dans le formulaire d'une dépense : ceux de la liste des chantiers, en cache. */
function useExpenseChantiers() {
  const { artisanId } = useProSpace();
  const [supabase] = useState(createClient);
  const { data } = useQuery({
    ...agendaActivityQuery(supabase, artisanId),
    select: (activity) => expenseChantierOptions(activity.chantiers),
  });
  return data;
}

/**
 * Chantier du jour (jour de travaux en cours, sinon démarrage), comme sur l'accueil
 * (`artisanDay`) : proposé d'office pour une nouvelle dépense (F-269). Undefined pendant la lecture.
 */
function useTodayChantierId(today: string): string | null | undefined {
  const { artisanId } = useProSpace();
  const [supabase] = useState(createClient);
  const { data, isError } = useQuery({
    ...agendaItemsQuery(supabase, artisanId, today, today),
    select: (items) => artisanDay(items, new Date()).focus?.chantierId ?? null,
  });
  return isError ? null : data;
}

/** Page d'un formulaire de dépense : retour, titre, formulaire. */
function ExpensePage({
  back,
  backLabel,
  title,
  children,
}: {
  back: string;
  backLabel: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href={back as AnyRoute}
          className="self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          ← {backLabel}
        </Link>
        <h1 className="text-[1.75rem] leading-[1.05] sm:text-[2rem]">{title}</h1>
        {children}
      </div>
    </main>
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Pièce « À vérifier » ouverte pour être corrigée (F-302, ADR 0495, « Ouvrir ») : le formulaire
 * d'une dépense, rempli avec ce qui a été lu, la pièce à côté. L'enregistrer valide la pièce. Le
 * chantier n'est jamais rangé tout seul : celui du ticket est présélectionné, celui que désigne la
 * pièce est proposé (carte « Chantier proposé », ADR 0494).
 */
function PieceExpenseScreen({ pieceId, refusing }: { pieceId: string; refusing: boolean }) {
  const f = fr.pro.expenses.form;
  const { artisanId } = useProSpace();
  const [supabase] = useState(createClient);
  const [today] = useState(parisToday);
  // Formulaire de saisie : jamais relu sous les doigts de l'artisan.
  const { data: inbox } = useQuery({
    queryKey: expenseInboxKey(artisanId),
    queryFn: () => fetchExpenseInbox(supabase),
    refetchOnWindowFocus: false,
  });
  const { data: documentUrl } = useQuery({
    queryKey: [...expenseInboxKey(artisanId), "piece", pieceId],
    queryFn: () => fetchExpensePieceDocumentUrl(supabase, pieceId),
    refetchOnWindowFocus: false,
    // Lien signé de 10 minutes.
    staleTime: 5 * 60_000,
  });
  const chantiers = useExpenseChantiers();
  const piece = inbox?.pieces.find((candidate) => candidate.id === pieceId);
  // Facture électronique (lot 119, ADR 0503) : son fichier d'origine, lu au registre.
  const received = piece?.source === "facture_electronique";
  const { data: originalUrl } = useQuery({
    queryKey: [...expenseInboxKey(artisanId), "origine", pieceId],
    queryFn: () => fetchEInvoiceOriginalUrl(supabase, { pieceId }),
    enabled: received,
    refetchOnWindowFocus: false,
    staleTime: 5 * 60_000,
  });
  if (!inbox || !chantiers || documentUrl === undefined) return <PageLoading />;
  if (!piece) return <Gone kind="depense" />;
  if (received && originalUrl === undefined) return <PageLoading />;
  const { paid, ...prefill } = expensePrefillValues(expensePiecePrefill(piece));
  const place = expensePieceChantier(piece, chantiers);
  return (
    <ExpensePage back="/pro/depenses" backLabel={f.back} title={f.newTitle}>
      <ExpenseForm
        expenseId={null}
        pieceId={piece.id}
        initial={{
          supplierName: "",
          reference: "",
          kind: "facture",
          category: "",
          issuedOn: today,
          dueOn: "",
          paidOn: "",
          totalHt: "",
          totalTva: "",
          ...prefill,
          title: expensePieceTitle(piece) ?? "",
          paid: paid ? "on" : "",
          // Ticket : le chantier indiqué par l'ouvrier, que le patron confirme en enregistrant.
          chantierId: place.hint ? "" : (place.chantierId ?? ""),
          notes: piece.note ?? "",
          // Type et montants du fournisseur, avoir compris (champs verrouillés).
          ...(received && {
            kind: piece.kind ?? "facture",
            totalHt: piece.total_ht_cents === null ? "" : formatEurosInput(piece.total_ht_cents),
            totalTva: piece.total_tva_cents === null ? "" : formatEurosInput(piece.total_tva_cents),
          }),
        }}
        initialLines={piece.lines}
        received={received ? { originalUrl: originalUrl ?? null } : null}
        initialRefusing={received && refusing}
        hasDocument={documentUrl !== null}
        documentUrl={documentUrl}
        documentMime={piece.document_mime}
        chantiers={chantiers}
        initialProposal={
          place.hint && place.chantierId ? { chantierId: place.chantierId, hint: place.hint } : null
        }
      />
    </ExpensePage>
  );
}

/** Nouvelle dépense (F-62) : pièce en photo ou en PDF, lue par l'IA, puis vérifiée. */
export function NewExpenseScreen() {
  const params = useSearchParams();
  const pieceId = params.get("piece");
  return pieceId && UUID.test(pieceId) ? (
    // « refuser » : ouverte depuis « Refuser la facture » de la liste (facture électronique).
    <PieceExpenseScreen pieceId={pieceId} refusing={params.has("refuser")} />
  ) : (
    <ManualExpenseScreen />
  );
}

function ManualExpenseScreen() {
  const f = fr.pro.expenses.form;
  const params = useSearchParams();
  // Jour du formulaire fixé à l'ouverture (pas de changement en cours de saisie).
  const [today] = useState(parisToday);
  const chantiers = useExpenseChantiers();
  const todayChantier = useTodayChantierId(today);
  if (!chantiers || todayChantier === undefined) return <PageLoading />;
  // Chantier demandé, sinon le chantier du jour, sinon « À classer » (F-269).
  const chantierId = defaultExpenseChantier(chantiers, params.get("chantier"), todayChantier);
  return (
    <ExpensePage back="/pro/depenses" backLabel={f.back} title={f.newTitle}>
      <ExpenseForm
        expenseId={null}
        initial={{
          title: "",
          supplierName: "",
          reference: "",
          kind: "facture",
          category: "",
          issuedOn: today,
          dueOn: "",
          paidOn: "",
          paid: "",
          chantierId,
          totalHt: "",
          totalTva: "",
          notes: "",
        }}
        initialLines={[]}
        hasDocument={false}
        chantiers={chantiers}
      />
    </ExpensePage>
  );
}

/** Modification d'une dépense (F-62) : mêmes champs, pièce remplaçable. */
export function EditExpenseScreen({ params }: ScreenProps) {
  const f = fr.pro.expenses.form;
  const id = params.id ?? "";
  const queryClient = useQueryClient();
  // Formulaire de saisie : jamais relu sous les doigts de l'artisan.
  const { data: view } = useQuery({
    ...ficheQuery(queryClient, "depense", id),
    refetchOnWindowFocus: false,
  });
  const chantiers = useExpenseChantiers();
  if (!view || !chantiers) return <PageLoading />;
  if (view.kind === "absent") return <Gone kind="depense" />;
  const { expense } = view;
  return (
    <ExpensePage back={`/pro/depenses/${id}`} backLabel={expense.title} title={f.editTitle}>
      <ExpenseForm
        expenseId={id}
        initial={{
          title: expense.title,
          supplierName: expense.supplier_name ?? "",
          reference: expense.reference ?? "",
          kind: expense.kind,
          category: expense.category ?? "",
          issuedOn: expense.issued_on,
          dueOn: expense.due_on ?? "",
          paidOn: expense.paid_on ?? "",
          paid: expense.paid_on ? "on" : "",
          chantierId: expense.chantier_id ?? "",
          totalHt: formatEurosInput(expense.total_ht_cents),
          totalTva: formatEurosInput(expense.total_tva_cents),
          notes: expense.notes ?? "",
        }}
        initialLines={expense.lines}
        hasDocument={expense.document_path !== null}
        documentUrl={view.documentUrl}
        documentMime={expense.document_mime}
        chantiers={chantiers}
        received={
          expense.origin === "facture_electronique"
            ? { originalUrl: view.originalUrl ?? null }
            : null
        }
      />
    </ExpensePage>
  );
}

/**
 * « Mes réglages de devis » (F-235, ADR 0433 ; lot 116, ADR 0499) : Mes prix, Mes conditions et
 * Mon document, avec l'aperçu fidèle du devis.
 */
export function QuoteSettingsScreen() {
  const { data } = useQuery(quoteSettingsQuery);
  if (!data) return <PageLoading />;
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col px-4 py-6 sm:px-6 sm:py-10">
        <QuoteSettings view={data} />
      </div>
    </main>
  );
}
