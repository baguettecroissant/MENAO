import { formatEurosInput, parseEuros } from "@menao/core";
import { FileText, HandCoins, Undo2 } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { FicheButton } from "@/components/pro/fiche-kit";
import { SettlementSheet } from "@/components/pro/settlement-sheet";
import { fr } from "@/i18n/fr";
import { formatCents } from "@/lib/format";
import { issueCreditNote, settleInvoice } from "@/lib/pro-settlements";
import { uploadId } from "@/lib/uploads";
import { Chip, Notice, TextField, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proInvoices;
const { colors, font, spacing } = theme;

export type InvoiceActionsTarget = {
  id: string;
  numero: string;
  /** Type de facture (libellé du règlement : facture libre ou situation). */
  kind: string;
  client: string;
  /** Reste après les avoirs déjà émis, en centimes. */
  remainingCents: number;
  /** À régler par le client : le reste, net de la retenue de garantie (lot 114). */
  dueCents?: number;
  /** Facture libre ou situation encore à régler. */
  toPay: boolean;
  /** Un avoir est possible (pas un avoir, reste > 0). */
  creditable: boolean;
  /** Refusée par le client pro (lot 122) : motif prérempli de « Corriger et renvoyer ». */
  refusedReason?: string;
};

/**
 * Actions d'une facture (lot 111 C2a, ADR 0482) : partager le PDF, noter le règlement d'une
 * facture libre, faire un avoir. Le patron seulement (export et comptabilité, ADR 0241).
 */
export function InvoiceActionsSheet({
  target,
  onShare,
  onClose,
  onDone,
}: {
  target: InvoiceActionsTarget | null;
  onShare: (id: string, numero: string) => void;
  onClose: () => void;
  onDone: () => void;
}) {
  const [step, setStep] = useState<"menu" | "credit" | "correct" | "settle">("menu");
  const close = () => {
    setStep("menu");
    onClose();
  };
  const done = () => {
    setStep("menu");
    onDone();
  };
  if (!target) return null;
  return (
    <>
      <BottomSheet
        visible={step !== "settle"}
        onClose={close}
        title={
          step === "credit" || step === "correct"
            ? t.credit.title(target.numero)
            : t.actionsTitle(target.numero)
        }
        closeLabel={fr.proSettlement.close}
      >
        {step === "credit" || step === "correct" ? (
          <CreditForm
            target={target}
            onDone={done}
            correction={step === "correct" ? (target.refusedReason ?? "") : null}
          />
        ) : (
          <View style={styles.menu}>
            <FicheButton
              label={t.sharePdf}
              icon={FileText}
              variant="secondary"
              tall
              onPress={() => {
                close();
                onShare(target.id, target.numero);
              }}
            />
            {target.toPay ? (
              <FicheButton
                label={t.settle}
                icon={HandCoins}
                variant="secondary"
                tall
                onPress={() => setStep("settle")}
              />
            ) : null}
            {target.creditable && target.refusedReason !== undefined ? (
              <FicheButton
                label={t.einvoiceSend.correct}
                icon={Undo2}
                variant="primary"
                tall
                onPress={() => setStep("correct")}
              />
            ) : null}
            {target.creditable ? (
              <FicheButton
                label={t.credit.open}
                icon={Undo2}
                variant="secondary"
                tall
                onPress={() => setStep("credit")}
              />
            ) : null}
          </View>
        )}
      </BottomSheet>
      <SettlementSheet
        visible={step === "settle"}
        heading={`${(t.kinds as Record<string, string>)[target.kind] ?? t.kinds.libre} ${target.numero}`}
        amountCents={target.dueCents ?? target.remainingCents}
        clientName={target.client || null}
        onRecord={({ method, receivedOn, reference }) =>
          settleInvoice({ invoiceId: target.id, method, receivedOn, reference })
        }
        onClose={close}
        onDone={done}
      />
    </>
  );
}

function CreditForm({
  target,
  onDone,
  correction = null,
}: {
  target: InvoiceActionsTarget;
  onDone: () => void;
  /** « Corriger et renvoyer » : motif prérempli (lot 122). */
  correction?: string | null;
}) {
  // Identifiant créé à l'ouverture : un second envoi ne crée pas un second avoir.
  const [id] = useState(() => uploadId());
  const [all, setAll] = useState(true);
  const [amount, setAmount] = useState(formatEurosInput(target.remainingCents));
  const [reason, setReason] = useState(correction?.slice(0, 300) ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const cents = all ? null : parseEuros(amount);
    if (!all && (!cents || cents <= 0)) return setError(t.credit.amountError);
    if (!reason.trim()) return setError(t.credit.reasonError);
    setError(null);
    setBusy(true);
    const r = await issueCreditNote({ id, invoiceId: target.id, amountCents: cents, reason });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    toast.success(t.credit.done(r.numero ?? ""));
    onDone();
  }

  return (
    <View style={styles.menu}>
      <View style={styles.chips}>
        <Chip
          label={t.credit.all(formatCents(target.remainingCents))}
          selected={all}
          onPress={() => setAll(true)}
        />
        <Chip label={t.credit.part} selected={!all} onPress={() => setAll(false)} />
      </View>
      {!all ? (
        <TextField
          label={t.credit.amount}
          keyboardType="decimal-pad"
          value={amount}
          onChangeText={setAmount}
        />
      ) : null}
      <TextField
        label={t.credit.reason}
        placeholder={t.credit.reasonPlaceholder}
        value={reason}
        maxLength={300}
        onChangeText={setReason}
      />
      <Text style={styles.muted}>
        {correction !== null ? t.einvoiceSend.correctNotice : t.credit.notice}
      </Text>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <FicheButton label={t.credit.submit} tall loading={busy} onPress={() => void submit()} />
    </View>
  );
}

const styles = StyleSheet.create({
  menu: { gap: spacing(3) },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  muted: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
});
