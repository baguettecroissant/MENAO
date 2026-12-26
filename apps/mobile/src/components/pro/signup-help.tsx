import {
  clockLabel,
  helpDay,
  helpDelay,
  helpExpired,
  helpSlotDays,
  visioCountdown,
  type GuideStepKey,
  type HelpCalendar,
  type HelpChannel,
  type HelpRequest,
} from "@menao/core";
import { messages, normalizePhone, type HelpState } from "@menao/validation";
import { useGlobalSearchParams, usePathname } from "expo-router";
import { Check, Phone, Video, type LucideIcon } from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { fr } from "@/i18n/fr";
import { siteLinks } from "@/lib/env";
import { formatPhone } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useSession } from "@/lib/session";
import {
  dropHelp,
  helpStepForScreen,
  loadHelp,
  requestCallback,
  sendHelp,
  type CallbackField,
} from "@/lib/signup-help";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Skeleton } from "@/ui";
import { theme } from "@/ui/theme";
import { FicheButton, capitalize } from "./fiche-kit";
import { CheckRow, ToolField } from "./tools-kit";

const t = fr.proSignupHelp;
const { colors, font, radius, spacing } = theme;

/**
 * « Besoin d'aide ? » (F-338, ADR 0521), en haut de chaque écran de l'inscription, comme sur le
 * site : l'artisan est appelé, ou aidé en visio, à l'étape où il en est. Rien une fois l'entreprise
 * vérifiée (le rôle change), ni pour un membre d'équipe.
 */
export function SignupHelpButton() {
  const { role } = useSession();
  return role === "artisan_en_attente" ? <AccountHelp /> : null;
}

/** Le même bouton, seul en haut à droite des écrans sans bouton de retour (dossier, charte). */
export function SignupHelpBar() {
  const { role } = useSession();
  if (role !== "artisan_en_attente") return null;
  return (
    <View style={styles.bar}>
      <AccountHelp />
    </View>
  );
}

function Pill({
  label,
  icon: Icon,
  planned = false,
  onPress,
}: {
  label: string;
  icon: LucideIcon;
  planned?: boolean;
  onPress: () => void;
}) {
  const color = planned ? colors.success : colors["primary-foreground"];
  return (
    <Pressable
      role="button"
      aria-label={label}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      hitSlop={6}
      style={({ pressed }) => [
        styles.pill,
        planned && styles.pillPlanned,
        pressed && styles.pressed,
      ]}
    >
      <Icon size={16} color={color} strokeWidth={2.3} />
      <Text style={[styles.pillText, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function pill(request: HelpRequest | null, now: Date) {
  if (!request) return { label: t.button, icon: Phone, planned: false };
  if (request.missed || helpExpired(request, now))
    return { label: t.retry, icon: Phone, planned: false };
  if (!request.at) return { label: t.planned, icon: Check, planned: true };
  const visio = request.channel === "visio";
  return {
    label: t.short(visio ? t.visio : t.call, helpDay(request.at, now), clockLabel(request.at)),
    icon: visio ? Video : Check,
    planned: true,
  };
}

/** « Aujourd'hui avant 18 h, au 06 12 34 56 78. » */
function whenText(request: HelpRequest, calendar: HelpCalendar, now: Date): string {
  const delay = helpDelay(calendar, now);
  const when = request.at
    ? t.done.at(capitalize(helpDay(request.at, now)), clockLabel(request.at))
    : delay?.kind === "today"
      ? t.done.before(delay.until)
      : delay
        ? t.done.from(capitalize(delay.tomorrow ? "demain" : delay.weekday), delay.from)
        : t.done.soon;
  const number =
    request.channel === "telephone" && request.phone
      ? t.done.phone(formatPhone(request.phone))
      : "";
  return `${when}${number}.`;
}

function AccountHelp() {
  const pathname = usePathname();
  const params = useGlobalSearchParams<{ type?: string; aide?: string }>();
  const step = helpStepForScreen(pathname, params.type);
  const [loaded, reload] = useFocusData(loadHelp);
  // État renvoyé par une action, plus récent que celui de l'ouverture de l'écran.
  const [answer, setAnswer] = useState<{ base: typeof loaded; state: HelpState } | null>(null);
  const state = answer && answer.base === loaded ? answer.state : (loaded ?? null);
  const [now, setNow] = useState(() => new Date());
  // Ouverte depuis une notification (« Nous avons essayé de vous appeler »).
  const [view, setView] = useState<"closed" | "form" | "done">(
    params.aide === "ouvrir" ? "form" : "closed",
  );
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const request = state?.request ?? null;
  const live = visioCountdown(request, now) !== null ? (request?.meetUrl ?? null) : null;
  const { label, icon, planned } = pill(request, now);
  const close = () => setView("closed");
  const update = (next: HelpState) => setAnswer({ base: loaded, state: next });
  const delay = state ? helpDelay(state.calendar, now) : null;
  const lead = request?.missed
    ? t.leadMissed
    : delay?.kind === "next"
      ? t.leadClosed(delay.tomorrow ? "demain" : delay.weekday)
      : step
        ? t.lead
        : t.leadGeneral;

  return (
    <>
      <Pill
        label={label}
        icon={icon}
        planned={planned}
        onPress={() => {
          const at = new Date();
          setNow(at);
          if (loaded === null) void reload();
          setView(request && !request.missed && !helpExpired(request, at) ? "done" : "form");
        }}
      />
      <HelpSheet visible={view === "form"} title={t.title} lead={lead} onClose={close}>
        {state ? (
          <HelpForm
            state={state}
            step={step}
            now={now}
            onDone={(next) => {
              update(next);
              setNow(new Date());
              setView(next.request ? "done" : "closed");
            }}
          />
        ) : loaded === null ? (
          <Notice tone="info">{t.unavailable}</Notice>
        ) : (
          <Skeleton height={120} />
        )}
      </HelpSheet>
      <HelpSheet visible={view === "done" && request !== null} onClose={close}>
        {request && state ? (
          <>
            <Done
              title={request.channel === "visio" ? t.done.visio : t.done.call}
              text={`${whenText(request, state.calendar, now)} ${
                request.channel === "visio" ? t.done.visioRest : t.done.rest
              }`}
            />
            {live ? (
              <FicheButton
                tall
                icon={Video}
                label={t.join}
                onPress={() => void Linking.openURL(live)}
              />
            ) : null}
            <FicheButton
              tall
              variant={live ? "secondary" : "primary"}
              label={t.done.continue}
              onPress={close}
            />
            <TextButton label={t.done.change} onPress={() => setView("form")} />
          </>
        ) : null}
      </HelpSheet>
    </>
  );
}

/** Avant la création du compte : le même bouton, l'artisan laisse ses coordonnées. */
export function GuestHelpButton() {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [values, setValues] = useState({ first_name: "", phone: "", email: "" });
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<CallbackField, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const set = (field: keyof typeof values) => (text: string) =>
    setValues((current) => ({ ...current, [field]: text }));
  const close = () => setOpen(false);

  async function submit() {
    setPending(true);
    const result = await requestCallback({ ...values, consent });
    setPending(false);
    setErrors(result.errors ?? {});
    setFailure(result.failure ?? null);
    if (!result.errors && !result.failure) setSent(true);
  }

  return (
    <>
      <Pill label={t.button} icon={Phone} onPress={() => setOpen(true)} />
      <HelpSheet
        visible={open}
        title={sent ? undefined : t.title}
        lead={sent ? undefined : t.guest.lead}
        onClose={close}
      >
        {sent ? (
          <>
            <Done title={t.done.call} text={t.guest.sent} />
            <FicheButton tall label={t.done.continue} onPress={close} />
          </>
        ) : (
          <>
            <ToolField
              label={t.guest.firstName}
              value={values.first_name}
              onChangeText={set("first_name")}
              autoComplete="given-name"
              maxLength={60}
              error={errors.first_name}
            />
            <ToolField
              label={t.guest.phone}
              value={values.phone}
              onChangeText={set("phone")}
              autoComplete="tel"
              keyboardType="phone-pad"
              error={errors.phone}
            />
            <ToolField
              label={t.guest.email}
              value={values.email}
              onChangeText={set("email")}
              autoComplete="email"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              error={errors.email}
            />
            <CheckRow
              label={t.guest.consent}
              checked={consent}
              onChange={setConsent}
              error={errors.consent}
            />
            <TextButton
              label={t.guest.privacy}
              onPress={() => void Linking.openURL(siteLinks.proPrivacy)}
            />
            {failure ? <Notice tone="error">{failure}</Notice> : null}
            <FicheButton
              tall
              icon={Phone}
              label={t.submit}
              loading={pending}
              onPress={() => void submit()}
            />
          </>
        )}
      </HelpSheet>
    </>
  );
}

function HelpSheet({
  visible,
  title,
  lead,
  onClose,
  children,
}: {
  visible: boolean;
  title?: string;
  lead?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { height } = useWindowDimensions();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title ?? ""} closeLabel={t.close}>
      <ScrollView
        style={{ maxHeight: height * 0.74 }}
        contentContainerStyle={styles.sheet}
        keyboardShouldPersistTaps="handled"
      >
        {lead ? <Text style={styles.lead}>{lead}</Text> : null}
        {children}
      </ScrollView>
    </BottomSheet>
  );
}

function Done({ title, text }: { title: string; text: string }) {
  return (
    <View role="status" style={styles.done}>
      <View style={styles.doneIcon}>
        <Check size={30} color={colors.success} strokeWidth={3} />
      </View>
      <Text role="heading" style={styles.doneTitle}>
        {title}
      </Text>
      <Text style={styles.doneText}>{text}</Text>
    </View>
  );
}

function TextButton({
  label,
  onPress,
  danger = false,
}: {
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable role="button" onPress={onPress} hitSlop={8} style={styles.textButton}>
      <Text style={[styles.textButtonLabel, danger && { color: colors.danger }]}>{label}</Text>
    </Pressable>
  );
}

/** Choix en puces, trois par rangée : jours et heures (maquette du lot 126). */
function Chips({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: string; label: string }[];
  value: string | null;
  onChange: (value: string) => void;
}) {
  return (
    <View style={styles.block}>
      <Text style={styles.label}>{label}</Text>
      <View role="radiogroup" aria-label={label} style={styles.chips}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              role="radio"
              aria-checked={selected}
              onPress={() => {
                haptic.select();
                onChange(option.value);
              }}
              style={[styles.chip, selected && styles.chipOn]}
            >
              <Text
                style={[styles.chipText, selected && styles.chipTextOn]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function HelpForm({
  state,
  step,
  now,
  onDone,
}: {
  state: HelpState;
  step: GuideStepKey | null;
  now: Date;
  onDone: (state: HelpState) => void;
}) {
  const current = state.request;
  const [channel, setChannel] = useState<HelpChannel>(
    current?.channel === "visio" && state.visio ? "visio" : "telephone",
  );
  // Appel manqué : l'artisan choisit une heure, « dès que possible » vient d'échouer.
  const [timed, setTimed] = useState(current ? current.missed || current.at !== null : false);
  const [day, setDay] = useState<string | null>(null);
  const [at, setAt] = useState<string | null>(current?.missed ? null : (current?.at ?? null));
  const known = current?.phone ?? state.phone;
  const [phone, setPhone] = useState(known ? formatPhone(known) : "");
  const [errors, setErrors] = useState<{ phone?: string; time?: string; form?: string }>({});
  const [pending, setPending] = useState(false);

  const visio = channel === "visio";
  const delay = helpDelay(state.calendar, now);
  const days = helpSlotDays(visio ? state.calendar.visioSlots : state.calendar.slots, now);
  const chosenDay =
    days.find((d) => d.day === day) ??
    days.find((d) => d.slots.some((s) => s.at === at)) ??
    days[0] ??
    null;
  const pick = visio || timed;
  const chosen = pick ? (chosenDay?.slots.find((s) => s.at === at)?.at ?? null) : null;
  const next = delay?.kind === "next" ? delay : null;
  const asap = {
    title: !next
      ? t.asap
      : next.tomorrow
        ? t.nextTomorrow[next.morning ? "morning" : "afternoon"]
        : capitalize(next.weekday),
    hint:
      delay?.kind === "today"
        ? t.asapToday(delay.until)
        : next
          ? t.nextFrom(capitalize(next.weekday), next.from)
          : null,
  };
  const submitLabel = visio
    ? t.submitVisio
    : next && !timed
      ? t.submitDay(next.tomorrow ? "demain" : next.weekday)
      : t.submit;

  async function submit() {
    const e164 = normalizePhone(phone);
    const found: typeof errors = {};
    if (!visio && !e164) found.phone = messages.callbackPhone;
    if (pick && !chosen) found.time = t.missingTime;
    setErrors(found);
    if (found.phone || found.time) return;
    setPending(true);
    const result = await sendHelp({ channel, step, phone: e164, at: chosen });
    setPending(false);
    if ("error" in result) setErrors({ form: result.error });
    else onDone(result.state);
  }

  async function cancel() {
    setPending(true);
    const result = await dropHelp();
    setPending(false);
    if ("error" in result) setErrors({ form: result.error });
    else onDone(result.state);
  }

  return (
    <>
      {state.visio ? (
        <View role="radiogroup" aria-label={t.channel} style={styles.channels}>
          {(["telephone", "visio"] as const).map((value) => {
            const Icon = value === "visio" ? Video : Phone;
            const selected = channel === value;
            return (
              <Pressable
                key={value}
                role="radio"
                aria-checked={selected}
                onPress={() => {
                  haptic.select();
                  setChannel(value);
                  setDay(null);
                  setAt(null);
                  setErrors({});
                }}
                style={[styles.channel, selected && styles.selected]}
              >
                <Icon size={22} color={selected ? colors["primary-strong"] : colors.foreground} />
                <Text style={styles.channelText}>{t.channels[value]}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {visio ? null : (
        <View style={styles.block}>
          <Text style={styles.label}>{t.when}</Text>
          <View role="radiogroup" aria-label={t.when} style={styles.choices}>
            {[
              { timed: false, ...asap },
              { timed: true, title: t.pickTime, hint: null },
            ].map((option) => {
              const selected = timed === option.timed;
              return (
                <Pressable
                  key={option.title}
                  role="radio"
                  aria-checked={selected}
                  onPress={() => {
                    haptic.select();
                    setTimed(option.timed);
                    setErrors({});
                  }}
                  style={[styles.choice, selected && styles.selected]}
                >
                  <View style={[styles.radio, selected && styles.radioOn]} />
                  <View style={styles.choiceBody}>
                    <Text style={styles.choiceTitle}>{option.title}</Text>
                    {option.hint ? <Text style={styles.choiceHint}>{option.hint}</Text> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
      {pick && days.length > 0 ? (
        <Chips
          label={t.day}
          options={days.map((d) => ({ value: d.day, label: d.label }))}
          value={chosenDay?.day ?? null}
          onChange={(value) => {
            setDay(value);
            setAt(null);
          }}
        />
      ) : null}
      {pick && chosenDay ? (
        <Chips
          label={t.time}
          options={chosenDay.slots.map((s) => ({ value: s.at, label: s.label }))}
          value={at}
          onChange={(value) => {
            setAt(value);
            setErrors((e) => ({ ...e, time: undefined }));
          }}
        />
      ) : null}
      {errors.time ? <Text style={styles.error}>{errors.time}</Text> : null}
      {visio && days.length === 0 ? <Notice tone="info">{t.noVisioSlot}</Notice> : null}
      {visio ? null : (
        <ToolField
          label={t.phone}
          value={phone}
          onChangeText={setPhone}
          autoComplete="tel"
          keyboardType="phone-pad"
          error={errors.phone}
        />
      )}
      {visio && days.length > 0 ? <Text style={styles.lead}>{t.visioHint}</Text> : null}
      {errors.form ? <Notice tone="error">{errors.form}</Notice> : null}
      <FicheButton
        tall
        icon={visio ? Video : Phone}
        label={submitLabel}
        loading={pending}
        disabled={visio && days.length === 0}
        onPress={() => void submit()}
      />
      {current ? <TextButton danger label={t.cancelRequest} onPress={() => void cancel()} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", justifyContent: "flex-end" },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 40,
    paddingHorizontal: 15,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  pillPlanned: { backgroundColor: colors["success-soft"] },
  pillText: { fontFamily: font.semibold, fontSize: 14 },
  pressed: { opacity: 0.85 },
  sheet: { gap: spacing(4), paddingBottom: spacing(2) },
  lead: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  block: { gap: spacing(2) },
  label: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  channels: { flexDirection: "row", gap: spacing(2.5) },
  channel: {
    flex: 1,
    height: 78,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  channelText: { fontFamily: font.bold, fontSize: 14.5, color: colors.foreground },
  selected: { borderColor: colors.primary, backgroundColor: colors["primary-softer"] },
  choices: { gap: spacing(2) },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  choiceBody: { flex: 1 },
  choiceTitle: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  choiceHint: { fontFamily: font.regular, fontSize: 13.5, color: colors.label },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  radioOn: { borderWidth: 7, borderColor: colors.primary },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  chip: {
    flexBasis: "30%",
    flexGrow: 1,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipOn: { borderColor: colors.foreground, backgroundColor: colors.foreground },
  chipText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  chipTextOn: { color: colors["primary-foreground"] },
  error: { fontFamily: font.medium, fontSize: 14, color: colors.danger },
  textButton: {
    alignSelf: "center",
    minHeight: theme.touchTarget,
    justifyContent: "center",
    paddingHorizontal: spacing(3),
  },
  textButtonLabel: { fontFamily: font.semibold, fontSize: 14.5, color: colors["primary-strong"] },
  done: { alignItems: "center", gap: spacing(3), paddingTop: spacing(1) },
  doneIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["success-soft"],
  },
  doneTitle: {
    textAlign: "center",
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 29,
    letterSpacing: -0.6,
    color: colors.foreground,
  },
  doneText: {
    textAlign: "center",
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.label,
  },
});
