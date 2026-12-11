import {
  callAppointment,
  callDurationLabel,
  callOutcome,
  callReason,
  isSecretaryTodoOutcome,
  nationalCallerPhone,
  parseCallDetails,
  parseCallTurns,
  secretaryVoice,
  smsHref,
} from "@menao/core";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { CalendarDays, Check, MessageSquareText, Phone, RotateCcw } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { ExampleLock } from "@/components/examples";
import {
  FicheButton,
  FicheCard,
  FicheScreen,
  FicheSkeleton,
  FicheTag,
} from "@/components/pro/fiche-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { env } from "@/lib/env";
import { useExamplesActive } from "@/lib/examples";
import { formatDayLabel, formatTime, parisDateTime } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { loadSecretaryCall, markSecretaryCall } from "@/lib/secretary";
import { OUTCOME_TONES, callRequestSms } from "@/lib/secretary-calls";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const tc = fr.proSecretaryCalls;
const s = tc.sheet;
const { colors, font, spacing } = theme;
/** Avatars des voix, servis par le site (F-273). */
const SITE = new URL(env.siteUrl).origin;

/**
 * Fiche d'un appel de la secrétaire (F-276, ADR 0472, maquette « Fiche d'un appel »), comme sur le
 * site : qui a appelé (numéro complet, rappeler, SMS), ce que la secrétaire a compris, la suite à
 * donner et la conversation écrite. Pas d'audio.
 */
function SecretaryCallScreen() {
  const { id = "" } = useLocalSearchParams<{ id?: string }>();
  const load = useCallback(() => loadSecretaryCall(id), [id]);
  const [sheet, reload] = useFocusData(load, undefined, `secretaire-appel:${id}`);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const examples = useExamplesActive();

  if (sheet === undefined) return <FicheSkeleton />;
  if (sheet === null) {
    return (
      <FicheScreen onRefresh={reload}>
        <Notice tone="error">{s.notFound}</Notice>
      </FicheScreen>
    );
  }
  const { call } = sheet;
  const outcome = callOutcome(call);
  const appointment = callAppointment(call);
  const reason = callReason(call);
  const details = parseCallDetails(call.details);
  const turns = parseCallTurns(call.transcript);
  const voice = secretaryVoice(sheet.voice);
  const duration = callDurationLabel(call.duration_s);
  const todo = isSecretaryTodoOutcome(outcome);
  const done = call.done_at !== null;
  const request = todo ? callRequestSms(call, sheet.artisanId, sheet.company) : null;
  const rows: [string, string][] = [];
  if (details.metier) rows.push([s.details.metier, details.metier]);
  if (details.adresse) rows.push([s.details.adresse, details.adresse]);
  if (details.souhait) rows.push([s.details.souhait, details.souhait]);
  if (appointment) {
    rows.push([
      s.details.appointment,
      `${formatDayLabel(appointment)} · ${formatTime(appointment)}`,
    ]);
  }
  if (reason && call.summary) rows.push([s.details.message, `« ${reason} »`]);
  // Transfert d'urgence et SMS de la secrétaire (F-277, ADR 0473).
  const { relay } = sheet;
  if (relay.transfer) {
    const urgentSms = relay.transfer !== "abouti" && relay.urgentSms;
    rows.push([
      s.details.transfer,
      [s.relay.transfer[relay.transfer], urgentSms && s.relay.urgentSms[urgentSms]]
        .filter(Boolean)
        .join(" · "),
    ]);
  }
  if (relay.callerSms) rows.push([s.details.callerSms, s.relay.callerSms[relay.callerSms] ?? ""]);

  async function toggle() {
    haptic.select();
    setBusy(true);
    const ok = await markSecretaryCall(call.id, !done);
    await reload();
    setBusy(false);
    if (!ok) toast.info(fr.errors.generic);
  }

  const next = (Icon: typeof Phone, label: string, onPress: () => void) => (
    <Pressable
      role="button"
      aria-label={label}
      onPress={onPress}
      style={({ pressed }) => [styles.next, pressed && styles.pressed]}
    >
      <Icon size={18} color={colors.foreground} />
      <Text style={styles.nextText}>{label}</Text>
    </Pressable>
  );

  return (
    <FicheScreen
      title={s.title(formatTime(call.started_at))}
      right={<FicheTag text={tc.tags[outcome] ?? ""} tone={OUTCOME_TONES[outcome]} />}
      onRefresh={reload}
    >
      <FicheCard gap={3}>
        <Text role="heading" aria-level={1} style={styles.name}>
          {call.caller_name ?? tc.anonymous}
        </Text>
        <Text style={styles.soft}>
          {[
            call.city,
            `${formatDayLabel(call.started_at)} · ${formatTime(call.started_at)}`,
            duration ? s.duration(duration) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
        {call.caller_phone ? (
          <>
            <View style={styles.phoneRow}>
              <Text style={styles.phone}>{nationalCallerPhone(call.caller_phone)}</Text>
              {call.caller_phone_captured ? <FicheTag text={s.verified} tone="success" /> : null}
            </View>
            <ExampleLock locked={examples}>
              <View style={styles.buttons}>
                <FicheButton
                  label={tc.callBack}
                  icon={Phone}
                  tall
                  grow
                  onPress={() => void Linking.openURL(`tel:${call.caller_phone}`)}
                />
                <FicheButton
                  label={s.sms}
                  icon={MessageSquareText}
                  variant="secondary"
                  tall
                  grow
                  onPress={() => void Linking.openURL(smsHref(call.caller_phone ?? ""))}
                />
              </View>
            </ExampleLock>
          </>
        ) : (
          <Text style={styles.soft}>{s.noNumber}</Text>
        )}
      </FicheCard>

      <FicheCard gap={3}>
        <View style={styles.understoodHead}>
          <Image
            source={{ uri: `${SITE}${voice.avatar}` }}
            alt={voice.name}
            style={styles.avatar}
          />
          <Text role="heading" aria-level={2} style={styles.cardTitle}>
            {s.understood(voice.name)}
          </Text>
        </View>
        <Text style={styles.text}>{call.summary ?? (reason ? `« ${reason} »` : tc.noSummary)}</Text>
        {rows.length > 0 ? (
          <View style={styles.details}>
            {rows.map(([label, value]) => (
              <View key={label} style={styles.detail}>
                <Text style={styles.detailLabel}>{label}</Text>
                <Text style={styles.detailValue}>{value}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </FicheCard>

      {todo || done ? (
        <FicheCard gap={2.5}>
          <Text role="heading" aria-level={2} style={styles.cardTitle}>
            {s.next}
          </Text>
          <ExampleLock locked={examples}>
            <View style={styles.nextList}>
              {request
                ? next(MessageSquareText, s.createRequest, () => void Linking.openURL(request))
                : null}
              {next(CalendarDays, appointment ? s.seeAppointment : s.planAppointment, () =>
                router.push(
                  appointment
                    ? {
                        pathname: "/pro-agenda",
                        params: { semaine: parisDateTime(appointment).date },
                      }
                    : { pathname: "/pro-agenda" },
                ),
              )}
              <Pressable
                role="button"
                aria-label={done ? s.markTodo : s.markDone}
                disabled={busy}
                onPress={() => void toggle()}
                style={({ pressed }) => [styles.ghost, (pressed || busy) && styles.pressed]}
              >
                {done ? (
                  <RotateCcw size={16} color={colors.label} />
                ) : (
                  <Check size={16} color={colors.label} />
                )}
                <Text style={styles.ghostText}>{done ? s.markTodo : s.markDone}</Text>
              </Pressable>
            </View>
          </ExampleLock>
        </FicheCard>
      ) : null}

      <FicheCard gap={3}>
        <Pressable
          role="button"
          aria-expanded={open}
          onPress={() => setOpen((v) => !v)}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.toggle}>{open ? s.hideConversation : s.conversation}</Text>
        </Pressable>
        {open ? (
          turns.length === 0 ? (
            <Text style={styles.soft}>{s.noConversation}</Text>
          ) : (
            <View style={styles.turns}>
              {turns.map((turn, i) => (
                <Text
                  key={i}
                  style={[
                    styles.turn,
                    turn.role === "secretaire" ? styles.turnBot : styles.turnUser,
                  ]}
                >
                  {turn.text}
                </Text>
              ))}
            </View>
          )
        ) : null}
      </FicheCard>
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  name: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.foreground,
  },
  soft: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  phoneRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing(2) },
  phone: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  buttons: { flexDirection: "row", gap: spacing(2) },
  understoodHead: { flexDirection: "row", alignItems: "center", gap: spacing(2.5) },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors["primary-soft"] },
  cardTitle: { fontFamily: font.bold, fontSize: 17, color: colors.foreground },
  text: { fontFamily: font.regular, fontSize: 15, lineHeight: 23, color: colors.label },
  details: {
    gap: spacing(2),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing(3),
  },
  detail: { flexDirection: "row", justifyContent: "space-between", gap: spacing(4) },
  detailLabel: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  detailValue: {
    flexShrink: 1,
    fontFamily: font.bold,
    fontSize: 14,
    color: colors.foreground,
    textAlign: "right",
  },
  nextList: { gap: spacing(2.5) },
  next: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    minHeight: 50,
    paddingHorizontal: spacing(4),
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  nextText: { flex: 1, fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  ghost: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
  },
  ghostText: { fontFamily: font.semibold, fontSize: 14, color: colors.label },
  toggle: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  turns: { gap: spacing(2.5) },
  turn: {
    maxWidth: "85%",
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2),
    borderRadius: 14,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.foreground,
    overflow: "hidden",
  },
  turnBot: { alignSelf: "flex-start", backgroundColor: colors["primary-soft"] },
  turnUser: { alignSelf: "flex-end", backgroundColor: "#f3f4f6" },
  pressed: { opacity: 0.75 },
});

export default withTeamPermission("secretary", SecretaryCallScreen);
