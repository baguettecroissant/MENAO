import {
  frenchSpacing,
  shortTitle,
  APPOINTMENT_DURATION_MINUTES,
  PROPOSED_SLOTS_MAX,
  RESPONSE_URGENT_HOURS,
  isExampleId,
  isNewRequest,
  proposedSlotsError,
  responseWindow,
} from "@menao/core";
import { Check, Euro, MapPin, Send } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { ExampleBadge } from "@/components/examples";
import { FicheButton, FicheTag, capitalize } from "@/components/pro/fiche-kit";
import { DeadlineRing, Thumb } from "@/components/pro/live-kit";
import { slotWarningTexts } from "@/components/pro/slot-helpers";
import { fr } from "@/i18n/fr";
import { formatAgo, formatDayAndTime, formatTime, parisDateTime } from "@/lib/format";
import { loadAppointmentAgenda, type AppointmentAgenda } from "@/lib/pro-agenda";
import { callRequestClient, proposeSlots, type InboxItem } from "@/lib/pro-requests";
import { Notice, celebrate } from "@/ui";
import { theme } from "@/ui/theme";

/**
 * Onglet Demandes (F-245, ADR 0443 ; F-455, ADR 0616) : carte d'une demande à traiter et feuille
 * « Proposez un passage » (accepter en un toucher, ADR 0222).
 */

const t = fr.proLiveRequests;
const tr = fr.proRequests;
const { colors, font, radius, spacing } = theme;

/**
 * Demande à traiter, en grande carte comme sur le site (F-455) : photo ou outils du métier, lieu,
 * budget, délai de réponse et « Voir la demande », en bouton plein sur la plus pressée seulement.
 */
export function LiveRequestCard({
  request: r,
  now,
  first,
  onPress,
  onPressIn,
}: {
  request: InboxItem;
  now: Date;
  /** La plus pressée : son bouton est le seul plein de l'écran. */
  first: boolean;
  onPress: () => void;
  onPressIn?: () => void;
}) {
  const title = (r.summary && shortTitle(r.summary)) || r.trade_label || tr.detailTitle;
  const fresh = !r.urgence && isNewRequest(r.created_at, now);
  const km = r.distance_km;
  const place = [
    r.ville_nom || r.code_postal,
    km !== null && km !== undefined ? t.distance(km) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const budget = r.budget ? fr.budgets[r.budget] : null;
  const who = [r.client_first_name, formatAgo(r.created_at, now)].filter(Boolean).join(" · ");
  const { hours } = responseWindow(r.created_at, r.expires_at, now);
  return (
    <Pressable
      role="link"
      aria-label={[
        r.urgence ? tr.urgent : fresh ? t.newTag : null,
        r.trade_label,
        title,
        place,
        budget ? t.budgetLabel(budget) : null,
        who,
        fr.proLive.hoursLeftLabel(hours),
      ]
        .filter(Boolean)
        .join(", ")}
      onPressIn={onPressIn}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        r.urgence && styles.cardUrgent,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.cardTop}>
        <Thumb url={r.photoUrl} code={r.trade_code} seed={r.request_id} size={80} radius={16} />
        <View style={styles.texts}>
          <View style={styles.tags}>
            {isExampleId(r.request_id) ? <ExampleBadge /> : null}
            {r.trade_label ? <FicheTag text={r.trade_label} tone="neutral" /> : null}
            {r.urgence ? <FicheTag text={tr.urgent} tone="danger" dot /> : null}
            {fresh ? <FicheTag text={t.newTag} tone="success" dot /> : null}
          </View>
          <Text style={styles.title}>{frenchSpacing(title)}</Text>
          <View style={styles.facts}>
            {place ? (
              <View style={styles.inline}>
                <MapPin size={14} color={colors.label} />
                <Text style={styles.meta}>{place}</Text>
              </View>
            ) : null}
            {budget ? (
              <View style={styles.inline}>
                <Euro size={14} color={colors.label} />
                <Text style={styles.meta}>{budget}</Text>
              </View>
            ) : null}
          </View>
          {who ? <Text style={styles.small}>{who}</Text> : null}
        </View>
      </View>
      <View style={styles.cardBottom}>
        <View style={styles.delay}>
          <DeadlineRing createdAt={r.created_at} expiresAt={r.expires_at} size={46} />
          <Text style={[styles.delayText, hours <= RESPONSE_URGENT_HOURS && styles.danger]}>
            {t.toAnswer}
          </Text>
        </View>
        <View style={[styles.see, first && styles.seeFirst]}>
          <Text style={[styles.seeText, first && styles.seeTextFirst]}>{t.see}</Text>
        </View>
      </View>
    </Pressable>
  );
}

/**
 * « Proposez un passage » (accepter en un toucher, ADR 0222) : les créneaux libres de l'agenda, les
 * premiers cochés ; le client en choisit un, ce qui fixe le rendez-vous. Pas assez de créneaux
 * libres : fixer directement une date.
 */
export function ProposeSlotsSheet({
  visible,
  requestId,
  client,
  phone,
  onClose,
  onDone,
  onFixDate,
}: {
  visible: boolean;
  requestId: string;
  client: string | null;
  phone: string | null;
  onClose: () => void;
  onDone: () => void;
  onFixDate: () => void;
}) {
  // Agenda relu à chaque ouverture de la feuille ; choix et erreur remis à zéro à la fermeture.
  const [loaded, setLoaded] = useState<{ agenda: AppointmentAgenda | null } | null>(null);
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (!visible) return;
    let active = true;
    void loadAppointmentAgenda().then((a) => {
      if (active) setLoaded({ agenda: a });
    });
    return () => {
      active = false;
    };
  }, [visible]);
  function reset() {
    setLoaded(null);
    setChosen(null);
    setFailure(null);
  }
  function close() {
    reset();
    onClose();
  }
  function fixDate() {
    reset();
    onFixDate();
  }
  const agenda = loaded ? loaded.agenda : undefined;
  const ap = fr.proAppointment;
  const suggestions = agenda?.suggestions ?? [];
  // Les premiers créneaux cochés tant que l'artisan n'a rien changé.
  const selected = chosen ?? suggestions.slice(0, PROPOSED_SLOTS_MAX);

  function toggle(iso: string) {
    setChosen(
      selected.includes(iso)
        ? selected.filter((v) => v !== iso)
        : selected.length < PROPOSED_SLOTS_MAX
          ? [...selected, iso]
          : selected,
    );
  }

  async function submit() {
    const invalid = proposedSlotsError(
      selected.map((iso) => new Date(iso)),
      new Date(),
    );
    if (invalid) return setFailure(ap.proposeErrors[invalid]);
    setFailure(null);
    setPending(true);
    const result = await proposeSlots(requestId, selected);
    setPending(false);
    if (result) return setFailure(result.error);
    celebrate(fr.moments.slotsProposed);
    reset();
    onDone();
  }

  return (
    <BottomSheet visible={visible} onClose={close} title={t.sheet.title} closeLabel={t.sheet.close}>
      <Text style={styles.sheetLead}>{t.sheet.lead(client)}</Text>
      {agenda && suggestions.length < 2 ? (
        <Text style={styles.sheetLead}>{ap.proposeNone}</Text>
      ) : null}
      {suggestions.length >= 2 ? (
        <ScrollView style={styles.slotList} contentContainerStyle={styles.slots}>
          {suggestions.map((iso) => {
            const values = parisDateTime(iso);
            const on = selected.includes(iso);
            const disabled = !on && selected.length >= PROPOSED_SLOTS_MAX;
            const warning = agenda
              ? slotWarningTexts(values.date, values.time, agenda)[0]
              : undefined;
            const day = capitalize(formatDayAndTime(iso).day);
            const end = new Date(
              Date.parse(iso) + APPOINTMENT_DURATION_MINUTES * 60_000,
            ).toISOString();
            const range = t.sheet.range(formatTime(iso), formatTime(end));
            return (
              <Pressable
                key={iso}
                role="checkbox"
                aria-checked={on}
                aria-disabled={disabled}
                aria-label={t.sheet.slotLabel(day, range, on)}
                disabled={disabled}
                onPress={() => toggle(iso)}
                style={({ pressed }) => [
                  styles.slot,
                  on && styles.slotOn,
                  (disabled || warning) && !on && styles.slotMuted,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.flex}>
                  <Text style={styles.slotDay}>{day}</Text>
                  <Text style={styles.slotRange}>{range}</Text>
                  {warning ? <Text style={styles.slotWarning}>{warning}</Text> : null}
                </View>
                {on ? <Check size={20} color={colors["primary-strong"]} strokeWidth={2.6} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      {failure ? <Notice tone="error">{failure}</Notice> : null}
      {suggestions.length >= 2 ? (
        <>
          <Text style={styles.count}>{ap.proposeCount(selected.length)}</Text>
          <FicheButton
            label={t.sheet.submit(selected.length, client)}
            icon={Send}
            tall
            loading={pending}
            disabled={selected.length < 2}
            onPress={submit}
          />
        </>
      ) : agenda !== undefined ? (
        <FicheButton label={tr.fixAppointment} tall onPress={fixDate} />
      ) : null}
      <View style={styles.sheetLinks}>
        {suggestions.length >= 2 ? (
          <Pressable role="link" hitSlop={6} onPress={fixDate}>
            <Text style={styles.link}>{t.sheet.otherDate}</Text>
          </Pressable>
        ) : null}
        {phone ? (
          <Pressable
            role="link"
            hitSlop={6}
            // Appel tracé comme essai de contact (ADR 0501).
            onPress={() => callRequestClient(requestId, phone)}
          >
            <Text style={styles.link}>{t.sheet.call(client)}</Text>
          </Pressable>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing(3.5),
    padding: spacing(4),
    // Même rayon que le conteneur du glissement : le bouton bleu ne déborde pas aux coins.
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardUrgent: { borderWidth: 2, borderColor: "rgba(192, 57, 43, 0.25)" },
  pressed: { opacity: 0.85 },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3.5) },
  texts: { flex: 1, minWidth: 0, gap: 4 },
  tags: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing(1.5) },
  title: {
    fontFamily: font.display,
    fontSize: 19,
    lineHeight: 24,
    letterSpacing: -0.35,
    color: colors.foreground,
  },
  facts: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing(3), rowGap: 2 },
  inline: { flexDirection: "row", alignItems: "center", gap: 4 },
  meta: { flexShrink: 1, fontFamily: font.regular, fontSize: 15, color: colors.label },
  small: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  cardBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(3),
  },
  delay: { flexShrink: 1, flexDirection: "row", alignItems: "center", gap: spacing(2.5) },
  delayText: {
    flexShrink: 1,
    maxWidth: 110,
    fontFamily: font.semibold,
    fontSize: 14,
    lineHeight: 18,
    color: colors.label,
  },
  danger: { color: colors.danger },
  see: {
    minHeight: 44,
    justifyContent: "center",
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(5),
  },
  seeFirst: { borderColor: colors.primary, backgroundColor: colors.primary },
  seeText: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  seeTextFirst: { color: colors.surface },
  sheetLead: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  slotList: { maxHeight: 340 },
  slots: { gap: spacing(2) },
  slot: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3),
  },
  slotOn: {
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors["primary-softer"],
  },
  slotMuted: { backgroundColor: colors.background },
  flex: { flex: 1, gap: 2 },
  slotDay: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  slotRange: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  slotWarning: { fontFamily: font.regular, fontSize: 12, color: colors.warning },
  count: {
    fontFamily: font.regular,
    fontSize: 13,
    color: colors["muted-foreground"],
    textAlign: "center",
  },
  sheetLinks: { alignItems: "center", gap: spacing(2) },
  link: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
});
