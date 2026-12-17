import { REQUEST_REPORT_REASONS, unreachableStatus, type RequestReportReason } from "@menao/core";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { ActionScreen, ActionSubmit, RadioCards, SentCard } from "@/components/pro/action-kit";
import { FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { RequestReportState } from "@/components/pro/request-report-state";
import { ToolField } from "@/components/pro/tools-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { loadRequestReport, opportunityScreenKey, reportRequest } from "@/lib/pro-requests";
import { invalidateScreen } from "@/lib/screen-cache";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";

const t = fr.proRequestReport;

/** Explication de « Client injoignable » grisé : réponse du client, essais ou délai restants. */
function unreachableHint(status: ReturnType<typeof unreachableStatus>): string | undefined {
  if (status.ready) return undefined;
  if (status.clientReplied) return t.unreachableReplied;
  if (status.attemptsLeft > 0) return t.unreachableAttempts(status.attemptsLeft);
  return t.unreachableHours(status.hoursLeft);
}

/**
 * « Signaler cette demande » (lot 117, F-309, ADR 0501), comme sur le site : motif de la liste et
 * précision facultative ; l'équipe MENAO vérifie sous 48 heures, et une demande retenue ne compte
 * ni dans le plafond du mois, ni dans l'objectif. « Client injoignable » reste grisé tant que la
 * règle de la base n'est pas remplie (3 essais depuis MENAO sur 48 heures, sans réponse). Déjà
 * signalée : l'état du signalement. `id` : la demande. Écran d'action « Nette » (lot 10).
 */
function ReportRequestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useCallback(() => loadRequestReport(id), [id]);
  const [context] = useFocusData(load, undefined, `signalement:${id}`);
  const [reason, setReason] = useState<RequestReportReason | null>(null);
  const [detail, setDetail] = useState("");
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  if (context === undefined) return <FicheSkeleton title={t.bar} />;
  if (context === null) {
    return (
      <FicheScreen title={t.bar}>
        <Notice tone="error">{t.notFound}</Notice>
      </FicheScreen>
    );
  }

  const back = <ActionSubmit label={t.back} variant="secondary" onPress={() => router.back()} />;
  if (sent) {
    return (
      <ActionScreen bar={t.bar} title={t.title} footer={back}>
        <SentCard text={t.sent} />
      </ActionScreen>
    );
  }
  if (context.signalement) {
    return (
      <ActionScreen bar={t.bar} title={t.title} footer={back}>
        <RequestReportState report={context.signalement} />
      </ActionScreen>
    );
  }

  const unreachable = unreachableStatus(context.essais);
  const options = REQUEST_REPORT_REASONS.map((value) =>
    value === "injoignable"
      ? {
          value,
          label: t.reasons[value],
          detail: unreachableHint(unreachable),
          disabled: !unreachable.ready,
        }
      : { value, label: t.reasons[value] },
  );

  async function submit() {
    if (!reason) return setReasonError(t.reasonRequired);
    setReasonError(undefined);
    setFailure(null);
    setPending(true);
    const error = await reportRequest(id, reason, detail);
    setPending(false);
    if (error) return setFailure(error);
    // La fiche de la demande affiche l'état du signalement au retour.
    invalidateScreen(opportunityScreenKey(id));
    setSent(true);
  }

  return (
    <ActionScreen
      bar={t.bar}
      title={t.title}
      lead={t.intro}
      footer={<ActionSubmit label={t.submit} onPress={submit} loading={pending} />}
    >
      <RadioCards
        legend={t.legend}
        hideLegend
        options={options}
        value={reason}
        onChange={(value) => {
          setReason(value);
          setReasonError(undefined);
        }}
        error={reasonError}
      />
      <ToolField
        label={t.detail}
        value={detail}
        onChangeText={setDetail}
        maxLength={1000}
        multiline
      />
      {failure ? <Notice tone="error">{failure}</Notice> : null}
    </ActionScreen>
  );
}

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("requests", ReportRequestScreen);
