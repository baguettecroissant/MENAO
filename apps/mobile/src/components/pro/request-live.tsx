import {
  frenchSpacing,
  shortTitle,
  APPOINTMENT_DURATION_MINUTES,
  PROPOSED_SLOTS_MAX,
  isExampleId,
  isNewRequest,
  proposedSlotsError,
} from "@menao/core";
import { Check, Euro, MapPin, NotebookPen, Send } from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomSheet } from "@/components/bottom-sheet";
import { ExampleBadge } from "@/components/examples";
import { PhotoViewer } from "@/components/photo-viewer";
import { FicheButton, FicheTag, capitalize } from "@/components/pro/fiche-kit";
import { DeadlineRing, Thumb } from "@/components/pro/live-kit";
import { slotWarningTexts } from "@/components/pro/slot-helpers";
import { TradeTools } from "@/components/trade-tools";
import { fr } from "@/i18n/fr";
import { formatAgo, formatDayAndTime, formatTime, parisDateTime } from "@/lib/format";
import { loadAppointmentAgenda, type AppointmentAgenda } from "@/lib/pro-agenda";
import { callRequestClient, proposeSlots, type InboxItem } from "@/lib/pro-requests";
import { Notice, celebrate } from "@/ui";
import { theme } from "@/ui/theme";

/**
 * Onglet Demandes « vivant » (lot 101, F-245, ADR 0443) : carte d'une demande à traiter (photo ou
 * outil du métier, budget, distance, anneau du délai), bandeau photo de la fiche, « L'essentiel »
 * en quatre cases et feuille « Proposez un passage » (accepter en un toucher, ADR 0222).
 */

const t = fr.proLiveRequests;
const tr = fr.proRequests;
const { colors, font, radius, spacing } = theme;

/** Demande à traiter, en carte : cerclée de rouge quand elle est urgente. */
export function LiveRequestCard({
  request: r,
  now,
  onPress,
  onPressIn,
}: {
  request: InboxItem;
  now: Date;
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
      <Thumb url={r.photoUrl} code={r.trade_code} seed={r.request_id} size={64} />
      <View style={styles.texts}>
        <View style={styles.tags}>
          {isExampleId(r.request_id) ? <ExampleBadge /> : null}
          {r.trade_label ? <FicheTag text={r.trade_label} tone="primary" /> : null}
          {r.urgence ? <FicheTag text={tr.urgent} tone="danger" dot /> : null}
          {fresh ? <FicheTag text={t.newTag} tone="success" dot /> : null}
        </View>
        <Text style={styles.title}>{frenchSpacing(title)}</Text>
        {place ? (
          <View style={styles.inline}>
            <MapPin size={14} color={colors["muted-foreground"]} />
            <Text style={styles.meta}>{place}</Text>
          </View>
        ) : null}
        {budget ? (
          <View style={styles.inline}>
            <Euro size={14} color={colors["muted-foreground"]} />
            <Text style={styles.meta}>{budget}</Text>
          </View>
        ) : null}
        {who ? <Text style={styles.small}>{who}</Text> : null}
      </View>
      <DeadlineRing createdAt={r.created_at} expiresAt={r.expires_at} size={50} />
    </Pressable>
  );
}

/**
 * Bandeau photo de la fiche d'une demande, sous la barre d'état : les photos se font glisser et
 * s'ouvrent en grand ; sans photo, les outils du métier. Pastilles et anneau du délai posés
 * sur la photo.
 */
export function RequestHero({
  photoUrls,
  tradeCode,
  seed,
  tags,
  deadline,
}: {
  photoUrls: string[];
  tradeCode: string | null;
  /** Identifiant de la demande : toujours les mêmes outils. */
  seed: string;
  tags: ReactNode;
  deadline: { createdAt: string; expiresAt: string } | null;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const [viewing, setViewing] = useState<number | null>(null);
  // Sans photo : bandeau plus court, le texte de la demande remonte.
  const height = (photoUrls.length > 0 ? 250 : 196) + insets.top;
  const frame = {
    // Le bandeau déborde des marges de la fiche et passe sous la barre d'état.
    marginTop: -(insets.top + spacing(1.5)),
    marginHorizontal: -spacing(4),
    width,
    height,
  };
  return (
    <View style={[styles.hero, frame]}>
      {photoUrls.length > 0 ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        >
          {photoUrls.map((url, i) => (
            <Pressable
              key={url}
              role="button"
              aria-label={t.photoOf(i + 1, photoUrls.length)}
              onPress={() => setViewing(i)}
            >
              <Image source={{ uri: url }} style={{ width, height }} resizeMode="cover" alt="" />
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <TradeTools trade={tradeCode} seed={seed} show="cover" style={StyleSheet.absoluteFill} />
      )}
      <View style={styles.heroBottom} pointerEvents="box-none">
        <View style={styles.heroTags}>
          {tags}
          {photoUrls.length > 0 ? (
            <View style={styles.heroPill}>
              <Text style={styles.heroPillText}>{t.photos(photoUrls.length)}</Text>
            </View>
          ) : null}
        </View>
        {deadline ? (
          <View style={styles.heroRing}>
            <DeadlineRing createdAt={deadline.createdAt} expiresAt={deadline.expiresAt} size={54} />
          </View>
        ) : null}
      </View>
      {photoUrls.length > 1 ? (
        <View style={styles.dots} aria-hidden>
          {photoUrls.map((url, i) => (
            <View key={url} style={[styles.dot, i === page && styles.dotOn]} />
          ))}
        </View>
      ) : null}
      <PhotoViewer photos={photoUrls} index={viewing} onClose={() => setViewing(null)} />
    </View>
  );
}

/** Pastille blanche posée sur la photo (« Urgent », état de la demande). */
export function HeroTag({ text, danger = false }: { text: string; danger?: boolean }) {
  return (
    <View style={styles.heroPill}>
      {danger ? <View style={styles.heroDot} /> : null}
      <Text style={[styles.heroPillText, danger && styles.danger]}>{text}</Text>
    </View>
  );
}

/** « L'essentiel » : le résumé déjà écrit par l'analyse de la demande. */
export function EssentialCard({ text }: { text: string }) {
  return (
    <View style={styles.essential}>
      <View style={styles.inline}>
        <NotebookPen size={15} color={colors["primary-strong"]} />
        <Text role="heading" style={styles.essentialTitle}>
          {t.essential}
        </Text>
      </View>
      <Text style={styles.essentialText}>{text}</Text>
    </View>
  );
}

/** Quatre cases (lieu, surface, budget, trajet) : seulement celles qui sont connues. */
export function InfoCells({ cells }: { cells: { label: string; value: string }[] }) {
  if (cells.length === 0) return null;
  return (
    <View style={styles.cells}>
      {cells.map((cell) => (
        <View key={cell.label} style={styles.cell}>
          <Text style={styles.cellLabel}>{cell.label}</Text>
          <Text style={styles.cellValue}>{cell.value}</Text>
        </View>
      ))}
    </View>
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
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing(3),
    padding: spacing(3.5),
    // Même rayon que le conteneur du glissement : le bouton bleu ne déborde pas aux coins.
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: "0 1px 3px rgba(17, 23, 40, 0.06)",
  },
  cardUrgent: { borderWidth: 1.5, borderColor: "#f3b4b8" },
  pressed: { opacity: 0.85 },
  texts: { flex: 1, minWidth: 0, gap: 5 },
  tags: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing(1.5) },
  title: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  inline: { flexDirection: "row", alignItems: "center", gap: spacing(1.5) },
  meta: {
    flexShrink: 1,
    fontFamily: font.regular,
    fontSize: 14,
    color: colors["muted-foreground"],
  },
  small: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  danger: { color: colors.danger },
  hero: { overflow: "hidden", backgroundColor: colors.border },
  heroBottom: {
    position: "absolute",
    left: spacing(4),
    right: spacing(4),
    bottom: spacing(3),
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: spacing(2),
  },
  heroTags: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: spacing(1.5) },
  heroPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    backgroundColor: colors.surface,
  },
  heroDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.danger },
  heroPillText: { fontFamily: font.semibold, fontSize: 12, color: colors.foreground },
  heroRing: {
    borderRadius: 999,
    padding: 3,
    backgroundColor: colors.surface,
    boxShadow: "0 4px 12px -4px rgba(17, 23, 40, 0.3)",
  },
  dots: {
    position: "absolute",
    top: spacing(3),
    alignSelf: "center",
    flexDirection: "row",
    gap: 5,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.55)" },
  dotOn: { backgroundColor: colors.surface },
  essential: {
    gap: spacing(1.5),
    borderRadius: radius.card,
    padding: spacing(4),
    backgroundColor: colors["primary-soft"],
  },
  essentialTitle: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  essentialText: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.foreground,
  },
  cells: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  cell: {
    flexGrow: 1,
    flexBasis: "45%",
    gap: 3,
    borderRadius: 12,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2.5),
    backgroundColor: colors.surface,
  },
  cellLabel: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  cellValue: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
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
