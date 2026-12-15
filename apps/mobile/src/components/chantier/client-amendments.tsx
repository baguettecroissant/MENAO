import { amendmentTotals, canAmend } from "@menao/core";
import { router } from "expo-router";
import { CreditCard, FileText, MessageCircle } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { AMENDMENT_STATUS_TONE, DirectionPill } from "@/components/pro/amendment-kit";
import {
  CardHeading,
  FicheButton,
  FicheCard,
  FicheLink,
  FicheRow,
  FicheTag,
} from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { loadClientAmendments, refuseAmendment, type ClientAmendment } from "@/lib/amendments";
import { formatCents, formatDayMonth, formatSignedCents } from "@/lib/format";
import { sharePdf } from "@/lib/pdf";
import { useFocusData } from "@/lib/use-focus-data";
import { Body, Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.amendment;
const { colors, font, spacing } = theme;

/**
 * Avenants reçus par le particulier (F-295, maquette P112Client) : carte « <Entreprise> vous
 * propose un avenant » avec ce qui change (TTC), devis signé, avenant et nouveau total, planning et
 * paiement, « Lire le PDF », « Poser une question », « Signer l'avenant » et « Refuser » ; les
 * avenants déjà traités en liste. `retour` : signature tout juste faite, relue jusqu'à son
 * enregistrement (webhook). Lot 112 F2 : acompte d'un avenant signé (« Payer l'acompte ») et
 * trop-perçu (« <Entreprise> vous doit … », puis « Remboursé le … »).
 */
export function ClientAmendments({
  chantierId,
  status,
  artisan,
  retour,
}: {
  chantierId: string;
  status: string;
  artisan: string;
  retour?: string;
}) {
  const waiting = useCallback(
    (list: ClientAmendment[]) =>
      (retour === "avenant" && list.some((a) => a.status === "envoye")) ||
      (retour === "acompte-avenant" && list.some((a) => a.state?.deposit?.status === "a_payer")),
    [retour],
  );
  const [list, reload] = useFocusData(
    useCallback(() => loadClientAmendments(chantierId), [chantierId]),
    waiting,
    `avenants-client:${chantierId}`,
  );
  if (!list || list.length === 0) return null;
  const open = canAmend(status);
  const pending = list.filter((a) => a.status === "envoye");
  const others = list.filter((a) => a.status !== "envoye");
  return (
    <>
      {retour === "avenant" && pending.length > 0 ? (
        <Notice tone="success">{t.signature.signed}</Notice>
      ) : null}
      {retour === "acompte-avenant" &&
      others.some((a) => a.state?.deposit?.status === "a_payer") ? (
        <Notice tone="success">{t.deposit.returned}</Notice>
      ) : null}
      {pending.map((a) => (
        <Offer
          key={a.id}
          amendment={a}
          chantierId={chantierId}
          artisan={artisan}
          canAnswer={open && retour !== "avenant"}
          onChanged={reload}
        />
      ))}
      {others.length > 0 ? (
        <FicheCard padding={5} gap={2}>
          {others.map((a, i) => (
            <View key={a.id} style={[styles.item, i > 0 && styles.separator]}>
              <View style={styles.row}>
                <View style={styles.grow}>
                  <Text style={styles.rowTitle}>{a.number ? t.number(a.number) : t.amendment}</Text>
                  <FicheTag
                    text={t.status[a.status] ?? a.status}
                    tone={AMENDMENT_STATUS_TONE[a.status]}
                  />
                </View>
                <Text style={styles.amount}>{formatSignedCents(a.totalTtcCents)}</Text>
              </View>
              <AmendmentMoney
                amendment={a}
                chantierId={chantierId}
                artisan={a.company ?? artisan}
              />
            </View>
          ))}
        </FicheCard>
      ) : null}
    </>
  );
}

function Offer({
  amendment: a,
  chantierId,
  artisan,
  canAnswer,
  onChanged,
}: {
  amendment: ClientAmendment;
  chantierId: string;
  artisan: string;
  canAnswer: boolean;
  onChanged: () => Promise<void>;
}) {
  const [pdfFailed, setPdfFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function refuse() {
    Alert.alert(t.refuseTitle, t.refuseText(artisan), [
      { text: t.refuseKeep, style: "cancel" },
      {
        text: t.refuseConfirm,
        style: "destructive",
        onPress: () =>
          void refuseAmendment(a.id).then((failed) => {
            if (failed) return setError(failed);
            toast.success(t.refused);
            void onChanged();
          }),
      },
    ]);
  }

  return (
    <FicheCard padding={5} gap={3}>
      <CardHeading title={t.proposes(artisan)} size={17} />
      {a.number ? <Text style={styles.meta}>{t.number(a.number)}</Text> : null}
      <Text style={styles.overline}>{t.changes}</Text>
      {a.lines.map((line, i) => {
        // TTC de la ligne, signé selon son sens (calcul de @menao/core).
        const ttc = amendmentTotals([line]).totalTtcCents;
        return (
          <View key={`${i}-${line.designation}`} style={styles.row}>
            <View style={styles.grow}>
              <DirectionPill direction={line.direction} />
              <Text style={styles.designation}>{line.designation}</Text>
            </View>
            <Text style={[styles.amount, ttc < 0 && styles.negative]}>
              {formatSignedCents(ttc)}
            </Text>
          </View>
        );
      })}
      <View style={styles.totals}>
        <FicheRow label={t.quote} value={formatCents(a.beforeTtcCents)} />
        <FicheRow label={t.amendment} value={formatSignedCents(a.totalTtcCents)} />
        <FicheRow label={t.newTotal} value={formatCents(a.afterTtcCents)} />
      </View>
      {a.extraDays !== 0 ? <Body muted>{t.planning(a.extraDays)}</Body> : null}
      <Body muted>
        {a.paymentMode === "acompte" && a.depositCents > 0 && a.depositPercent
          ? t.paymentDeposit(a.depositPercent, formatCents(a.depositCents))
          : t.payment(a.totalTtcCents < 0)}
      </Body>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {canAnswer ? (
        <View style={styles.actions}>
          <FicheButton
            label={t.sign}
            tall
            onPress={() =>
              router.push({
                pathname: "/chantier/[id]/avenant",
                params: { id: chantierId, avenant: a.id },
              })
            }
          />
          <FicheButton label={t.refuse} variant="secondary" onPress={refuse} />
        </View>
      ) : null}
      <View style={styles.links}>
        <FicheLink
          icon={FileText}
          label={t.readPdf}
          onPress={async () => {
            setPdfFailed(false);
            setPdfFailed(
              !(await sharePdf(
                { amendmentId: a.id },
                a.number ? `avenant-${a.number}` : "avenant",
              )),
            );
          }}
        />
        <FicheLink
          icon={MessageCircle}
          label={t.ask}
          onPress={() => router.push(`/conversation/${chantierId}`)}
        />
      </View>
      {pdfFailed ? <Notice tone="error">{fr.pdf.failed}</Notice> : null}
    </FicheCard>
  );
}

/**
 * Argent d'un avenant signé, côté particulier : l'acompte (montant, état, « Payer l'acompte » tant
 * qu'il se paie) et le trop-perçu (« <Entreprise> vous doit … », puis « Remboursé le … »).
 */
function AmendmentMoney({
  amendment: a,
  chantierId,
  artisan,
}: {
  amendment: ClientAmendment;
  chantierId: string;
  artisan: string;
}) {
  const deposit = a.state?.deposit ?? null;
  const refund = a.state?.refund ?? null;
  if (!deposit && !refund) return null;
  return (
    <View style={styles.money}>
      {deposit ? (
        <View style={styles.row}>
          <View style={styles.grow}>
            <Text style={styles.designation}>{t.deposit.row(a.number)}</Text>
            <Text style={styles.meta}>
              {deposit.status === "paye" && deposit.paidOn
                ? t.deposit.paidOn(formatDayMonth(deposit.paidOn))
                : t.deposit.status[deposit.status]}
            </Text>
          </View>
          <Text style={styles.amount}>{formatCents(deposit.amountCents)}</Text>
        </View>
      ) : null}
      {deposit?.canPay ? (
        <FicheButton
          label={t.deposit.cta}
          icon={CreditCard}
          onPress={() =>
            router.push({
              pathname: "/chantier/[id]/avenant",
              params: { id: chantierId, avenant: a.id },
            })
          }
        />
      ) : null}
      {refund ? (
        refund.status === "rembourse" ? (
          <Notice tone="success">
            {refund.refundedOn
              ? t.refundedOn(formatDayMonth(refund.refundedOn))
              : fr.amendmentRefund.refunded(null)}
          </Notice>
        ) : (
          <Notice tone="info">{t.owes(artisan, formatCents(refund.amountCents))}</Notice>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { gap: spacing(2) },
  money: { gap: spacing(2) },
  grow: { flex: 1, minWidth: 0, gap: spacing(1), alignItems: "flex-start" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  separator: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing(2) },
  rowTitle: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  meta: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  overline: {
    fontFamily: font.semibold,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors["muted-foreground"],
  },
  designation: { fontFamily: font.medium, fontSize: 14, color: colors.foreground },
  amount: {
    fontFamily: font.semibold,
    fontSize: 15,
    color: colors.foreground,
    fontVariant: ["tabular-nums"],
  },
  negative: { color: colors.danger },
  totals: {
    gap: spacing(2),
    paddingTop: spacing(2),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  actions: { gap: spacing(2) },
  links: { gap: spacing(2) },
});
