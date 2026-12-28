import { invoiceElectronicMention, invoiceFigures, parisToday, teamCan } from "@menao/core";
import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { EmptyState } from "@/components/empty-state";
import { ExampleBadge, ExampleLock } from "@/components/examples";
import { ListRow, MoreButton } from "@/components/list-kit";
import { MiniSheet } from "@/components/mini-sheet";
import { FicheButton } from "@/components/pro/fiche-kit";
import {
  InvoiceActionsSheet,
  type InvoiceActionsTarget,
} from "@/components/pro/invoice-actions-sheet";
import { SectionHead } from "@/components/pro/money-kit";
import { MoneyHeader } from "@/components/pro/money-switcher";
import { MonthLists } from "@/components/pro/month-lists";
import { FiltersSkeleton, ListRowsSkeleton } from "@/components/skeletons";
import { fr } from "@/i18n/fr";
import { useExamplesActive } from "@/lib/examples";
import { formatCents, formatDayMonthAbbr, formatCentsWhole } from "@/lib/format";
import { sharePdf } from "@/lib/pdf";
import { loadInvoiceEReporting } from "@/lib/einvoice";
import { loadArtisanInvoices, shareInvoicesCsv, type ArtisanInvoice } from "@/lib/pro-documents";
import { invoiceNetText } from "@/lib/retention-view";
import { useTeamPosition } from "@/lib/team";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Screen, useReveal } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proInvoices;

/**
 * Factures de l'artisan (F-35), rangées par mois avec leur total comme sur le site (F-455,
 * ADR 0616) : émises en son nom à chaque paiement, une ligne par facture. Toucher une ligne ouvre
 * ses actions (PDF, règlement, avoir) ; une facture à régler ou refusée se dit dans l'en-tête de
 * son mois. Exporter et envoi au comptable dans « … ». Exemples (ADR 0184) : la facture d'exemple
 * n'a pas de PDF, rien ne s'exporte. Dans l'onglet Argent (ADR 0188), sous ses onglets
 * (`switcher`).
 */
export function ArtisanInvoicesScreen({ switcher }: { switcher: ReactNode }) {
  const [invoices, reload] = useFocusData(loadArtisanInvoices, undefined, "tab:factures");
  // Déclaration des ventes aux particuliers (lot 121) : mention sous chaque facture.
  const [ereporting] = useFocusData(loadInvoiceEReporting, undefined, "tab:factures:declaration");
  const examples = useExamplesActive();
  const [busy, setBusy] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [actions, setActions] = useState<InvoiceActionsTarget | null>(null);
  const position = useTeamPosition();
  // Facture libre, avoir, règlement : le patron et qui tient la comptabilité (ADR 0241).
  const accounting = teamCan(position ?? "patron", "accounting");
  const manage = accounting && !examples;
  const today = parisToday();
  const mentionOf = (invoice: { id: string; issuedOn: string }) => {
    const m = invoiceElectronicMention(
      ereporting,
      { id: invoice.id, issued_on: invoice.issuedOn },
      today,
    );
    if (!m) return null;
    if (m.source === "ereporting") return t.ereporting[m.state];
    // Client pro (lot 122) : état de l'envoi en facture électronique.
    const label = t.einvoiceSend.states[m.state] ?? null;
    return label && m.note ? t.einvoiceSend.withNote(label, m.note) : label;
  };
  // Facture refusée par le client pro (lot 122) : « Corriger et renvoyer », motif prérempli.
  const refusedReasonOf = (invoice: { id: string; issuedOn: string }) => {
    if (examples) return undefined;
    const m = invoiceElectronicMention(
      ereporting,
      { id: invoice.id, issued_on: invoice.issuedOn },
      today,
    );
    return m?.source === "emission" && m.state === "refusee"
      ? t.einvoiceSend.correctReason(m.note)
      : undefined;
  };
  // Squelette des lignes pendant le premier chargement, puis fondu (ADR 0192).
  const reveal = useReveal(invoices !== undefined);
  const header = <MoneyHeader switcher={switcher} />;

  if (invoices === undefined) {
    return (
      <Screen>
        {header}
        <FiltersSkeleton />
        <ListRowsSkeleton rows={4} />
      </Screen>
    );
  }
  const list = invoices ?? [];
  // Avoirs émis sur chaque facture (TTC) ; un avoir compte en négatif dans les chiffres.
  const credited = new Map<string, number>();
  for (const i of list) {
    if (i.kind === "avoir" && i.creditedInvoiceId) {
      credited.set(i.creditedInvoiceId, (credited.get(i.creditedInvoiceId) ?? 0) + i.totalTtcCents);
    }
  }
  const figures = invoiceFigures(
    list.map((i) => ({
      issuedOn: i.issuedOn,
      totalTtcCents: i.kind === "avoir" ? -i.totalTtcCents : i.totalTtcCents,
    })),
    today,
  );
  const remainingOf = (i: ArtisanInvoice) => i.totalTtcCents - (credited.get(i.id) ?? 0);
  /** Facture libre ou de situation pas encore réglée, avoirs et retenue déduits. */
  const isToPay = (i: ArtisanInvoice) =>
    (i.kind === "libre" || i.kind === "situation") &&
    !i.paidOn &&
    remainingOf(i) - (i.retentionCents ?? 0) > 0;
  /** Facture refusée par le client pro (lot 122), à corriger et renvoyer. */
  const isToCorrect = (i: ArtisanInvoice) =>
    i.kind !== "avoir" && remainingOf(i) > 0 && refusedReasonOf(i) !== undefined;

  async function exportCsv() {
    setFailure(null);
    const shared = await shareInvoicesCsv();
    if (!shared) setFailure(t.exportFailed);
  }

  async function share(id: string, numero: string) {
    setFailure(null);
    setBusy(id);
    const shared = await sharePdf({ invoiceId: id }, numero);
    setBusy(null);
    if (!shared) setFailure(fr.pdf.failed);
  }

  const row = (invoice: ArtisanInvoice) => {
    const creditedCents = credited.get(invoice.id) ?? 0;
    const remainingCents = remainingOf(invoice);
    // Retenue de garantie (lot 114) : le client paie le net, le total TTC reste affiché.
    const retentionCents = invoice.retentionCents ?? 0;
    const avoir = invoice.kind === "avoir";
    const toPay = isToPay(invoice);
    return (
      <ListRow
        key={invoice.id}
        label={t.view(invoice.numero)}
        onPress={
          examples
            ? undefined
            : manage
              ? () =>
                  setActions({
                    id: invoice.id,
                    numero: invoice.numero,
                    kind: invoice.kind,
                    client: invoice.client,
                    remainingCents,
                    dueCents: Math.max(0, remainingCents - retentionCents),
                    toPay,
                    creditable: !avoir && remainingCents > 0,
                    refusedReason: refusedReasonOf(invoice),
                  })
              : () => share(invoice.id, invoice.numero)
        }
        disabled={busy !== null}
        busy={busy === invoice.id}
        leading={<MiniSheet kind={avoir ? "avoir" : toPay ? "a_payer" : "facture"} />}
        title={invoice.client || invoice.numero}
        detail={[
          invoice.numero,
          formatDayMonthAbbr(invoice.issuedOn),
          invoiceNetText(invoice.totalTtcCents, retentionCents),
          toPay && invoice.dueOn ? t.dueBy(formatDayMonthAbbr(invoice.dueOn)) : null,
          creditedCents > 0
            ? remainingCents <= 0
              ? t.credited
              : t.partlyCredited(formatCents(creditedCents))
            : null,
          invoice.chantier,
          examples ? null : mentionOf(invoice),
        ]
          .filter(Boolean)
          .join(" · ")}
        detailLines={3}
        badge={examples ? <ExampleBadge /> : undefined}
        value={formatCents(avoir ? -invoice.totalTtcCents : invoice.totalTtcCents)}
        status={
          toPay
            ? { text: t.toPay, tone: "warning" }
            : {
                text:
                  invoice.kind === "acompte_avenant" && invoice.amendmentNumber
                    ? t.kindOfAmendment(t.kinds[invoice.kind], invoice.amendmentNumber)
                    : t.kinds[invoice.kind],
                tone: avoir ? "neutral" : "success",
              }
        }
        statusBelow
        valueBelow
      />
    );
  };

  return (
    <Screen onRefresh={reload}>
      {header}
      <Animated.View entering={reveal} style={styles.revealed}>
        {invoices === null ? <Notice tone="error">{t.error}</Notice> : null}
        {failure ? <Notice tone="error">{failure}</Notice> : null}
        <SectionHead
          title={t.title}
          detail={figures.yearCents > 0 ? t.yearLine(formatCentsWhole(figures.yearCents)) : null}
        >
          {accounting ? (
            <ExampleLock locked={examples}>
              <View style={styles.actions}>
                {manage ? (
                  <FicheButton
                    label={t.newFree}
                    icon={Plus}
                    onPress={() => router.push("/pro-facture-libre")}
                  />
                ) : null}
                <MoreButton
                  items={[
                    ...(list.length > 0 ? [{ label: t.export, onPress: exportCsv }] : []),
                    {
                      label: fr.proAccountant.title,
                      onPress: () => router.push("/pro-comptable"),
                    },
                  ]}
                />
              </View>
            </ExampleLock>
          ) : null}
        </SectionHead>
        {invoices && invoices.length === 0 ? (
          <EmptyState illustration="documents">{t.empty}</EmptyState>
        ) : null}
        <MonthLists
          rows={list}
          dateOf={(i) => i.issuedOn}
          centsOf={(i) => (i.kind === "avoir" ? -i.totalTtcCents : i.totalTtcCents)}
          countOf={(rows) => {
            const credits = rows.filter((i) => i.kind === "avoir").length;
            const count = rows.length - credits;
            return [count > 0 && t.countLine(count), credits > 0 && t.countCredits(credits)]
              .filter(Boolean)
              .join(" · ");
          }}
          pendingOf={(rows) => {
            const unpaid = rows.filter(isToPay).length;
            const toCorrect = rows.filter(isToCorrect).length;
            return (
              [unpaid > 0 && t.countToPay(unpaid), toCorrect > 0 && t.countRefused(toCorrect)]
                .filter(Boolean)
                .join(" · ") || null
            );
          }}
        >
          {row}
        </MonthLists>
      </Animated.View>
      <InvoiceActionsSheet
        target={actions}
        onShare={(id, numero) => void share(id, numero)}
        onClose={() => setActions(null)}
        onDone={() => {
          setActions(null);
          reload();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  revealed: { gap: theme.spacing(4) },
  actions: { flexDirection: "row", alignItems: "center", gap: theme.spacing(2) },
});
