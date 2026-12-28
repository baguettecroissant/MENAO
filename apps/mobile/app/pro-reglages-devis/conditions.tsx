import {
  INSTALLMENT_COUNTS,
  QUOTE_VALIDITY_CHOICES,
  RETENTION_DEFAULT_PERCENT,
  RETENTION_MAX_PERCENT,
  installmentFeeCents,
  paymentSchedule,
  type DocumentTemplate,
  type PaymentTrigger,
  type QuoteRetention,
} from "@menao/core";
import { SAMPLE_QUOTE_TTC_CENTS } from "@menao/documents";
import { QUOTE_REMINDER_MESSAGE_MAX_LENGTH } from "@menao/validation";
import { useRef, useState } from "react";
import { StyleSheet, Text, View, type TextInputInstance } from "react-native";
import { ChoicePills } from "@/components/pro/action-kit";
import { FicheSkeleton } from "@/components/pro/fiche-kit";
import { ScheduleBar, TrancheRow } from "@/components/pro/payment-schedule";
import { PreviewSheet, previewInputFrom } from "@/components/pro/quote-preview";
import {
  ChoiceGrid,
  Hint,
  MoreOptions,
  Section,
  Segments,
  SettingsCard,
  SettingsScreen,
  useBackToSettings,
  useFormKey,
} from "@/components/pro/quote-settings-kit";
import { ToolField, ToolSwitch } from "@/components/pro/tools-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { formatCents } from "@/lib/format";
import {
  QUOTE_SETTINGS_KEY,
  loadQuoteSettings,
  saveDefaultRetention,
  saveDefaultVat,
  saveDocumentTemplate,
  saveInstallments,
  saveReminders,
  saveSchedule,
  saveValidity,
  type QuoteSettings,
} from "@/lib/quote-settings";
import {
  percentInput,
  previewSchedule,
  reminderChoices,
  retentionPercentInput,
  scheduleLabel,
  schedulePreset,
  scheduleProblem,
  type SchedulePresetKey,
} from "@/lib/quote-settings-view";
import { invalidateScreen } from "@/lib/screen-cache";
import { useAutoSave } from "@/lib/use-auto-save";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proQuoteSettings;
const tc = t.conditions;
const { colors, font, spacing } = theme;

/** Exemple des frais du paiement en plusieurs fois (F-447) : 1 500 €. */
const INSTALLMENTS_EXAMPLE_CENTS = 150_000;

/** Choix de la retenue de garantie par défaut (F-308). */
type RetentionChoice = "aucune" | "retenue" | "caution";

/**
 * « Mes conditions » (lot 116) : TVA proposée, validité, échéancier de paiement (F-146, ancien
 * « Mes paiements ») et relances (F-306, ancien écran « Relances des devis ») ; en « Plus
 * d'options », le mot des relances et la retenue de garantie par défaut (F-308).
 */
function ConditionsScreen() {
  const [data, reload] = useFocusData(loadQuoteSettings, undefined, QUOTE_SETTINGS_KEY);
  const back = useBackToSettings();
  const [key, touch] = useFormKey(
    data
      ? JSON.stringify([
          data.vatExempt,
          data.defaultVatBp,
          data.validityDays,
          data.schedule,
          data.reminders,
          data.retention ?? null,
          data.installments,
        ])
      : "",
  );
  if (data === undefined) return <FicheSkeleton title={t.blocks.conditions} />;
  if (data === null) {
    return (
      <SettingsScreen
        back={t.backToList}
        onBack={back}
        title={t.blocks.conditions}
        onRefresh={reload}
      >
        <Notice tone="error">{t.error}</Notice>
      </SettingsScreen>
    );
  }
  return <ConditionsForm key={key} data={data} onTouch={touch} onBack={back} />;
}

type Reminders = QuoteSettings["reminders"];

function ConditionsForm({
  data,
  onTouch,
  onBack,
}: {
  data: QuoteSettings;
  onTouch: () => void;
  onBack: () => void;
}) {
  const save = useAutoSave(() => invalidateScreen(QUOTE_SETTINGS_KEY));
  const [vatBp, setVatBp] = useState<number | null>(data.defaultVatBp);
  const [validity, setValidity] = useState(data.validityDays);
  const [deposit, setDeposit] = useState(String(data.schedule.deposit));
  const [start, setStart] = useState(String(data.schedule.start));
  const [reminders, setReminders] = useState<Reminders>(data.reminders);
  const [lastDays, setLastDays] = useState(data.reminders.days || 3);
  const [template, setTemplate] = useState<DocumentTemplate>(data.style.template);
  const [retention, setRetention] = useState<QuoteRetention>(data.retention ?? null);
  const [retentionPercent, setRetentionPercent] = useState(
    String(data.retention?.mode === "retenue" ? data.retention.percent : RETENTION_DEFAULT_PERCENT),
  );
  const [installments, setInstallments] = useState(data.installments?.enabled === true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const depositField = useRef<TextInputInstance>(null);

  // ----- Échéancier : le solde est toujours le reste, au moins 1 % (CLAUDE.md règle 5) -----
  const problem = scheduleProblem(deposit, start);
  const sample = previewSchedule(deposit, start, data.schedule);
  const tranches = paymentSchedule(SAMPLE_QUOTE_TTC_CENTS, sample.deposit, sample.start);
  const amountOf = (trigger: PaymentTrigger) => {
    const tranche = tranches.find((x) => x.trigger === trigger);
    return tranche ? formatCents(tranche.amountCents) : formatCents(0);
  };
  const d = percentInput(deposit);
  const s = percentInput(start);
  const preset: SchedulePresetKey = d !== null && s !== null ? schedulePreset(d, s) : "custom";

  function schedule(nextDeposit: string, nextStart: string, typing: boolean) {
    setDeposit(nextDeposit);
    setStart(nextStart);
    onTouch();
    const store = () => saveSchedule({ deposit: nextDeposit, start: nextStart });
    if (typing) save.later("schedule", store);
    else save.run("schedule", store);
  }

  function remind(next: Reminders, typing = false) {
    setReminders(next);
    onTouch();
    const store = () => saveReminders(next);
    if (typing) save.later("reminders", store);
    else save.run("reminders", store);
  }

  // ----- Retenue de garantie par défaut : mode et taux enregistrés ensemble -----
  function retain(next: QuoteRetention, typing = false) {
    setRetention(next);
    onTouch();
    const store = () => saveDefaultRetention(next);
    if (typing) save.later("retention", store);
    else save.run("retention", store);
  }

  function chooseRetention(choice: RetentionChoice) {
    if (choice === "aucune") return retain(null);
    if (choice === "caution") return retain({ mode: "caution" });
    const percent = retentionPercentInput(retentionPercent) ?? RETENTION_DEFAULT_PERCENT;
    setRetentionPercent(String(percent));
    retain({ mode: "retenue", percent });
  }

  const percentValid = retentionPercentInput(retentionPercent) !== null;

  return (
    <SettingsScreen
      back={t.backToList}
      onBack={onBack}
      title={t.blocks.conditions}
      status={save.status}
      onPreview={() => setPreviewOpen(true)}
      overlay={
        <PreviewSheet
          input={previewInputFrom(data, {
            vatBp: data.vatExempt ? null : vatBp,
            validityDays: validity,
            depositPercent: sample.deposit,
            startPercent: sample.start,
            style: { ...data.style, template },
            retention,
          })}
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          onTemplate={(next) => {
            setTemplate(next);
            onTouch();
            save.run("template", () => saveDocumentTemplate(next));
          }}
        />
      }
    >
      <Section title={tc.vatTitle}>
        {data.vatExempt ? (
          <SettingsCard>
            <Text style={styles.strong}>{tc.vatExempt}</Text>
            <Hint>{`${tc.vatExemptText} ${tc.vatExemptSource}`}</Hint>
          </SettingsCard>
        ) : (
          <>
            <ChoiceGrid<number | null>
              label={tc.vatTitle}
              options={tc.vatChoices.map((c) => ({ value: c.bp, title: c.rate, hint: c.hint }))}
              value={vatBp}
              onChange={(next) => {
                setVatBp(next);
                onTouch();
                save.run("vat", () => saveDefaultVat(next));
              }}
            />
            <Hint error={Boolean(save.errors.vat)}>{save.errors.vat ?? tc.vatHint}</Hint>
          </>
        )}
      </Section>

      <Section title={tc.validityTitle} aside={tc.validityAside}>
        <Segments<number>
          label={tc.validityTitle}
          options={QUOTE_VALIDITY_CHOICES.map((days) => ({
            value: days,
            title: t.validityShort[days] ?? tc.reminderDays(days),
            label: t.validity[days],
          }))}
          value={validity}
          onChange={(next) => {
            setValidity(next);
            onTouch();
            save.run("validity", () => saveValidity(next));
          }}
        />
        {save.errors.validity ? <Hint error>{save.errors.validity}</Hint> : null}
      </Section>

      <Section
        title={tc.scheduleTitle}
        aside={tc.scheduleAside(formatCents(SAMPLE_QUOTE_TTC_CENTS))}
      >
        <ChoicePills<SchedulePresetKey>
          label={tc.presetsLabel}
          options={[
            ...tc.presets.map((p) => ({ value: p.key as SchedulePresetKey, label: p.label })),
            {
              value: "custom",
              label:
                preset === "custom" && d !== null && s !== null && !problem
                  ? `${tc.custom} · ${scheduleLabel(d, s)}`
                  : tc.custom,
            },
          ]}
          value={preset}
          onChange={(next) => {
            const chosen = tc.presets.find((p) => p.key === next);
            if (chosen) schedule(String(chosen.deposit), String(chosen.start), false);
            else depositField.current?.focus();
          }}
        />
        <SettingsCard>
          <ScheduleBar tranches={tranches} height={8} />
          <View>
            <TrancheRow
              first
              trigger="signature"
              title={tc.rows.signature.title}
              hint={tc.rows.signature.hint}
              percent={sample.deposit}
              value={deposit}
              onChange={(next) => schedule(next, start, true)}
              onBlur={() => save.flush("schedule")}
              label={tc.percentLabel(tc.rows.signature.title)}
              invalid={problem?.field === "deposit"}
              amount={amountOf("signature")}
              inputRef={depositField}
            />
            <TrancheRow
              trigger="demarrage"
              title={tc.rows.demarrage.title}
              hint={tc.rows.demarrage.hint}
              percent={sample.start}
              value={start}
              onChange={(next) => schedule(deposit, next, true)}
              onBlur={() => save.flush("schedule")}
              label={tc.percentLabel(tc.rows.demarrage.title)}
              invalid={problem?.field === "start"}
              amount={amountOf("demarrage")}
            />
            <TrancheRow
              trigger="reception"
              title={tc.rows.reception.title}
              hint={tc.rows.reception.hint}
              percent={100 - sample.deposit - sample.start}
              amount={amountOf("reception")}
            />
          </View>
        </SettingsCard>
        {problem || save.errors.schedule ? (
          <Hint error>{problem?.message ?? save.errors.schedule}</Hint>
        ) : null}
      </Section>

      {data.installments ? (
        <Section title={tc.installments.title}>
          <SettingsCard>
            <View style={styles.switchRow}>
              <Text style={styles.switchText}>{tc.installments.toggle}</Text>
              <ToolSwitch
                label={tc.installments.toggle}
                value={installments}
                disabled={data.installments.step !== "pret"}
                onChange={(on) => {
                  setInstallments(on);
                  onTouch();
                  save.run("installments", () => saveInstallments(on));
                }}
              />
            </View>
            <Hint>{tc.installments.hint}</Hint>
            {data.installments.step !== "pret" ? (
              <Text style={styles.strong}>{tc.installments.steps[data.installments.step]}</Text>
            ) : null}
            <Hint>{tc.installments.fees(formatCents(INSTALLMENTS_EXAMPLE_CENTS))}</Hint>
            <View style={styles.fees}>
              {INSTALLMENT_COUNTS.map((count) => (
                <View key={count} style={styles.fee}>
                  <Text style={styles.feeLabel}>{tc.installments.times(count)}</Text>
                  <Text style={styles.feeAmount}>
                    {formatCents(installmentFeeCents(INSTALLMENTS_EXAMPLE_CENTS, count))}
                  </Text>
                </View>
              ))}
            </View>
          </SettingsCard>
          {save.errors.installments ? <Hint error>{save.errors.installments}</Hint> : null}
        </Section>
      ) : null}

      <Section title={tc.remindersTitle} aside={tc.remindersAside}>
        <SettingsCard>
          <View style={styles.switchRow}>
            <Text style={styles.switchText}>{tc.reminderAfter}</Text>
            <ToolSwitch
              label={tc.reminderAfter}
              value={reminders.days > 0}
              onChange={(on) => remind({ ...reminders, days: on ? lastDays : 0 })}
            />
          </View>
          <Segments<number>
            label={tc.reminderAfter}
            disabled={reminders.days === 0}
            options={reminderChoices(lastDays).map((days) => ({
              value: days,
              title: tc.reminderDays(days),
              label: tc.reminderDaysLabel(days),
            }))}
            value={reminders.days === 0 ? lastDays : reminders.days}
            onChange={(days) => {
              setLastDays(days);
              remind({ ...reminders, days });
            }}
          />
          <View style={[styles.switchRow, styles.switchBorder]}>
            <Text style={styles.switchText}>{tc.beforeEnd}</Text>
            <ToolSwitch
              label={tc.beforeEnd}
              value={reminders.beforeEnd}
              onChange={(beforeEnd) => remind({ ...reminders, beforeEnd })}
            />
          </View>
        </SettingsCard>
        {save.errors.reminders ? <Hint error>{save.errors.reminders}</Hint> : null}
      </Section>

      <MoreOptions label={tc.moreLabel}>
        <ToolField
          label={tc.message}
          hint={tc.messageHint}
          value={reminders.message}
          onChangeText={(message) => remind({ ...reminders, message }, true)}
          onBlur={() => save.flush("reminders")}
          multiline
          maxLength={QUOTE_REMINDER_MESSAGE_MAX_LENGTH}
          textAlignVertical="top"
        />
        {/* Retenue par défaut (F-308) : masquée tant que la base ne la connaît pas. */}
        {data.retention !== undefined ? (
          <View style={styles.retention}>
            <Text role="heading" style={styles.strong}>
              {tc.retentionTitle}
            </Text>
            <Segments<RetentionChoice>
              label={tc.retentionTitle}
              options={(["aucune", "retenue", "caution"] as const).map((value) => ({
                value,
                title: tc.retentionChoices[value],
              }))}
              value={retention?.mode ?? "aucune"}
              onChange={chooseRetention}
            />
            {retention?.mode === "retenue" ? (
              <View style={styles.percentRow}>
                <ToolField
                  label={tc.retentionPercentLabel}
                  value={retentionPercent}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  maxLength={String(RETENTION_MAX_PERCENT).length}
                  style={styles.percentField}
                  error={percentValid ? undefined : tc.retentionPercentMax}
                  trailing={<Text style={styles.unit}>{tc.retentionPercentUnit}</Text>}
                  onChangeText={(text) => {
                    setRetentionPercent(text);
                    const percent = retentionPercentInput(text);
                    if (percent !== null) retain({ mode: "retenue", percent }, true);
                  }}
                  onBlur={() => save.flush("retention")}
                />
                {percentValid ? <Hint>{tc.retentionPercentMax}</Hint> : null}
              </View>
            ) : null}
            <Hint error={Boolean(save.errors.retention)}>
              {save.errors.retention ?? tc.retentionHint}
            </Hint>
          </View>
        ) : null}
      </MoreOptions>
      {save.errors.template ? <Notice tone="error">{save.errors.template}</Notice> : null}
    </SettingsScreen>
  );
}

const styles = StyleSheet.create({
  fees: { flexDirection: "row", gap: spacing(2) },
  fee: { flex: 1, gap: 2 },
  feeLabel: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  feeAmount: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  strong: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  retention: { gap: spacing(2.5), paddingTop: spacing(1) },
  percentRow: { gap: spacing(1) },
  percentField: { maxWidth: 160 },
  unit: {
    fontFamily: font.medium,
    fontSize: 15,
    color: colors["muted-foreground"],
    paddingRight: spacing(1),
  },
  switchRow: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  switchBorder: {
    paddingTop: spacing(3.5),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  switchText: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 21,
    color: colors.foreground,
  },
});

export default withTeamPermission("money", ConditionsScreen);
