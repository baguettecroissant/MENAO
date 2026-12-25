import {
  cashAboveAdvice,
  SETTLEMENT_METHODS,
  SETTLEMENT_REFERENCE_MAX_LENGTH,
  type PaymentKind,
  type SettlementMethod,
} from "@menao/core";
import {
  Banknote,
  ClipboardCheck,
  CreditCard,
  HandCoins,
  Landmark,
  ReceiptText,
} from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { CompactDatePicker } from "@/components/date-time-fields";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { toIsoDate } from "@/lib/dates";
import { formatCents } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { recordReception, recordSettlement } from "@/lib/pro-settlements";
import { uploadId } from "@/lib/uploads";
import { Notice, TextField, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proSettlement;
const { colors, font, radius, spacing } = theme;

const METHOD_ICONS: Record<SettlementMethod, typeof Landmark> = {
  virement: Landmark,
  cheque: ReceiptText,
  especes: Banknote,
  carte_hors_menao: CreditCard,
};

const today = () => toIsoDate(new Date());
const yearAgo = () => toIsoDate(new Date(Date.now() - 366 * 86_400_000));

/**
 * « J'ai reçu le règlement » (lot 111 C1, ADR 0481) : bouton et feuille qui monte du bas (moyen,
 * date, référence). La facture part comme après un paiement par carte.
 */
export function SettlementButton({
  chantierId,
  kind,
  amountCents = null,
  clientName = null,
  variant = "secondary",
  onDone,
}: {
  chantierId: string;
  kind: PaymentKind;
  amountCents?: number | null;
  clientName?: string | null;
  variant?: "primary" | "secondary";
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <FicheButton
        label={t.open}
        icon={HandCoins}
        variant={variant}
        tall
        onPress={() => setOpen(true)}
      />
      <SettlementSheet
        visible={open}
        chantierId={chantierId}
        kind={kind}
        amountCents={amountCents}
        clientName={clientName}
        onClose={() => setOpen(false)}
        onDone={() => {
          setOpen(false);
          onDone();
        }}
      />
    </>
  );
}

export type RecordSettlement = (input: {
  id: string;
  method: SettlementMethod;
  receivedOn: string;
  reference: string;
}) => Promise<{ ok: true; numero: string | null } | { ok: false; error: string }>;

export function SettlementSheet({
  visible,
  chantierId = null,
  kind = null,
  heading = null,
  onRecord,
  amountCents,
  clientName,
  onClose,
  onDone,
}: {
  visible: boolean;
  chantierId?: string | null;
  kind?: PaymentKind | null;
  /** Ce qui est réglé, à la place de l'étape (facture libre, lot 111 C2a). */
  heading?: string | null;
  /** Enregistrement, à la place d'une étape de chantier (facture libre). */
  onRecord?: RecordSettlement;
  amountCents: number | null;
  clientName: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t.title} closeLabel={t.close}>
      {visible ? (
        <SettlementForm
          chantierId={chantierId}
          kind={kind}
          heading={heading}
          onRecord={onRecord}
          amountCents={amountCents}
          clientName={clientName}
          onDone={onDone}
        />
      ) : null}
    </BottomSheet>
  );
}

function SettlementForm({
  chantierId,
  kind,
  heading,
  onRecord,
  amountCents,
  clientName,
  onDone,
}: {
  chantierId: string | null;
  kind: PaymentKind | null;
  heading: string | null;
  onRecord?: RecordSettlement;
  amountCents: number | null;
  clientName: string | null;
  onDone: () => void;
}) {
  // Identifiant créé à l'ouverture : un second envoi (réseau coupé, double toucher) ne crée rien.
  const [id] = useState(() => uploadId());
  const [method, setMethod] = useState<SettlementMethod>("virement");
  const [receivedOn, setReceivedOn] = useState(today);
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    const r = onRecord
      ? await onRecord({ id, method, receivedOn, reference })
      : chantierId && kind
        ? await recordSettlement({ id, chantierId, kind, method, receivedOn, reference })
        : ({ ok: false, error: fr.errors.generic } as const);
    setBusy(false);
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    toast.success(t.done(r.numero));
    onDone();
  }

  return (
    <View style={styles.form}>
      <View style={styles.tranche}>
        <View style={styles.trancheText}>
          <Text style={styles.trancheTitle}>{heading ?? (kind ? t.kinds[kind] : "")}</Text>
          {clientName ? <Text style={styles.muted}>{clientName}</Text> : null}
        </View>
        <Text style={amountCents !== null ? styles.amount : styles.muted}>
          {amountCents !== null ? formatCents(amountCents) : t.amountPlanned}
        </Text>
      </View>
      <SettlementMethods value={method} onChange={setMethod} />
      {amountCents !== null && cashAboveAdvice(method, amountCents) ? (
        <Notice tone="info">{t.cashAdvice}</Notice>
      ) : null}
      <View style={styles.dateRow}>
        <Text style={styles.label}>{t.receivedOn}</Text>
        <CompactDatePicker
          label={t.receivedOn}
          date={receivedOn}
          minDate={yearAgo()}
          maxDate={today()}
          onDate={setReceivedOn}
        />
      </View>
      <TextField
        label={t.reference}
        placeholder={t.referencePlaceholder}
        value={reference}
        maxLength={SETTLEMENT_REFERENCE_MAX_LENGTH}
        onChangeText={setReference}
      />
      <Text style={styles.muted}>{t.notice}</Text>
      <FicheButton label={t.submit} tall loading={busy} onPress={() => void submit()} />
    </View>
  );
}

/** Virement, chèque, espèces ou carte hors MENAO : quatre boutons à toucher. */
export function SettlementMethods({
  value,
  onChange,
}: {
  value: SettlementMethod;
  onChange: (method: SettlementMethod) => void;
}) {
  return (
    <View style={styles.methods} role="radiogroup">
      {SETTLEMENT_METHODS.map((m) => {
        const Icon = METHOD_ICONS[m];
        const checked = value === m;
        return (
          <Pressable
            key={m}
            role="radio"
            aria-checked={checked}
            aria-label={t.methods[m]}
            onPress={() => {
              haptic.select();
              onChange(m);
            }}
            style={[styles.method, checked && styles.methodOn]}
          >
            <Icon size={21} color={checked ? colors["primary-strong"] : colors.foreground} />
            <Text style={[styles.methodLabel, checked && styles.methodLabelOn]}>
              {t.methods[m]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Réception (ou levée des réserves) notée par l'entreprise, chantiers du carnet (lot 111 C1). */
export function ReceptionButton({
  chantierId,
  clientName,
  lift = false,
  onDone,
}: {
  chantierId: string;
  clientName: string;
  lift?: boolean;
  onDone: () => void;
}) {
  const tr = t.reception;
  const [open, setOpen] = useState(false);
  const [receivedOn, setReceivedOn] = useState(today);
  const [reserves, setReserves] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    const r = await recordReception({ chantierId, receivedOn, reserves: lift ? "" : reserves });
    setBusy(false);
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    toast.success(tr.done);
    setOpen(false);
    onDone();
  }

  return (
    <>
      <FicheButton
        label={lift ? tr.openLift : tr.open}
        icon={ClipboardCheck}
        tall
        onPress={() => setOpen(true)}
      />
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={lift ? tr.liftTitle : tr.title}
        closeLabel={t.close}
      >
        <View style={styles.form}>
          <Text style={styles.muted}>{lift ? tr.liftText : tr.text(clientName)}</Text>
          <View style={styles.dateRow}>
            <Text style={styles.label}>{tr.date}</Text>
            <CompactDatePicker
              label={tr.date}
              date={receivedOn}
              minDate={yearAgo()}
              maxDate={today()}
              onDate={setReceivedOn}
            />
          </View>
          {lift ? null : (
            <TextField
              label={tr.reserves}
              placeholder={tr.reservesPlaceholder}
              value={reserves}
              maxLength={1000}
              multiline
              onChangeText={setReserves}
            />
          )}
          <FicheButton label={tr.submit} tall loading={busy} onPress={() => void submit()} />
        </View>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing(4) },
  tranche: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3),
    borderRadius: radius.card,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  trancheText: { flex: 1, gap: 2 },
  trancheTitle: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  amount: { fontFamily: font.display, fontSize: 18, color: colors.foreground },
  methods: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  method: {
    flexGrow: 1,
    flexBasis: "45%",
    alignItems: "center",
    gap: 6,
    paddingVertical: spacing(3),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  methodOn: {
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors["primary-soft"],
  },
  methodLabel: { fontFamily: font.semibold, fontSize: 13, color: colors.foreground },
  methodLabelOn: { color: colors["primary-strong"] },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(3),
  },
  label: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  muted: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
});
