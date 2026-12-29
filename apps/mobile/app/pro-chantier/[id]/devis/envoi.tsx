import {
  QUOTE_SEND_STATEMENT,
  QUOTE_VALIDITY_CHOICES,
  formatRateBp,
  parisToday,
  paymentSchedule,
  scheduleWithRetention,
  paymentScheduleError,
  quoteValidUntil,
} from "@menao/core";
import { messages, sendQuoteSchema } from "@menao/validation";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { FileText, UserRound, Wrench } from "lucide-react-native";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { z } from "zod";
import { DateTimeFields } from "@/components/date-time-fields";
import { Segmented } from "@/components/segmented";
import { Fold, FoldGroup } from "@/components/pro/fold";
import { ScheduleBar, TrancheRow } from "@/components/pro/payment-schedule";
import {
  CardHeading,
  FicheButton,
  FicheCard,
  FicheLink,
  FicheScreen,
  FicheSkeleton,
} from "@/components/pro/fiche-kit";
import { QuoteHead, QuoteSteps } from "@/components/pro/quote-kit";
import { CheckRow, ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { formatCents, formatCivilDay, formatPhone } from "@/lib/format";
import { loadQuoteSendContext, sendQuote } from "@/lib/pro-quotes";
import { useFocusData, useLastLoaded } from "@/lib/use-focus-data";
import { askTechnicalNote } from "@/lib/technical-note";
import { Notice, celebrate } from "@/ui";
import { theme } from "@/ui/theme";
import { withTeamPermission } from "@/components/team-gate";

const t = fr.proQuote;
const s = t.send;
const { colors, font, radius, spacing } = theme;
type Field = "depositPercent" | "startPercent" | "startDate" | "durationDays" | "validUntil";

/** Lendemain d'une date AAAA-MM-JJ : premier jour de début possible. */
const nextDay = (date: string) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/**
 * « Envoi du devis » (F-21) : échéancier (maquette lot 40 : total, barre, acompte et démarrage
 * réglables à partir de l'échéancier par défaut, 0 % possible, solde calculé ; montants de
 * @menao/core), dates des travaux (F-20), puis envoi : la base attribue le numéro et fige le
 * devis. Même tête que l'éditeur et l'aperçu (F-455) ; le client et le rappel du chantier tiennent
 * chacun en une ligne, bouton collé en bas.
 */
function QuoteSendScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useCallback(() => loadQuoteSendContext(id), [id]);
  const [loaded] = useFocusData(load);
  const context = useLastLoaded(loaded);
  const [deposit, setDeposit] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [saveDefault, setSaveDefault] = useState(false);
  // Non touchées : dates de la version précédente (nouvelle version d'un devis), sinon vides.
  const [startDateInput, setStartDate] = useState<string | null | undefined>(undefined);
  const [durationInput, setDuration] = useState<string | null>(null);
  // Validité (F-236) : celle des réglages, une autre durée, ou une date choisie.
  const [validity, setValidity] = useState<number | "autre" | null>(null);
  const [otherDate, setOtherDate] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [verified, setVerified] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (context === undefined) return <FicheSkeleton />;
  if (context === null) return <Redirect href={`/pro-chantier/${id}/devis`} />;
  // Devis déjà envoyé (depuis le site, par exemple) : retour à la fiche du chantier (F-263).
  if (context === "envoye") return <Redirect href={`/pro-chantier/${id}`} />;

  const ctx = context;
  const startDate = startDateInput === undefined ? ctx.previousDates.startDate : startDateInput;
  const duration = durationInput ?? ctx.previousDates.durationDays ?? "";
  const depositValue = deposit ?? String(ctx.defaultDeposit);
  const startValue = start ?? String(ctx.defaultStart);
  const d = Number(depositValue) || 0;
  const st = Number(startValue) || 0;
  const invalid = depositValue === "" || startValue === "" || paymentScheduleError(d, st) !== null;
  const tranches = paymentSchedule(ctx.totalTtcCents, invalid ? 0 : d, invalid ? 0 : st);
  const balanceError = invalid && d + st > 99 ? messages.scheduleNoBalance : null;
  const today = parisToday();
  const validityChoice = validity ?? ctx.data.validityDays;
  const validUntil =
    validityChoice === "autre" ? otherDate : quoteValidUntil(today, validityChoice);

  async function submit() {
    const parsed = sendQuoteSchema.safeParse({
      depositPercent: depositValue,
      startPercent: startValue,
      saveDefault,
      startDate: startDate ?? "",
      durationDays: duration,
      validUntil: validUntil ?? undefined,
      verified,
    });
    if (!parsed.success) {
      const fields = z.flattenError(parsed.error).fieldErrors;
      setErrors({
        depositPercent: fields.depositPercent?.[0],
        startPercent: fields.startPercent?.[0],
        startDate: fields.startDate?.[0],
        durationDays: fields.durationDays?.[0],
        validUntil: fields.validUntil?.[0],
      });
      return;
    }
    setErrors({});
    setFailure(null);
    setPending(true);
    const result = await sendQuote(ctx.quoteId, parsed.data);
    setPending(false);
    if (result && "startDate" in result) return setErrors({ startDate: result.startDate });
    if (result && "validUntil" in result) return setErrors({ validUntil: result.validUntil });
    if (result) return setFailure(result.error);
    // La note technique (F-470) se prépare pendant ce temps : rien n'attend sa réponse.
    void askTechnicalNote(id, { action: "lire" });
    // Moment de réussite (ADR 0197).
    celebrate(fr.moments.quoteSent);
    router.dismissTo({ pathname: "/pro-chantier/[id]", params: { id, envoye: "1" } });
  }

  return (
    <FicheScreen
      footer={
        <FicheButton
          label={s.submit}
          tall
          onPress={submit}
          loading={pending}
          disabled={invalid || !validUntil || !verified}
        />
      }
    >
      <QuoteHead title={ctx.chantier.title} who={ctx.clientLine} />
      <QuoteSteps
        current="send"
        onBack={(step) =>
          router.dismissTo(
            step === "lines" ? `/pro-chantier/${id}/devis` : `/pro-chantier/${id}/devis/apercu`,
          )
        }
      />
      {!ctx.insured ? (
        <>
          <Notice tone="error">{s.insuranceMissing}</Notice>
          <FicheLink
            icon={FileText}
            label={s.insuranceLink}
            onPress={() => router.push("/pro-documents")}
          />
        </>
      ) : null}
      {ctx.lowMargin ? (
        <Notice tone="info">
          {fr.proQuote.library.below(
            formatRateBp(ctx.lowMargin.markupBp),
            formatRateBp(ctx.lowMargin.alertBp),
          )}
        </Notice>
      ) : null}
      {failure ? <Notice tone="error">{failure}</Notice> : null}

      <FicheCard padding={4}>
        <View style={styles.total}>
          <Text style={styles.totalLabel}>{t.totalTtc}</Text>
          <Text style={styles.totalValue}>{formatCents(ctx.totalTtcCents)}</Text>
        </View>
        <ScheduleBar tranches={tranches} />
        <View>
          <TrancheRow
            first
            trigger="signature"
            title={s.rows.signature.title}
            hint={s.rows.signature.hint}
            percent={d}
            value={depositValue}
            label={s.percentLabel(s.rows.signature.title)}
            invalid={Boolean(errors.depositPercent)}
            onChange={(value) => {
              setDeposit(value);
              setErrors((prev) => ({ ...prev, depositPercent: undefined }));
            }}
          />
          <TrancheRow
            trigger="demarrage"
            title={s.rows.demarrage.title}
            hint={s.rows.demarrage.hint}
            percent={st}
            value={startValue}
            label={s.percentLabel(s.rows.demarrage.title)}
            invalid={Boolean(errors.startPercent) || balanceError !== null}
            onChange={(value) => {
              setStart(value);
              setErrors((prev) => ({ ...prev, startPercent: undefined }));
            }}
          />
          <TrancheRow
            trigger="reception"
            title={s.rows.reception.title}
            hint={s.rows.reception.hint}
            percent={
              invalid
                ? Math.max(0, 100 - d - st)
                : (tranches.find((x) => x.trigger === "reception")?.percent ?? 0)
            }
          />
        </View>
        {balanceError || errors.depositPercent || errors.startPercent ? (
          <Text style={styles.error}>
            {balanceError ?? errors.depositPercent ?? errors.startPercent}
          </Text>
        ) : null}
        {scheduleWithRetention(tranches, ctx.retentionCents).map((tranche) => (
          <Text key={tranche.trigger} style={styles.small}>
            {tranche.trigger === "retenue"
              ? s.retentionTranche(formatCents(tranche.amountCents))
              : s.tranche(tranche.percent, tranche.trigger, formatCents(tranche.amountCents))}
          </Text>
        ))}
        <Text style={styles.small}>{s.zeroHint}</Text>
        <CheckRow label={s.saveDefault} checked={saveDefault} onChange={setSaveDefault} />
      </FicheCard>

      <FicheCard padding={4}>
        <CardHeading title={s.validityTitle} size={17} />
        {validUntil ? (
          <View style={styles.validity}>
            <Text style={styles.strong}>{s.validUntil(formatCivilDay(validUntil))}</Text>
            <Text style={styles.small}>
              {validityChoice === "autre"
                ? s.validityCustom
                : validityChoice === ctx.data.validityDays
                  ? s.validityFromSettings(s.validityLabel(validityChoice))
                  : s.validityChosen(s.validityLabel(validityChoice))}
            </Text>
          </View>
        ) : null}
        <Segmented<number | "autre">
          label={s.validityTitle}
          options={[
            ...QUOTE_VALIDITY_CHOICES.map((days) => ({
              value: days as number | "autre",
              label: s.validityLabel(days),
            })),
            { value: "autre", label: s.validityOther },
          ]}
          value={validityChoice}
          onChange={(value) => {
            setValidity(value);
            setErrors((prev) => ({ ...prev, validUntil: undefined }));
          }}
        />
        {validityChoice === "autre" ? (
          <DateTimeFields
            date={otherDate}
            minDate={nextDay(today)}
            dateLabel={s.validityDate}
            onDate={(value) => {
              setOtherDate(value);
              setErrors((prev) => ({ ...prev, validUntil: undefined }));
            }}
            error={errors.validUntil}
          />
        ) : errors.validUntil ? (
          <Text style={styles.error}>{errors.validUntil}</Text>
        ) : null}
        <Text style={styles.small}>{s.validityHint}</Text>
      </FicheCard>

      <FicheCard padding={4}>
        <CardHeading title={s.datesTitle} size={17} />
        <DateTimeFields
          date={startDate}
          minDate={nextDay(parisToday())}
          dateLabel={s.startDate}
          onDate={(value) => {
            setStartDate(value);
            setErrors((prev) => ({ ...prev, startDate: undefined }));
          }}
          error={errors.startDate}
        />
        <ToolField
          label={s.duration}
          value={duration}
          onChangeText={(value) => {
            setDuration(value);
            setErrors((prev) => ({ ...prev, durationDays: undefined }));
          }}
          keyboardType="number-pad"
          maxLength={4}
          error={errors.durationDays}
        />
        <Text style={styles.small}>{s.datesHint}</Text>
      </FicheCard>

      <FoldGroup label={s.attachTitle}>
        <Fold icon={UserRound} title={s.client} detail={ctx.client.name || ctx.client.email}>
          <View style={styles.block}>
            {ctx.client.email ? <Text style={styles.text}>{ctx.client.email}</Text> : null}
            {ctx.client.phone ? (
              <Text style={styles.text}>{formatPhone(ctx.client.phone)}</Text>
            ) : null}
          </View>
        </Fold>
        <Fold icon={Wrench} title={s.chantier} detail={ctx.chantier.title} brief>
          <View style={styles.block}>
            <Text style={styles.strong}>{ctx.chantier.title}</Text>
            {ctx.chantier.summary ? <Text style={styles.text}>{ctx.chantier.summary}</Text> : null}
          </View>
        </Fold>
      </FoldGroup>
      <Text style={styles.notice}>
        {!ctx.client.mine
          ? s.clientNotice
          : ctx.client.email
            ? s.clientLinkNotice
            : s.clientLinkNoEmail}
      </Text>

      {/* Article 12.3 du contrat (F-382) : cochée à chaque envoi, jamais d'avance. */}
      <FicheCard padding={4}>
        <CheckRow label={QUOTE_SEND_STATEMENT} checked={verified} onChange={setVerified} />
      </FicheCard>
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  error: { fontFamily: font.medium, fontSize: 13, lineHeight: 18, color: colors.danger },
  total: { gap: spacing(1) },
  validity: {
    gap: 2,
    borderWidth: 2,
    borderColor: colors.primary,
    borderRadius: radius.input,
    paddingVertical: spacing(2.5),
    paddingHorizontal: spacing(3),
  },
  totalLabel: { fontFamily: font.semibold, fontSize: 14, color: colors.label },
  totalValue: {
    fontFamily: font.display,
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: -1,
    color: colors.foreground,
  },
  block: { gap: 2 },
  strong: { fontFamily: font.semibold, fontSize: 15, lineHeight: 21, color: colors.foreground },
  text: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  small: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  notice: {
    paddingHorizontal: 2,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.label,
  },
});

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("money", QuoteSendScreen);
