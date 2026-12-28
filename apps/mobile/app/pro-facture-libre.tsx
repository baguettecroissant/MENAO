import {
  cashAboveAdvice,
  changeQuoteVat,
  quoteTotals,
  SETTLEMENT_REFERENCE_MAX_LENGTH,
  type QuoteUnit,
  type SettlementMethod,
} from "@menao/core";
import { matchClients, type CarnetClient, type QuoteLineInput } from "@menao/validation";
import { router, usePreventRemove } from "expo-router";
import { Building2, Check, FileText, UserRound } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Alert, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { LinearTransition, ReduceMotion } from "react-native-reanimated";
import { BottomSheet, SHEET_CLOSED_MS } from "@/components/bottom-sheet";
import { CompactDatePicker } from "@/components/date-time-fields";
import { ListRow, ListSearch } from "@/components/list-kit";
import { ClientSheet, type SavedClient } from "@/components/pro/client-form";
import {
  CardHeading,
  FicheButton,
  FicheCard,
  FicheRow,
  FicheScreen,
  FicheSkeleton,
} from "@/components/pro/fiche-kit";
import { QuoteArticlesSheet } from "@/components/pro/quote-articles-sheet";
import { LineWays } from "@/components/pro/quote-add";
import { AddLine, TotalFooter, VatPill } from "@/components/pro/quote-kit";
import { LineRow } from "@/components/pro/quote-line-card";
import { QuoteLineSheet } from "@/components/pro/quote-line-sheet";
import { QuoteVatSheet } from "@/components/pro/quote-settings";
import { SettlementMethods } from "@/components/pro/settlement-sheet";
import { ToolField } from "@/components/pro/tools-kit";
import { Segmented } from "@/components/segmented";
import { fr } from "@/i18n/fr";
import { toIsoDate } from "@/lib/dates";
import { formatCents, formatVatRate } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useQuoteShelf } from "@/lib/menao-catalogue";
import { sharePdf } from "@/lib/pdf";
import {
  FREE_INVOICE_MAX_LINES,
  issueFreeInvoice,
  loadFreeInvoiceSetup,
  type FreeInvoiceSetup,
} from "@/lib/pro-settlements";
import { NO_SOURCES, pastQuotes, useQuoteSources } from "@/lib/quote-sources";
import { uploadId } from "@/lib/uploads";
import { useFocusData, useLastLoaded } from "@/lib/use-focus-data";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proInvoices.free;
const tq = fr.proQuote;
const tv = tq.quoteVat;
const ts = fr.proSettlement;
const { colors, font, radius, spacing } = theme;

/** Clients montrés avant toute recherche : les derniers suffisent le plus souvent. */
const SHOWN_CLIENTS = 4;

type Line = QuoteLineInput & { key: string };
type Sheet =
  | { kind: "client" }
  | { kind: "vat" }
  | { kind: "articles" }
  | { kind: "new"; id: string }
  | { kind: "edit"; key: string }
  | { kind: "issue" };

const newKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const dayIn = (days: number) => toIsoDate(new Date(Date.now() + days * 86_400_000));

/**
 * Facture libre (lot 111 C2a, ADR 0482 ; F-377) : petit travail sans devis. Le client se choisit ou
 * se crée sur place, les lignes se tapent comme dans un devis, puis une feuille demande si elle est
 * réglée et l'émet. La base refait les calculs et numérote (FAC-) ; le PDF se partage aussitôt.
 */
export default function FreeInvoiceScreen() {
  const [loaded, reload] = useFocusData(loadFreeInvoiceSetup, undefined, "facture-libre");
  const setup = useLastLoaded(loaded);
  if (setup === undefined) return <FicheSkeleton title={t.title} />;
  if (setup === null) {
    return (
      <FicheScreen title={t.title} onRefresh={reload}>
        <Notice tone="error">{fr.errors.generic}</Notice>
      </FicheScreen>
    );
  }
  return <FreeInvoice setup={setup} onClientSaved={() => void reload()} />;
}

function FreeInvoice({
  setup,
  onClientSaved,
}: {
  setup: FreeInvoiceSetup;
  onClientSaved: () => void;
}) {
  // Identifiant créé à l'ouverture : un second envoi (réseau coupé, double toucher) ne crée rien.
  const [id] = useState(() => uploadId());
  const [client, setClient] = useState<SavedClient | null>(null);
  const [search, setSearch] = useState("");
  /** Objet tapé ; null : celui de la première ligne. */
  const [title, setTitle] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [pickedVat, setVat] = useState(setup.vatRateBp);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [errors, setErrors] = useState<{ client?: string; subject?: string; lines?: string }>({});
  const [numero, setNumero] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [loaded, reloadSources] = useQuoteSources(true);
  const sources = loaded ?? NO_SOURCES;
  const past = useMemo(() => pastQuotes(sources, ""), [sources]);
  const menao = useQuoteShelf(sources.menao, reloadSources);

  const rates = setup.vatRates;
  // Régime de TVA changé depuis l'ouverture : le taux choisi peut ne plus exister.
  const vat = rates.includes(pickedVat) ? pickedVat : setup.vatRateBp;
  const works = sources.works;
  const totals = quoteTotals(lines);
  const subject = title ?? lines[0]?.designation ?? "";
  const opened = sheet?.kind === "edit" ? lines.find((l) => l.key === sheet.key) : undefined;
  const target = opened
    ? { key: opened.key, initial: opened }
    : sheet?.kind === "new"
      ? { key: sheet.id, initial: null }
      : null;

  const started = client !== null || Boolean(title) || lines.length > 0;
  usePreventRemove(
    Platform.OS !== "web" && started && numero === null && !leaving,
    ({ repeat }) => {
      Alert.alert(tq.leaveTitle, t.leaveText, [
        { text: tq.stay, style: "cancel" },
        {
          text: tq.leave,
          style: "destructive",
          onPress: () => {
            setLeaving(true);
            repeat();
          },
        },
      ]);
    },
  );

  const close = () => setSheet(null);

  /** Confirmation montrée une fois la feuille redescendue ; `undo` : « Annuler » la reprend. */
  function tell(text: string, undo?: () => void) {
    setTimeout(
      () => (undo ? toast.undo(text, tq.undo, undo) : toast.success(text)),
      SHEET_CLOSED_MS,
    );
  }

  /** Lignes ajoutées à la fin, sans dépasser ce que la base accepte. */
  function append(added: readonly QuoteLineInput[]) {
    setErrors({});
    setLines((current) =>
      [...current, ...added.map((line) => ({ ...line, key: newKey() }))].slice(
        0,
        FREE_INVOICE_MAX_LINES,
      ),
    );
  }

  function duplicate(line: Line) {
    setLines((current) => {
      const index = current.findIndex((l) => l.key === line.key);
      return [
        ...current.slice(0, index + 1),
        { ...line, key: newKey() },
        ...current.slice(index + 1),
      ].slice(0, FREE_INVOICE_MAX_LINES);
    });
    haptic.success();
    if (sheet) {
      close();
      tell(tq.duplicated);
    } else toast.success(tq.duplicated);
  }

  function remove(line: Line) {
    const index = lines.findIndex((l) => l.key === line.key);
    if (index < 0) return;
    setLines((current) => current.filter((l) => l.key !== line.key));
    haptic.tap();
    const restore = () =>
      setLines((current) => [...current.slice(0, index), line, ...current.slice(index)]);
    if (sheet) {
      close();
      tell(tq.removed(line.designation), restore);
    } else toast.undo(tq.removed(line.designation), tq.undo, restore);
  }

  function applyVat(rate: number) {
    close();
    if (rate === vat) return;
    const result = changeQuoteVat(lines, vat, rate);
    setLines(result.lines);
    setVat(rate);
    if (result.changed > 0) tell(tv.changed(result.changed, formatVatRate(rate)));
  }

  /** Tout est là : la feuille demande si la facture est réglée, puis l'émet. */
  function review() {
    const missing = {
      ...(client ? {} : { client: t.clientError }),
      ...(subject.trim() ? {} : lines.length > 0 ? { subject: t.subjectError } : {}),
      ...(lines.length === 0
        ? { lines: t.lineError }
        : totals.totalTtcCents <= 0
          ? { lines: t.totalError }
          : {}),
    };
    setErrors(missing);
    const first = Object.values(missing)[0];
    if (!first) return setSheet({ kind: "issue" });
    haptic.error();
    toast.error(first);
  }

  return (
    <FicheScreen
      title={t.title}
      footer={
        <TotalFooter
          label={rates.length > 1 ? t.totalTtc : t.totalHt}
          amount={lines.length > 0 ? formatCents(totals.totalTtcCents) : tq.none}
        >
          <FicheButton label={t.submit} tall onPress={review} />
        </TotalFooter>
      }
    >
      <ClientCard
        clients={setup.clients}
        client={client}
        search={search}
        onSearch={setSearch}
        error={errors.client}
        onPick={(picked) => {
          haptic.select();
          setClient(picked);
          setErrors({});
        }}
        onChange={() => {
          setSearch("");
          setClient(null);
        }}
        onNew={() => setSheet({ kind: "client" })}
      />

      <FicheCard padding={4}>
        <ToolField
          label={t.subject}
          placeholder={t.subjectPlaceholder}
          value={subject}
          onChangeText={(value) => {
            setErrors({});
            setTitle(value);
          }}
          maxLength={200}
          error={errors.subject}
        />
      </FicheCard>

      <FicheCard padding={0} gap={0}>
        <View style={styles.head}>
          <CardHeading
            title={t.lines}
            size={20}
            right={
              rates.length > 1 ? (
                <VatPill
                  rate={formatVatRate(vat)}
                  label={t.openVat(formatVatRate(vat))}
                  onPress={() => setSheet({ kind: "vat" })}
                />
              ) : undefined
            }
          />
          {errors.lines ? <Text style={styles.error}>{errors.lines}</Text> : null}
        </View>
        {lines.map((line, index) => (
          <Animated.View
            key={line.key}
            layout={LinearTransition.duration(220).reduceMotion(ReduceMotion.System)}
            style={index > 0 ? styles.separator : null}
          >
            <LineRow
              line={line}
              assujettiTva={rates.length > 1}
              otherVat={rates.length > 1 && line.vatRateBp !== vat}
              onPress={() => setSheet({ kind: "edit", key: line.key })}
              onDuplicate={() => duplicate(line)}
              onDelete={() => remove(line)}
            />
          </Animated.View>
        ))}
        {lines.length < FREE_INVOICE_MAX_LINES ? (
          <View style={[styles.ways, lines.length > 0 && styles.separator]}>
            <LineWays
              onWorks={
                works.length + past.length > 0 ? () => setSheet({ kind: "articles" }) : undefined
              }
              onLine={() => setSheet({ kind: "new", id: newKey() })}
            />
          </View>
        ) : null}
      </FicheCard>

      {lines.length > 0 ? (
        <FicheCard padding={4} gap={1}>
          <CardHeading title={tq.totalsTitle} size={17} />
          <FicheRow label={t.totalHt} value={formatCents(totals.totalHtCents)} />
          {rates.length > 1 ? (
            totals.vat.map((v) => (
              <FicheRow
                key={v.rateBp}
                label={tq.vatLine(formatVatRate(v.rateBp))}
                value={formatCents(v.tvaCents)}
              />
            ))
          ) : (
            <Text style={styles.muted}>{tq.vatExempt}</Text>
          )}
        </FicheCard>
      ) : null}

      <ClientSheet
        visible={sheet?.kind === "client"}
        onClose={close}
        typed={search}
        clientsPro={setup.clientsPro}
        onSaved={(saved) => {
          close();
          setSearch("");
          setClient(saved);
          setErrors({});
          onClientSaved();
        }}
      />
      <QuoteLineSheet
        kind="invoice"
        target={target}
        onClose={close}
        rates={rates}
        defaultVat={vat}
        works={works}
        past={past}
        menao={menao}
        onSubmit={(line, _cost, next) => {
          if (opened) {
            setLines((current) =>
              current.map((l) => (l.key === opened.key ? { ...line, key: l.key } : l)),
            );
            close();
            return;
          }
          append([line]);
          if (next) return;
          haptic.success();
          close();
        }}
        onAddMany={(added) => {
          append(
            added.map((line) => ({
              type: line.type,
              designation: line.designation,
              description: line.description,
              quantityMilli: 1000,
              unit: line.unit as QuoteUnit,
              unitPriceHtCents: line.unitPriceHtCents,
              vatRateBp: vat,
            })),
          );
          close();
        }}
        onDuplicate={opened ? () => duplicate(opened) : undefined}
        onDelete={opened ? () => remove(opened) : undefined}
      />
      <QuoteArticlesSheet
        visible={sheet?.kind === "articles"}
        onClose={close}
        works={works}
        past={past}
        menao={menao}
        submitLabel={t.addArticles}
        onAdd={(picked) => {
          append(picked.map(({ line }) => ({ ...line, vatRateBp: vat })));
          close();
          haptic.success();
        }}
      />
      <QuoteVatSheet
        visible={sheet?.kind === "vat"}
        onClose={close}
        title={t.vat}
        rates={rates}
        value={vat}
        onApply={applyVat}
      />
      <IssueSheet
        visible={sheet?.kind === "issue"}
        invoiceId={id}
        client={client}
        amountCents={totals.totalTtcCents}
        numero={numero}
        onIssue={(payment) =>
          issueFreeInvoice({
            id,
            clientId: client?.id ?? "",
            title: subject,
            lines: lines.map((l) => ({
              designation: l.designation,
              quantityMilli: l.quantityMilli,
              unit: l.unit,
              unitLabel: l.unitLabel || undefined,
              unitPriceHtCents: l.unitPriceHtCents,
              vatRateBp: l.vatRateBp,
            })),
            ...payment,
          })
        }
        onIssued={setNumero}
        onClose={() => {
          close();
          if (numero !== null) router.back();
        }}
      />
    </FicheScreen>
  );
}

const clientDetail = (client: Pick<SavedClient, "kind" | "city">) =>
  [fr.proClients.kinds[client.kind], client.city].filter(Boolean).join(" · ");

/** Client de la facture : un toucher parmi les derniers, une recherche, ou créé sur place. */
function ClientCard({
  clients,
  client,
  search,
  onSearch,
  error,
  onPick,
  onChange,
  onNew,
}: {
  clients: readonly CarnetClient[];
  client: SavedClient | null;
  search: string;
  onSearch: (value: string) => void;
  error?: string;
  onPick: (client: SavedClient) => void;
  onChange: () => void;
  onNew: () => void;
}) {
  if (client) {
    return (
      <FicheCard padding={4} gap={1}>
        <CardHeading
          title={t.client}
          size={17}
          link={{ label: t.changeClient, onPress: onChange }}
        />
        <Text style={styles.name}>{client.name}</Text>
        <Text style={styles.muted}>{clientDetail(client)}</Text>
      </FicheCard>
    );
  }
  const found = matchClients(clients, search).slice(0, SHOWN_CLIENTS);
  return (
    <FicheCard padding={0} gap={0}>
      <View style={styles.head}>
        <CardHeading title={t.client} size={17} />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {clients.length > SHOWN_CLIENTS ? (
          <ListSearch value={search} onChangeText={onSearch} placeholder={fr.proClients.search} />
        ) : null}
        {search.trim() && found.length === 0 ? (
          <Text style={styles.muted}>{fr.proClients.noMatch}</Text>
        ) : null}
      </View>
      {found.map((c, index) => {
        const picked = { id: c.client_id, name: c.display_name, kind: c.kind, city: c.ville_nom };
        return (
          <View key={c.client_id} style={index > 0 ? styles.separator : null}>
            <ListRow
              title={c.display_name}
              detail={clientDetail(picked)}
              icon={{ icon: c.kind === "pro" ? Building2 : UserRound, tone: "primary" }}
              onPress={() => onPick(picked)}
            />
          </View>
        );
      })}
      <AddLine label={fr.proClients.newClient} alone={found.length === 0} onPress={onNew} />
    </FicheCard>
  );
}

type Payment = Pick<Parameters<typeof issueFreeInvoice>[0], "dueOn" | "paid">;

/** Dernière étape : réglée ou à régler, puis la facture part ; le PDF se partage dans la foulée. */
function IssueSheet({
  visible,
  invoiceId,
  client,
  amountCents,
  numero,
  onIssue,
  onIssued,
  onClose,
}: {
  visible: boolean;
  invoiceId: string;
  client: SavedClient | null;
  amountCents: number;
  /** Numéro de la facture émise ; null tant qu'elle ne l'est pas. */
  numero: string | null;
  onIssue: (payment: Payment) => ReturnType<typeof issueFreeInvoice>;
  onIssued: (numero: string) => void;
  onClose: () => void;
}) {
  const [paid, setPaid] = useState(false);
  const [method, setMethod] = useState<SettlementMethod>("virement");
  const [receivedOn, setReceivedOn] = useState(() => dayIn(0));
  const [reference, setReference] = useState("");
  const [dueOn, setDueOn] = useState(() => dayIn(30));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function issue() {
    setBusy(true);
    setError(null);
    const r = await onIssue({
      dueOn: paid ? null : dueOn,
      paid: paid ? { method, receivedOn, reference } : null,
    });
    setBusy(false);
    if (!r.ok) {
      haptic.error();
      return setError(r.error);
    }
    haptic.success();
    onIssued(r.numero ?? "");
  }

  async function share() {
    setBusy(true);
    const shared = await sharePdf({ invoiceId }, numero ?? "");
    setBusy(false);
    if (!shared) setError(fr.pdf.failed);
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onBackdrop={() => {
        if (!busy) onClose();
      }}
      title={numero === null ? t.submit : t.title}
      closeLabel={ts.close}
    >
      {numero === null ? (
        <>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.form}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.recap}>
              <View style={styles.grow}>
                <Text style={styles.name}>{client?.name}</Text>
                <Text style={styles.muted}>{client ? clientDetail(client) : ""}</Text>
              </View>
              <Text style={styles.amount}>{formatCents(amountCents)}</Text>
            </View>
            <Segmented
              label={fr.proInvoices.settle}
              options={[
                { value: "due", label: fr.proInvoices.toPay },
                { value: "paid", label: t.alreadyPaid },
              ]}
              value={paid ? "paid" : "due"}
              onChange={(value) => setPaid(value === "paid")}
            />
            {paid ? (
              <>
                <SettlementMethods value={method} onChange={setMethod} />
                {cashAboveAdvice(method, amountCents) ? (
                  <Notice tone="info">{ts.cashAdvice}</Notice>
                ) : null}
                <View style={styles.date}>
                  <Text style={styles.label}>{ts.receivedOn}</Text>
                  <CompactDatePicker
                    label={ts.receivedOn}
                    date={receivedOn}
                    minDate={dayIn(-366)}
                    maxDate={dayIn(0)}
                    onDate={setReceivedOn}
                  />
                </View>
                <ToolField
                  label={ts.reference}
                  placeholder={ts.referencePlaceholder}
                  value={reference}
                  maxLength={SETTLEMENT_REFERENCE_MAX_LENGTH}
                  onChangeText={setReference}
                />
              </>
            ) : (
              <View style={styles.date}>
                <Text style={styles.label}>{t.dueOn}</Text>
                <CompactDatePicker
                  label={t.dueOn}
                  date={dueOn}
                  minDate={dayIn(0)}
                  maxDate={dayIn(365)}
                  onDate={setDueOn}
                />
              </View>
            )}
            <Text style={styles.muted}>{t.notice}</Text>
          </ScrollView>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <FicheButton label={t.submit} tall loading={busy} onPress={() => void issue()} />
        </>
      ) : (
        <View style={styles.done}>
          <View style={styles.check}>
            <Check size={26} color={colors.success} strokeWidth={2.6} />
          </View>
          <Text role="status" style={styles.doneText}>
            {t.done(numero)}
          </Text>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <View style={styles.doneActions}>
            <FicheButton
              label={fr.proInvoices.sharePdf}
              icon={FileText}
              tall
              loading={busy}
              onPress={() => void share()}
            />
            <FicheButton label={ts.close} variant="secondary" tall onPress={onClose} />
          </View>
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  head: {
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingTop: spacing(4.5),
    paddingBottom: spacing(2.5),
  },
  separator: { borderTopWidth: 1, borderTopColor: colors.border },
  ways: { padding: spacing(4) },
  name: { fontFamily: font.semibold, fontSize: 17, color: colors.foreground },
  label: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  muted: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  error: { fontFamily: font.medium, fontSize: 14, color: colors.danger },
  scroll: { flexShrink: 1 },
  form: { gap: spacing(4), paddingBottom: spacing(1) },
  recap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  amount: {
    fontFamily: font.display,
    fontSize: 20,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  date: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(3),
  },
  done: { alignItems: "center", gap: spacing(3), paddingTop: spacing(2) },
  check: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors["success-soft"],
  },
  doneText: {
    fontFamily: font.semibold,
    fontSize: 17,
    textAlign: "center",
    color: colors.foreground,
  },
  doneActions: { alignSelf: "stretch", gap: spacing(2.5), paddingTop: spacing(2) },
});
