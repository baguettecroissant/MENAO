import {
  expenseMonthFigures,
  expenseStatus,
  expensesSummary,
  matchesExpenseFilter,
  matchesExpenseQuery,
  parisToday,
  teamCan,
  EXPENSE_BULK_MAX_FILES,
  EXPENSE_FILTERS,
  einvoiceSyncOnOpen,
  type ExpenseFilter,
  type ExpenseRow,
  type ExpenseStatus,
} from "@menao/core";
import { router } from "expo-router";
import { Camera, Check, FolderOpen, PenLine, RotateCcw, Trash2 } from "lucide-react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { EmptyState } from "@/components/empty-state";
import { FiltersSkeleton, ListRowsSkeleton } from "@/components/skeletons";
import { ExampleBadge, ExampleLock } from "@/components/examples";
import {
  ListFilters,
  ListGroup,
  ListRow,
  ListSearch,
  type ListTone,
  MoreButton,
  Swipe,
} from "@/components/list-kit";
import { MiniSheet } from "@/components/mini-sheet";
import { ExpenseEmailCard } from "@/components/pro/expense-email-card";
import { ExpenseInboxCard } from "@/components/pro/expense-inbox-card";
import { FicheButton } from "@/components/pro/fiche-kit";
import { FoldGroup, FoldRow } from "@/components/pro/fold";
import { MoneyActions, SectionHead } from "@/components/pro/money-kit";
import { MoneyHeader } from "@/components/pro/money-switcher";
import { MonthLists } from "@/components/pro/month-lists";
import { fr } from "@/i18n/fr";
import { allowAi } from "@/lib/ai-consent";
import { loadEInvoiceConnection, syncEInvoices } from "@/lib/einvoice";
import { useExamplesActive } from "@/lib/examples";
import {
  depositExpensePieces,
  loadExpenseInboundAddress,
  loadExpenseInbox,
} from "@/lib/expense-inbox";
import { formatCents, formatCentsMinus, formatDayMonthAbbr, formatCentsWhole } from "@/lib/format";
import { pickPhotos } from "@/lib/photos";
import {
  deleteExpense,
  hideExpense,
  loadExpenses,
  setExpensePaid,
  shareExpensesCsv,
  unhideExpense,
} from "@/lib/pro-expenses";
import { invalidateScreen } from "@/lib/screen-cache";
import { runUndoable } from "@/lib/undo";
import { prefetchExpense } from "@/lib/prefetch";
import { useTeamPosition } from "@/lib/team";
import { useFocusData } from "@/lib/use-focus-data";
import { Body, Notice, Screen, toast, useReveal } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proExpenses;

/** Couleur du statut, comme sur le site ; l'orangé reste à « À classer », qui demande une action. */
const STATUS_TONE: Record<ExpenseStatus, ListTone> = {
  paye: "success",
  en_retard: "danger",
  a_payer: "neutral",
};

/**
 * Dépenses de l'artisan (F-62), rangées comme sur le site (F-455, ADR 0616) : le mois et sa TVA en
 * une phrase, « Photo du ticket » et « Saisir », puis ce qui reste à payer (la part en retard
 * dite), les dépenses sans chantier en une ligne et les payées par mois. Filtres et recherche
 * gardés. Exporter, envoi au comptable et factures électroniques dans « … ». Exemples (ADR 0184) :
 * les dépenses fictives s'ouvrent, les actions restent inactives. Dans l'onglet Argent (ADR 0188),
 * sous ses onglets (`switcher`).
 */
export function ArtisanExpensesScreen({ switcher }: { switcher: ReactNode }) {
  const [expenses, reloadExpenses] = useFocusData(loadExpenses, undefined, "tab:depenses");
  // Pièces « À vérifier » (F-302, ADR 0495) : à part des dépenses, qu'elles ne touchent pas avant
  // d'être validées.
  const [inbox, reloadInbox] = useFocusData(loadExpenseInbox);
  // Adresse de transfert par e-mail (F-304, ADR 0497) : null tant que la réception est fermée.
  const [emailAddress] = useFocusData(loadExpenseInboundAddress);
  // Facture électronique (lot 120, ADR 0504) : null pour l'équipe. Reliée : une relève en tâche de
  // fond à l'ouverture (sans attendre ni rien afficher), puis « À vérifier » relu si des factures
  // sont arrivées.
  const [einvoice] = useFocusData(loadEInvoiceConnection, undefined, "argent:fe");
  const synced = useRef(false);
  const syncNow = einvoiceSyncOnOpen(einvoice ?? null);
  useEffect(() => {
    if (!syncNow || synced.current) return;
    synced.current = true;
    syncEInvoices()
      .then((received) => (received > 0 ? reloadInbox() : undefined))
      .catch(() => undefined);
  }, [syncNow, reloadInbox]);
  // Dépôt groupé en cours : « Lecture 3 sur 12… ».
  const [depositing, setDepositing] = useState<string | null>(null);
  const examples = useExamplesActive();
  // Export et envoi au comptable : le patron et qui tient la comptabilité (ADR 0241).
  const accounting = teamCan(useTeamPosition() ?? "patron", "accounting");
  const [filter, setFilter] = useState<ExpenseFilter>("toutes");
  const [query, setQuery] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  // Payée ou non depuis la liste : affiché tout de suite, avant le serveur (ADR 0195, 0196).
  const [paidOverrides, setPaidOverrides] = useState<Record<string, string | null>>({});
  // Squelette des lignes pendant le premier chargement, puis fondu (ADR 0192).
  const reveal = useReveal(expenses !== undefined);
  const header = <MoneyHeader switcher={switcher} />;

  if (expenses === undefined) {
    return (
      <Screen>
        {header}
        <FiltersSkeleton />
        <ListRowsSkeleton />
      </Screen>
    );
  }
  const reload = async () => {
    await Promise.all([reloadExpenses(), reloadInbox()]);
  };

  // Dépôt groupé (F-302) : jusqu'à 20 photos de la photothèque, lues une par une, qui arrivent
  // dans « À vérifier ».
  async function depositMany() {
    setFailure(null);
    if (!(await allowAi())) return setFailure(fr.aiConsent.needed);
    const picked = await pickPhotos("library", EXPENSE_BULK_MAX_FILES);
    if ("error" in picked) return setFailure(picked.error);
    if (picked.photos.length === 0) return;
    const result = await depositExpensePieces(picked.photos, (done, total) =>
      setDepositing(t.inbox.progress(done, total)),
    );
    setDepositing(null);
    await reloadInbox();
    if (result.rateLimited) setFailure(t.inbox.rateLimited);
    else if (result.failed > 0) setFailure(t.inbox.failed(result.failed));
  }

  const today = parisToday();
  const list = (expenses ?? []).map((expense) =>
    expense.id in paidOverrides
      ? { ...expense, paid_on: paidOverrides[expense.id] ?? null }
      : expense,
  );
  const dropOverride = (id: string) => setPaidOverrides(({ [id]: _dropped, ...rest }) => rest);

  async function setPaid(id: string, paid: boolean) {
    setPaidOverrides((current) => ({ ...current, [id]: paid ? today : null }));
    const ok = await setExpensePaid(id, paid);
    if (!ok) {
      dropOverride(id);
      toast.error(fr.proExpenses.detail.actionFailed);
      return;
    }
    await reload();
    dropOverride(id);
    toast.undo(
      paid ? fr.proExpenses.detail.markedPaid : fr.proExpenses.detail.markedUnpaid,
      fr.toastUndo,
      () => void setPaid(id, !paid),
    );
  }

  // Suppression annulable, comme dans la fiche (ADR 0195).
  function remove(id: string) {
    runUndoable({
      message: fr.proExpenses.detail.deleted,
      apply: () => {
        hideExpense(id);
        invalidateScreen("tab:depenses");
      },
      revert: () => {
        unhideExpense(id);
        invalidateScreen("tab:depenses");
      },
      commit: async () => {
        const ok = await deleteExpense(id);
        unhideExpense(id);
        invalidateScreen("tab:depenses");
        return ok;
      },
      failed: fr.proExpenses.detail.actionFailed,
    });
  }
  const rows = list.filter(
    (expense) =>
      matchesExpenseFilter(expense, filter, today) && matchesExpenseQuery(expense, query),
  );
  const summary = expensesSummary(list, today);
  const month = expenseMonthFigures(
    list.map((expense) => ({
      issuedOn: expense.issued_on,
      totalTtcCents: expense.total_ttc_cents,
      totalTvaCents: expense.total_tva_cents,
    })),
    today,
  );

  async function exportCsv() {
    setFailure(null);
    const shared = await shareExpensesCsv();
    if (!shared) setFailure(t.exportFailed);
  }

  // Sans filtre ni recherche : ce qui reste à payer d'abord, puis les dépenses payées, par mois.
  const grouped = filter === "toutes" && !query.trim();
  const toPay = list
    .filter((e) => !e.paid_on)
    .sort((x, y) => (x.due_on ?? "9999").localeCompare(y.due_on ?? "9999"));
  const paidList = list.filter((e) => e.paid_on);
  const toClassify = list.filter((e) => matchesExpenseFilter(e, "a_classer", today)).length;

  const row = (expense: ExpenseRow) => {
    const status = expenseStatus(expense, today);
    return (
      <Swipe
        key={expense.id}
        enabled={!examples}
        actions={[
          status === "paye"
            ? {
                label: fr.proLists.swipe.unpaid,
                icon: RotateCcw,
                tone: "primary",
                onPress: () => void setPaid(expense.id, false),
              }
            : {
                label: fr.proLists.swipe.paid,
                icon: Check,
                tone: "success",
                onPress: () => void setPaid(expense.id, true),
              },
          {
            label: fr.proLists.swipe.delete,
            icon: Trash2,
            tone: "danger",
            onPress: () => remove(expense.id),
          },
        ]}
      >
        <ListRow
          label={t.open(expense.title)}
          onPressIn={() => prefetchExpense(expense.id, expense.title)}
          onPress={() => router.push(`/pro-depense/${expense.id}`)}
          leading={<MiniSheet kind={expense.document_mime || examples ? "ticket" : "sans_piece"} />}
          title={expense.title}
          detail={
            <>
              {[formatDayMonthAbbr(expense.issued_on), expense.supplier_name]
                .filter(Boolean)
                .join(" · ")}
              {" · "}
              {expense.chantier_title ?? (
                <Text style={{ color: theme.colors.warning }}>{t.toClassify}</Text>
              )}
            </>
          }
          badge={examples ? <ExampleBadge /> : undefined}
          value={formatCentsMinus(expense.total_ttc_cents)}
          // Dans « À payer » et « Payées », le titre du groupe le dit déjà : seul un retard s'écrit.
          status={
            grouped && status !== "en_retard"
              ? undefined
              : { text: t.statuses[status], tone: STATUS_TONE[status] }
          }
          statusBelow
          valueBelow
        />
      </Swipe>
    );
  };

  return (
    <Screen onRefresh={reload}>
      {header}
      <Animated.View entering={reveal} style={styles.revealed}>
        {failure ? <Notice tone="error">{failure}</Notice> : null}
        {expenses === null ? <Notice tone="error">{t.error}</Notice> : null}
        <SectionHead
          title={t.title}
          detail={
            list.length === 0
              ? null
              : month.monthCount > 0
                ? t.monthLine(
                    formatCentsWhole(month.monthCents),
                    formatCentsWhole(month.monthTvaCents),
                  )
                : t.nothingYet
          }
        />
        <ExampleLock locked={examples}>
          <MoneyActions>
            <FicheButton
              label={t.photo}
              icon={Camera}
              grow="fit"
              onPress={() => router.push("/pro-depense/nouvelle?photo=1")}
            />
            <FicheButton
              label={t.manual}
              variant="secondary"
              icon={PenLine}
              onPress={() => router.push("/pro-depense/nouvelle?saisie=1")}
            />
            <MoreButton
              items={[
                { label: t.inbox.pick, onPress: () => void depositMany() },
                ...(accounting && list.length > 0 ? [{ label: t.export, onPress: exportCsv }] : []),
                ...(accounting
                  ? [
                      {
                        label: fr.proAccountant.title,
                        onPress: () => router.push("/pro-comptable"),
                      },
                    ]
                  : []),
                // « Bientôt » tant que la réception est fermée ; ensuite l'état du raccordement,
                // réglé dans Mon entreprise (lot 120, ADR 0504).
                einvoice?.open
                  ? {
                      label:
                        einvoice.status === "reliee" ? t.einvoice.linked : t.einvoice.toConnect,
                      onPress: () => router.push("/pro-mon-entreprise"),
                    }
                  : { label: t.einvoice.button, soon: t.einvoice.soon, note: t.einvoice.text },
              ]}
            />
          </MoneyActions>
        </ExampleLock>
        {depositing ? <Notice tone="info">{depositing}</Notice> : null}
        {emailAddress && !examples ? <ExpenseEmailCard address={emailAddress} /> : null}
        {inbox && !examples ? <ExpenseInboxCard inbox={inbox} onChanged={reload} /> : null}

        {list.length > 0 ? (
          <>
            <ListSearch value={query} onChangeText={setQuery} placeholder={t.searchPlaceholder} />
            <ListFilters
              chips
              label={t.filtersLabel}
              value={filter}
              onChange={setFilter}
              items={EXPENSE_FILTERS.map((value) => ({ value, label: t.filters[value] }))}
            />
          </>
        ) : null}

        {expenses !== null && list.length === 0 ? (
          <EmptyState illustration="documents">{t.empty}</EmptyState>
        ) : null}
        {list.length > 0 && !grouped ? (
          rows.length === 0 ? (
            <Body muted>{t.noResults}</Body>
          ) : (
            <ListGroup>{rows.map(row)}</ListGroup>
          )
        ) : null}
        {grouped && toPay.length > 0 ? (
          <View style={styles.group}>
            <View style={styles.groupHead}>
              <Text role="heading" style={styles.groupTitle}>
                {t.filters.a_payer}
              </Text>
              {summary.overdueCount > 0 ? (
                <Text style={styles.overdue}>{t.overdue(formatCents(summary.overdueCents))}</Text>
              ) : null}
              <Text style={[styles.groupTitle, styles.groupTotal]}>
                {formatCents(summary.toPayCents)}
              </Text>
            </View>
            <ListGroup>{toPay.map(row)}</ListGroup>
          </View>
        ) : null}
        {grouped && toClassify > 0 ? (
          <FoldGroup>
            <FoldRow
              icon={FolderOpen}
              title={t.filters.a_classer}
              detail={t.toClassifyLine(toClassify)}
              onPress={() => setFilter("a_classer")}
            />
          </FoldGroup>
        ) : null}
        {grouped && paidList.length > 0 ? (
          <View style={styles.group}>
            <Text role="heading" style={[styles.groupTitle, styles.groupAlone]}>
              {t.filters.paye}
            </Text>
            <MonthLists
              rows={paidList}
              dateOf={(e) => e.issued_on}
              centsOf={(e) => e.total_ttc_cents}
              countOf={(rows) => t.countLine(rows.length)}
              open={1}
            >
              {row}
            </MonthLists>
          </View>
        ) : null}
      </Animated.View>
    </Screen>
  );
}

const { colors, font, spacing } = theme;
const styles = StyleSheet.create({
  revealed: { gap: spacing(4) },
  group: { gap: spacing(3), paddingTop: spacing(1) },
  groupHead: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: spacing(3),
    paddingHorizontal: 2,
  },
  groupTitle: {
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  groupAlone: { paddingHorizontal: 2 },
  groupTotal: { marginLeft: "auto", fontVariant: ["tabular-nums"] },
  overdue: { fontFamily: font.semibold, fontSize: 14, color: colors.danger },
});
