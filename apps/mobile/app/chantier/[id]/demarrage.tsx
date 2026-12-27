import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Lock } from "lucide-react-native";
import { useCallback, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { ActionScreen, ActionSubmit, PayCard } from "@/components/pro/action-kit";
import { FicheCard, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { PaymentTimeline } from "@/components/pro/payment-schedule";
import { fr } from "@/i18n/fr";
import { formatCents, formatDay } from "@/lib/format";
import { openHostedPage } from "@/lib/hosted";
import { loadStartPayment, startStartPayment } from "@/lib/reception";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.startPayment;
const { colors, font, spacing } = theme;

/**
 * Paiement au démarrage des travaux (F-146, maquette lot 40), comme sur le site : carte
 * « Travaux commencés » avec la frise de l'échéancier, montant du jour, puis Stripe Checkout sur le
 * compte de l'artisan (aucune commission MENAO, règle 12), bouton « Payer … » collé en bas.
 */
export default function StartPaymentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useCallback(() => loadStartPayment(id), [id]);
  const [data] = useFocusData(load);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (data === undefined) return <FicheSkeleton title={t.title} />;
  if (data === null) {
    return (
      <FicheScreen title={t.title}>
        <Notice tone="error">{fr.chantier.notFound}</Notice>
      </FicheScreen>
    );
  }
  if (!data.ready) return <Redirect href={`/chantier/${id}`} />;

  const amount = formatCents(data.amountCents);

  async function pay() {
    setFailure(null);
    setPending(true);
    const opened = await startStartPayment(id);
    if ("error" in opened) {
      setPending(false);
      setFailure(opened.error);
      return;
    }
    const result = await openHostedPage(opened.url);
    setPending(false);
    if (result === "paiement") {
      router.dismissTo({ pathname: "/chantier/[id]", params: { id, retour: "paiement" } });
    }
  }

  return (
    <ActionScreen
      bar={data.title}
      title={t.title}
      meta={[data.title, data.address].filter(Boolean).join(" · ")}
      footer={
        data.inProgress ? undefined : (
          <ActionSubmit
            label={t.submit(amount)}
            onPress={pay}
            loading={pending}
            footnote={fr.quote.deposit.secure}
            footnoteIcon={Lock}
          />
        )
      }
    >
      {data.inProgress ? <Notice tone="info">{t.inProgress}</Notice> : null}
      {failure ? <Notice tone="error">{failure}</Notice> : null}
      <FicheCard padding={4}>
        <Text style={styles.chip}>{t.chip}</Text>
        <Text style={styles.text}>
          {t.started(data.startAt ? formatDay(data.startAt) : null, data.percent)}
        </Text>
        <PaymentTimeline
          steps={[
            {
              label: t.steps.signature,
              detail:
                data.depositCents > 0
                  ? data.depositPaid
                    ? t.depositPaid(formatCents(data.depositCents))
                    : t.depositDue(formatCents(data.depositCents))
                  : t.noDeposit,
              state: "done",
            },
            { label: t.steps.demarrage, detail: t.startNow(amount), state: "now" },
            {
              label: t.steps.reception,
              detail: t.balance(formatCents(data.receptionCents)),
              state: "todo",
            },
          ]}
        />
      </FicheCard>
      <PayCard
        title={fr.balance.today}
        amount={amount}
        rows={[{ label: fr.quote.deposit.beneficiaryLabel, value: data.company }]}
      >
        <Text style={styles.note}>{t.secure}</Text>
      </PayCard>
    </ActionScreen>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: "flex-start",
    overflow: "hidden",
    borderRadius: 999,
    backgroundColor: colors["primary-soft"],
    paddingHorizontal: spacing(2.5),
    paddingVertical: spacing(1),
    fontFamily: font.semibold,
    fontSize: 12,
    color: colors["primary-strong"],
  },
  text: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  note: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
});
