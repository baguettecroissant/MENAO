import {
  allowedVatRates,
  parseEuros,
  parseQuantity,
  QUOTE_UNITS,
  quoteTotals,
  SETTLEMENT_METHODS,
  type QuoteUnit,
  type SettlementMethod,
} from "@menao/core";
import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { CompactDatePicker } from "@/components/date-time-fields";
import { FicheButton, FicheCard, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { toIsoDate } from "@/lib/dates";
import { formatCents } from "@/lib/format";
import { issueFreeInvoice, loadFreeInvoiceSetup } from "@/lib/pro-settlements";
import { uploadId } from "@/lib/uploads";
import { useFocusData } from "@/lib/use-focus-data";
import { Checkbox, Chip, LinkText, Notice, TextField, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proInvoices.free;
const ts = fr.proSettlement;
const units = fr.proQuote.unitsShort;
const { colors, font, spacing } = theme;

const dayIn = (days: number) => toIsoDate(new Date(Date.now() + days * 86_400_000));

type Line = {
  key: number;
  designation: string;
  quantity: string;
  unit: QuoteUnit;
  price: string;
  /** -1 : taux par défaut du régime de TVA. */
  vatRateBp: number;
};

const blank = (key: number): Line => ({
  key,
  designation: "",
  quantity: "1",
  unit: "u",
  price: "",
  vatRateBp: -1,
});

/**
 * Facture libre (lot 111 C2a, ADR 0482), comme sur le site : petit travail sans devis pour un
 * client du carnet, déjà réglé ou à régler. La base refait les calculs et numérote (FAC-).
 */
export default function FreeInvoiceScreen() {
  const [setup] = useFocusData(loadFreeInvoiceSetup, undefined, "facture-libre");
  const [id] = useState(() => uploadId());
  const [clientId, setClientId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [lines, setLines] = useState<Line[]>([blank(1)]);
  const [paid, setPaid] = useState(false);
  const [method, setMethod] = useState<SettlementMethod>("virement");
  const [receivedOn, setReceivedOn] = useState(dayIn(0));
  const [reference, setReference] = useState("");
  const [dueOn, setDueOn] = useState(dayIn(30));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (setup === undefined) {
    return (
      <FicheScreen title={t.title}>
        <FicheSkeleton />
      </FicheScreen>
    );
  }
  if (setup === null) {
    return (
      <FicheScreen title={t.title}>
        <Notice tone="error">{fr.errors.generic}</Notice>
      </FicheScreen>
    );
  }

  const rates = allowedVatRates(setup.assujetti);
  const defaultRate = rates.includes(1000) ? 1000 : (rates[0] ?? 0);
  const rateOf = (line: Line) => (line.vatRateBp < 0 ? defaultRate : line.vatRateBp);
  const parsed = lines.map((l) => ({
    designation: l.designation.trim(),
    quantityMilli: parseQuantity(l.quantity),
    unitPriceHtCents: parseEuros(l.price),
    unit: l.unit,
    vatRateBp: rateOf(l),
  }));
  const valid = parsed.every(
    (l) => l.designation && l.quantityMilli && l.unitPriceHtCents !== null,
  );
  const totals = quoteTotals(
    parsed.map((l) => ({
      quantityMilli: l.quantityMilli ?? 0,
      unitPriceHtCents: l.unitPriceHtCents ?? 0,
      vatRateBp: l.vatRateBp,
    })),
  );
  const query = search.trim().toLowerCase();
  const shown = setup.clients
    .filter(
      (c) => c.client_id === clientId || !query || c.display_name.toLowerCase().includes(query),
    )
    .slice(0, 12);
  const update = (key: number, patch: Partial<Line>) =>
    setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  async function submit() {
    if (!clientId) return setError(t.clientError);
    if (!title.trim()) return setError(t.subjectError);
    if (!valid) return setError(t.lineError);
    setError(null);
    setBusy(true);
    const r = await issueFreeInvoice({
      id,
      clientId,
      title,
      lines: parsed.map((l) => ({
        designation: l.designation,
        quantityMilli: l.quantityMilli ?? 0,
        unit: l.unit,
        unitPriceHtCents: l.unitPriceHtCents ?? 0,
        vatRateBp: l.vatRateBp,
      })),
      dueOn: paid ? null : dueOn,
      paid: paid ? { method, receivedOn, reference } : null,
    });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    toast.success(t.done(r.numero ?? ""));
    router.back();
  }

  return (
    <FicheScreen
      title={t.title}
      footer={<FicheButton label={t.submit} tall loading={busy} onPress={() => void submit()} />}
    >
      <FicheCard>
        <Text style={styles.label}>{t.client}</Text>
        {setup.clients.length === 0 ? (
          <View style={styles.gap}>
            <Text style={styles.muted}>{t.noClient}</Text>
            <LinkText label={t.clientsLink} onPress={() => router.push("/pro-clients")} />
          </View>
        ) : (
          <>
            {setup.clients.length > 8 ? (
              <TextField
                label={t.search}
                value={search}
                onChangeText={setSearch}
                autoCorrect={false}
              />
            ) : null}
            <View style={styles.chips}>
              {shown.map((c) => (
                <Chip
                  key={c.client_id}
                  label={c.display_name}
                  selected={c.client_id === clientId}
                  onPress={() => setClientId(c.client_id)}
                />
              ))}
            </View>
          </>
        )}
        <TextField
          label={t.subject}
          placeholder={t.subjectPlaceholder}
          value={title}
          maxLength={200}
          onChangeText={setTitle}
        />
      </FicheCard>

      {lines.map((line, index) => (
        <FicheCard key={line.key}>
          <View style={styles.lineHead}>
            <Text style={styles.label}>{t.line(index + 1)}</Text>
            {lines.length > 1 ? (
              <LinkText
                label={t.removeLine}
                onPress={() => setLines((all) => all.filter((l) => l.key !== line.key))}
              />
            ) : null}
          </View>
          <TextField
            label={t.designation}
            value={line.designation}
            maxLength={200}
            onChangeText={(v) => update(line.key, { designation: v })}
          />
          <View style={styles.row}>
            <View style={styles.cell}>
              <TextField
                label={t.quantity}
                keyboardType="decimal-pad"
                value={line.quantity}
                onChangeText={(v) => update(line.key, { quantity: v })}
              />
            </View>
            <View style={styles.cell}>
              <TextField
                label={t.unitPrice}
                keyboardType="decimal-pad"
                placeholder="0,00"
                value={line.price}
                onChangeText={(v) => update(line.key, { price: v })}
              />
            </View>
          </View>
          <Text style={styles.small}>{t.unit}</Text>
          <View style={styles.chips}>
            {QUOTE_UNITS.map((u) => (
              <Chip
                key={u}
                label={units[u]}
                selected={line.unit === u}
                onPress={() => update(line.key, { unit: u })}
              />
            ))}
          </View>
          {rates.length > 1 ? (
            <>
              <Text style={styles.small}>{t.vat}</Text>
              <View style={styles.chips}>
                {rates.map((r) => (
                  <Chip
                    key={r}
                    label={t.vatOptions[r] ?? ""}
                    selected={rateOf(line) === r}
                    onPress={() => update(line.key, { vatRateBp: r })}
                  />
                ))}
              </View>
            </>
          ) : null}
        </FicheCard>
      ))}
      {lines.length < 100 ? (
        <FicheButton
          label={t.addLine}
          icon={Plus}
          variant="secondary"
          onPress={() => setLines((all) => [...all, blank(Math.max(...all.map((l) => l.key)) + 1)])}
        />
      ) : null}

      <FicheCard>
        <View style={styles.total}>
          <Text style={styles.muted}>{t.totalHt}</Text>
          <Text style={styles.muted}>{formatCents(totals.totalHtCents)}</Text>
        </View>
        <View style={styles.total}>
          <Text style={styles.strong}>{t.totalTtc}</Text>
          <Text style={styles.strong}>{formatCents(totals.totalTtcCents)}</Text>
        </View>
      </FicheCard>

      <FicheCard>
        <Checkbox label={t.alreadyPaid} checked={paid} onChange={setPaid} />
        {paid ? (
          <>
            <View style={styles.chips}>
              {SETTLEMENT_METHODS.map((m) => (
                <Chip
                  key={m}
                  label={ts.methods[m] ?? m}
                  selected={method === m}
                  onPress={() => setMethod(m)}
                />
              ))}
            </View>
            <View style={styles.dateRow}>
              <Text style={styles.label}>{ts.receivedOn}</Text>
              <CompactDatePicker
                label={ts.receivedOn}
                date={receivedOn}
                minDate={dayIn(-366)}
                maxDate={dayIn(0)}
                onDate={setReceivedOn}
              />
            </View>
            <TextField
              label={ts.reference}
              placeholder={ts.referencePlaceholder}
              value={reference}
              maxLength={140}
              onChangeText={setReference}
            />
          </>
        ) : (
          <View style={styles.dateRow}>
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
      </FicheCard>
      <Text style={styles.muted}>{t.notice}</Text>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing(2) },
  label: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  small: { fontFamily: font.semibold, fontSize: 13, color: colors["muted-foreground"] },
  muted: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  strong: { fontFamily: font.display, fontSize: 18, color: colors.foreground },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  lineHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  row: { flexDirection: "row", gap: spacing(3) },
  cell: { flex: 1 },
  total: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(3),
  },
});
