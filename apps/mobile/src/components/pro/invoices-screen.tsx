import { invoiceElectronicMention, invoiceFigures, parisToday, teamCan } from "@menao/core";
import { router } from "expo-router";
import { Euro, FileText, ReceiptText, Undo2 } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { StyleSheet, Text } from "react-native";
import Animated from "react-native-reanimated";
import { EmptyState } from "@/components/empty-state";
import { FiguresSkeleton, ListRowsSkeleton } from "@/components/skeletons";
import { ExampleBadge, ExampleLock } from "@/components/examples";
import { ListGroup, ListHeader, ListRow, MoreButton } from "@/components/list-kit";
import { FicheButton } from "@/components/pro/fiche-kit";
import {
  InvoiceActionsSheet,
  type InvoiceActionsTarget,
} from "@/components/pro/invoice-actions-sheet";
import { MoneyActions, MoneyFigures } from "@/components/pro/money-kit";
import { TabHeader } from "@/components/tab-header";
import { TopBar } from "@/components/top-bar";
import { fr } from "@/i18n/fr";
import { useExamplesActive } from "@/lib/examples";
import { formatCents, formatDayMonthNumeric } from "@/lib/format";
import { sharePdf } from "@/lib/pdf";
import { loadInvoiceEReporting } from "@/lib/einvoice";
import { loadArtisanInvoices, shareInvoicesCsv } from "@/lib/pro-documents";
import { invoiceNetText } from "@/lib/retention-view";
import { useTeamPosition } from "@/lib/team";
import { useFocusData } from "@/lib/use-focus-data";
import { useNarrow } from "@/lib/use-narrow";
import { Notice, Screen, useReveal } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proInvoices;

/**
 * Factures de l'artisan (F-35), en lignes comme sur le site (ADR 0189) : chiffres clés (facturé
 * ce mois et cette année, calculs de @menao/core), puis les factures émises en son nom à chaque
 * paiement, une ligne par facture, qui se partage en PDF. « Envoi au comptable » en bouton,
 * l'export dans « … » (refonte « Nette », lot 2). Exemples (ADR 0184) : la facture d'exemple n'a pas de PDF, rien ne s'exporte. Dans
 * l'onglet Argent (ADR 0188), sous les puces Devis · Factures · Dépenses (`switcher`) ; sinon
 * écran ouvert par-dessus les onglets, avec la barre de retour.
 */
export function ArtisanInvoicesScreen({ switcher }: { switcher?: ReactNode } = {}) {
  const [invoices, reload] = useFocusData(loadArtisanInvoices, undefined, "tab:factures");
  // Déclaration des ventes aux particuliers (lot 121) : mention sous chaque facture.
  const [ereporting] = useFocusData(loadInvoiceEReporting, undefined, "tab:factures:declaration");
  const examples = useExamplesActive();
  // « Facture libre », « Envoi au comptable » et « … » sur une ligne : sans icône sur un téléphone.
  const narrow = useNarrow(430);
  const [busy, setBusy] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [actions, setActions] = useState<InvoiceActionsTarget | null>(null);
  const position = useTeamPosition();
  // Facture libre, avoir, règlement : le patron et qui tient la comptabilité (ADR 0241).
  const manage = !examples && teamCan(position ?? "patron", "accounting");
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

  if (invoices === undefined) {
    return (
      <Screen header={switcher ? undefined : <TopBar />}>
        {switcher ? <TabHeader title={fr.tabs.money}>{switcher}</TabHeader> : null}
        {switcher ? null : <ListHeader title={t.title} />}
        <FiguresSkeleton />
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
    parisToday(),
  );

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

  return (
    <Screen header={switcher ? undefined : <TopBar />} onRefresh={reload}>
      {switcher ? <TabHeader title={fr.tabs.money}>{switcher}</TabHeader> : null}
      {switcher ? null : <ListHeader title={t.title} />}
      <Animated.View entering={reveal} style={styles.revealed}>
        {invoices === null ? <Notice tone="error">{t.error}</Notice> : null}
        {failure ? <Notice tone="error">{failure}</Notice> : null}
        {invoices ? (
          <MoneyFigures
            figures={[
              {
                label: t.figures.month,
                value: formatCents(figures.monthCents),
                hint: t.figures.monthHint(figures.monthCount),
              },
              { label: t.figures.year, value: formatCents(figures.yearCents) },
            ]}
          />
        ) : null}
        <ExampleLock locked={examples}>
          <MoneyActions>
            {manage ? (
              <FicheButton
                label={t.newFree}
                icon={narrow ? undefined : ReceiptText}
                grow="fit"
                onPress={() => router.push("/pro-facture-libre")}
              />
            ) : null}
            <FicheButton
              label={fr.proAccountant.title}
              variant="secondary"
              icon={narrow ? undefined : FileText}
              grow="fit"
              onPress={() => router.push("/pro-comptable")}
            />
            {list.length > 0 ? (
              <MoreButton items={[{ label: t.export, onPress: exportCsv }]} />
            ) : null}
          </MoneyActions>
        </ExampleLock>
        {invoices && invoices.length === 0 ? (
          <EmptyState illustration="documents">{t.empty}</EmptyState>
        ) : list.length > 0 ? (
          <ListGroup>
            {list.map((invoice) => {
              const creditedCents = credited.get(invoice.id) ?? 0;
              const remainingCents = invoice.totalTtcCents - creditedCents;
              // Retenue de garantie (lot 114) : le client paie le net, le total TTC reste affiché.
              const retentionCents = invoice.retentionCents ?? 0;
              const avoir = invoice.kind === "avoir";
              const toPay =
                (invoice.kind === "libre" || invoice.kind === "situation") &&
                !invoice.paidOn &&
                remainingCents > 0;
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
                  title={invoice.client || invoice.numero}
                  detail={[
                    invoice.numero,
                    formatDayMonthNumeric(invoice.issuedOn),
                    invoiceNetText(invoice.totalTtcCents, retentionCents),
                    toPay && invoice.dueOn ? t.dueBy(formatDayMonthNumeric(invoice.dueOn)) : null,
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
                  badge={examples ? <ExampleBadge /> : undefined}
                  icon={{
                    icon: avoir ? Undo2 : invoice.kind === "libre" ? ReceiptText : Euro,
                    tone: avoir ? "neutral" : toPay ? "warning" : "success",
                  }}
                  value={formatCents(avoir ? -invoice.totalTtcCents : invoice.totalTtcCents)}
                  status={
                    toPay
                      ? { text: t.toPay, tone: "warning" }
                      : {
                          text:
                            invoice.kind === "acompte_avenant" && invoice.amendmentNumber
                              ? t.kindOfAmendment(t.kinds[invoice.kind], invoice.amendmentNumber)
                              : t.kinds[invoice.kind],
                          tone: "neutral",
                        }
                  }
                  statusBelow
                />
              );
            })}
          </ListGroup>
        ) : null}
        {list.length > 0 ? <Text style={styles.hint}>{t.figures.hint}</Text> : null}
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
  hint: { fontFamily: theme.font.regular, fontSize: 13, color: theme.colors["muted-foreground"] },
});
