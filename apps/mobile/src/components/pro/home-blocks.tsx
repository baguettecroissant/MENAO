import { levelProgress, monthAgainstPrevious, readyWaiting, type TodoItem } from "@menao/core";
import { router, type Href } from "expo-router";
import { Award, Camera, ChevronRight, FileWarning } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ReadyBand, ReadyMark } from "@/components/pro/agent/ready-band";
import { DeadlineRing, STAGE_TONES, Thumb, deadlineText } from "@/components/pro/live-kit";
import { FoldGroup, FoldRow } from "@/components/pro/fold";
import { usePhotoNudge } from "@/components/pro/photo-nudge";
import { AllDone, line, LineObject, type TodoLine } from "@/components/pro/todo-list";
import { DayLeaf } from "@/components/real-object";
import { fr } from "@/i18n/fr";
import { useAssistant } from "@/lib/assistant";
import { openBoard } from "@/lib/board-route";
import {
  formatCents,
  formatCentsWhole,
  formatDayMonth,
  formatDayMonthAbbr,
  formatMonthName,
  formatTime,
  isParisToday,
} from "@/lib/format";
import type { GradeView } from "@/lib/grade";
import { useReadyPile } from "@/lib/calls";
import { useBoard } from "@/lib/preparations";
import type { Dashboard, DayItem, DayWork } from "@/lib/pro-dashboard";
import { Tappable, useCountUp } from "@/ui";
import { theme } from "@/ui/theme";

/**
 * Blocs de l'accueil de l'artisan, les mêmes que sur le site au téléphone (F-455, ADR 0616) : ce
 * qu'il y a à faire, la journée, le mois, puis le reste en lignes.
 */

const t = fr.proLiveHome;
const { colors, font, radius, spacing } = theme;

/** Au-delà, « Tout voir » déplie la suite. */
const TODO_SHOWN = 4;

const Chevron = () => <ChevronRight size={20} color={colors["subtle-foreground"]} />;

function CardHead({ title, count, right }: { title: string; count?: number; right?: ReactNode }) {
  return (
    <View style={styles.head}>
      <Text role="heading" style={styles.headTitle}>
        {title}
      </Text>
      {count === undefined ? null : (
        <View style={styles.count} aria-hidden>
          <Text allowFontScaling={false} style={styles.countText}>
            {count}
          </Text>
        </View>
      )}
      <View style={styles.flex} />
      {right}
    </View>
  );
}

function QuietLink({
  label,
  onPress,
  expanded,
}: {
  label: string;
  onPress: () => void;
  expanded?: boolean;
}) {
  return (
    <Pressable
      role={expanded === undefined ? "link" : "button"}
      aria-expanded={expanded}
      hitSlop={12}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Text style={styles.quiet}>{label}</Text>
    </Pressable>
  );
}

/**
 * « À faire maintenant » : la plus pressée en grand avec son bouton, les autres en lignes. Un seul
 * bouton bleu sur l'écran. Les appels pris par la secrétaire et pas encore traités y sont aussi
 * (ADR 0362), en tête s'il y a une urgence.
 */
export function TodoCard({
  items,
  facts,
  clients,
  calls,
}: {
  items: TodoItem[];
  facts: Dashboard["facts"];
  clients: Dashboard["clients"];
  calls: { count: number; urgent: number } | null;
}) {
  const { name } = useAssistant();
  const [all, setAll] = useState(false);
  // Ce que l'assistante a déjà préparé (F-483) : la bande au-dessus de la liste.
  const ready = useBoard()?.pretes ?? [];
  // Et ce que son dernier appel laisse à valider (F-510).
  const prepared = ready.length + readyWaiting(useReadyPile()).length;
  const preparedFor = (item: TodoItem) => {
    const p = ready.find((r) =>
      item.kind === "demande"
        ? r.demande === item.id
        : "chantierId" in item && !!r.chantier && r.chantier === item.chantierId,
    );
    return p && fr.proAgent.board.rowReady[p.geste];
  };
  const lines: (TodoLine & {
    ring?: Dashboard["facts"][string];
    prepared?: string | undefined;
  })[] = items.map((item) => {
    const l = { ...line(item), prepared: preparedFor(item) };
    if (item.kind === "demande") {
      const fact = facts[item.id];
      return fact ? { ...l, detail: fact.detail, ring: fact } : l;
    }
    if (item.kind === "devis") return { ...l, detail: clients[item.chantierId] ?? l.detail };
    return l;
  });
  if (calls && calls.count > 0) {
    lines.splice(calls.urgent > 0 ? 0 : Math.min(1, lines.length), 0, {
      key: "appels",
      object: "combine",
      title: fr.proSecretary.alert.title(calls.count),
      detail: fr.proSecretary.alert.text(name, calls.urgent),
      action: t.todoButtons.appels,
      href: "/pro-secretaire",
    });
  }
  const band =
    prepared > 0 ? <ReadyBand count={prepared} onPress={() => openBoard("pile")} /> : null;
  if (lines.length === 0) return band ? <View style={styles.card}>{band}</View> : <AllDone />;
  return (
    <View style={styles.card}>
      <CardHead
        title={fr.proDashboard.todoTitle}
        count={lines.length}
        right={
          lines.length > TODO_SHOWN ? (
            <QuietLink
              label={all ? t.seeLess : band ? t.seeWhole : t.seeAll}
              expanded={all}
              onPress={() => setAll(!all)}
            />
          ) : null
        }
      />
      {band}
      {(all ? lines : lines.slice(0, TODO_SHOWN)).map((l, index) => {
        const label = [
          l.title,
          l.subject,
          l.detail,
          // L'anneau du délai est dans le bouton : son libellé se lit avec celui de la ligne.
          l.ring && deadlineText(l.ring.createdAt, l.ring.expiresAt),
          l.prepared,
        ]
          .filter(Boolean)
          .join(", ");
        const ring = l.ring ? (
          <DeadlineRing
            createdAt={l.ring.createdAt}
            expiresAt={l.ring.expiresAt}
            size={index === 0 ? 54 : 46}
          />
        ) : null;
        // Le genre au-dessus, la chose à faire en gras : « Devis à envoyer », « Cuisine : évier ».
        if (index === 0) {
          return (
            <Tappable
              key={l.key}
              role="link"
              aria-label={`${label}, ${l.action}`}
              onPress={() => router.push(l.href)}
              scaleTo={0.985}
              style={styles.lead}
            >
              <View style={styles.leadRow}>
                <View style={styles.leadObject}>
                  <LineObject line={l} size={58} />
                </View>
                <View style={styles.texts}>
                  {l.subject ? <Text style={styles.leadKind}>{l.title}</Text> : null}
                  <Text style={styles.leadTitle} numberOfLines={3}>
                    {l.subject ?? l.title}
                  </Text>
                  {l.detail ? <Text style={styles.detail}>{l.detail}</Text> : null}
                  {l.prepared ? <ReadyMark label={l.prepared} /> : null}
                </View>
                {ring}
              </View>
              <View style={styles.leadButton}>
                <Text style={styles.leadButtonText}>{l.action}</Text>
              </View>
            </Tappable>
          );
        }
        return (
          <Tappable
            key={l.key}
            role="link"
            aria-label={label}
            onPress={() => router.push(l.href)}
            scaleTo={0.985}
            style={styles.row}
          >
            <View style={styles.rowObject}>
              <LineObject line={l} size={46} />
            </View>
            <View style={styles.texts}>
              {l.subject ? <Text style={styles.small}>{l.title}</Text> : null}
              <Text style={styles.rowTitle} numberOfLines={2}>
                {l.subject ?? l.title}
              </Text>
              {/* Une ligne de travaux dit déjà l'essentiel : le détail reste pour les autres. */}
              {l.detail && !l.subject ? (
                <Text style={styles.small} numberOfLines={2}>
                  {l.detail}
                </Text>
              ) : null}
              {l.prepared ? <ReadyMark label={l.prepared} /> : null}
            </View>
            {ring}
            <Chevron />
          </Tappable>
        );
      })}
    </View>
  );
}

/** Le chantier du jour : sa photo, où il en est, et l'appareil photo à portée de main. */
function TodayWork({ work }: { work: DayWork }) {
  const state = [
    work.stage && fr.proLive.stages[work.stage],
    work.workDay && t.workDayShort(work.workDay.index, work.workDay.count),
  ]
    .filter(Boolean)
    .join(" · ");
  const detail = [work.client, work.place].filter(Boolean).join(", ");
  return (
    <View style={styles.work}>
      <Tappable
        role="link"
        aria-label={[state, work.title, detail].filter(Boolean).join(", ")}
        onPress={() => router.push(`/pro-chantier/${work.chantierId}`)}
        scaleTo={0.985}
        style={styles.workLink}
      >
        <Thumb
          url={work.photoUrl}
          code={work.tradeCode}
          seed={work.chantierId}
          size={72}
          radius={16}
        />
        <View style={styles.texts}>
          {state ? (
            <Text style={[styles.state, work.stage && { color: STAGE_TONES[work.stage].fg }]}>
              {state}
            </Text>
          ) : null}
          <Text style={styles.rowTitle} numberOfLines={2}>
            {work.title}
          </Text>
          {detail ? (
            <Text style={styles.small} numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
      </Tappable>
      <Tappable
        role="link"
        aria-label={t.addPhoto}
        onPress={() =>
          router.push({
            pathname: "/pro-chantier/[id]",
            params: { id: work.chantierId, photo: "1" },
          })
        }
        style={styles.camera}
      >
        <Camera size={22} color={colors.ink} />
      </Tappable>
    </View>
  );
}

export function TimeRow({
  when,
  time,
  title,
  detail,
  href,
  done = false,
}: {
  when?: string | null;
  time: string;
  title: string;
  detail: string;
  href: Href | null;
  done?: boolean;
}) {
  const body = (
    <>
      <View style={styles.time}>
        {when ? (
          <Text style={styles.when} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {when}
          </Text>
        ) : null}
        <Text style={styles.hour} maxFontSizeMultiplier={1.2}>
          {time}
        </Text>
      </View>
      <View style={styles.texts}>
        <Text style={styles.rowTitle} numberOfLines={2}>
          {title}
        </Text>
        {detail ? (
          <Text style={styles.small} numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </View>
    </>
  );
  if (!href) return <View style={[styles.row, done && styles.done]}>{body}</View>;
  return (
    <Tappable
      role="link"
      aria-label={[when, time, title, detail].filter(Boolean).join(", ")}
      onPress={() => router.push(href)}
      scaleTo={0.985}
      style={[styles.row, done && styles.done]}
    >
      {body}
      <Chevron />
    </Tappable>
  );
}

/** « Demain », « 31 déc. » : un jour suivant, en deux mots. */
function shortDay(iso: string, now: Date): string {
  if (isParisToday(iso, now)) return t.relativeDay.today;
  if (isParisToday(iso, new Date(now.getTime() + 86_400_000))) return t.relativeDay.tomorrow;
  return formatDayMonthAbbr(iso);
}

/** « Votre journée » : le chantier du jour, le reste de la journée, puis les prochains rendez-vous. */
export function TodayCard({
  work,
  items,
  currentId,
  later,
  now,
  weather = null,
}: {
  work: DayWork | null;
  items: DayItem[];
  currentId: string | null;
  /** Jours suivants. */
  later: Dashboard["later"];
  now: Date;
  /** Le temps du jour (F-487) ; rien dans les exemples. */
  weather?: ReactNode;
}) {
  const rest = work
    ? items.filter(
        (i) =>
          !(i.chantierId === work.chantierId && (i.kind === "chantier" || i.kind === "demarrage")),
      )
    : items;
  return (
    <View style={styles.card}>
      <CardHead
        title={t.dayTitle}
        right={<QuietLink label={t.agenda} onPress={() => router.navigate("/pro/agenda")} />}
      />
      {weather ? <View style={styles.weather}>{weather}</View> : null}
      {work ? <TodayWork work={work} /> : null}
      {items.length === 0 && !work ? (
        <View style={styles.emptyDay}>
          <DayLeaf iso={now.toISOString()} width={44} />
          <Text style={[styles.detail, styles.flex]}>{t.emptyDay}</Text>
        </View>
      ) : null}
      {rest.map((item) => {
        const current = item.id === currentId;
        return (
          <TimeRow
            key={item.id}
            when={current ? t.now : null}
            time={formatTime(item.start)}
            title={item.title || t.kinds[item.kind]}
            detail={[item.title ? t.kinds[item.kind] : null, item.place, item.client]
              .filter(Boolean)
              .join(" · ")}
            href={
              item.chantierId
                ? `/pro-chantier/${item.chantierId}`
                : item.requestId
                  ? `/opportunite/${item.requestId}`
                  : null
            }
            done={
              !current && Date.parse(item.start) + item.durationMinutes * 60_000 <= now.getTime()
            }
          />
        );
      })}
      {later.map((a) => (
        <TimeRow
          key={`${a.kind}-${a.chantierId}`}
          when={shortDay(a.startsAt, now)}
          time={formatTime(a.startsAt)}
          title={a.client ? t.appointmentAt[a.kind](a.client) : a.title}
          detail={a.client ? a.place : [t.kinds[a.kind], a.place].filter(Boolean).join(" · ")}
          href={`/pro-chantier/${a.chantierId}`}
        />
      ))}
    </View>
  );
}

/** L'encaissé du mois, où il en est, et les derniers mois en barres : une ligne vers Argent. */
export function MonthCard({
  data,
  toCollectCents,
}: {
  data: Pick<Dashboard, "revenue" | "bars" | "previousMonthCents">;
  toCollectCents: number;
}) {
  const shown = useCountUp(data.revenue.cents, 900);
  const current = data.bars.find((b) => b.current)?.month;
  const against = monthAgainstPrevious(data.revenue.cents, data.previousMonthCents);
  const previous = formatMonthName(data.revenue.previousMonth);
  const max = Math.max(1, ...data.bars.map((b) => b.cents));
  const label = t.moneyTitle(current ? formatMonthName(current) : "");
  return (
    <Tappable
      role="link"
      aria-label={`${label} : ${formatCents(data.revenue.cents)}`}
      onPress={() => router.push("/pro/argent")}
      scaleTo={0.985}
      style={[styles.card, styles.month]}
    >
      <View style={styles.texts}>
        <Text style={styles.small}>{label}</Text>
        <Text style={styles.amount} numberOfLines={1} adjustsFontSizeToFit>
          {formatCents(shown)}
        </Text>
        {against ? (
          <Text style={[styles.against, against.kind === "depasse" && styles.success]}>
            {against.kind === "depasse"
              ? t.against.depasseShort(previous)
              : t.against.en_cours(against.percent, previous)}
          </Text>
        ) : null}
        {/* Un solde à réclamer se voit d'ici, sans ouvrir Argent. */}
        {toCollectCents > 0 ? (
          <Text style={styles.collect}>{t.toCollectLine(formatCentsWhole(toCollectCents))}</Text>
        ) : null}
      </View>
      {/* Un seul mois encaissé : une barre isolée ne dit rien. */}
      {data.bars.filter((b) => b.cents > 0).length > 1 ? (
        <View aria-hidden style={styles.bars}>
          {data.bars.map((b) => (
            <View
              key={b.month}
              style={[
                styles.bar,
                {
                  height: Math.max(3, Math.round((50 * b.cents) / max)),
                  backgroundColor: b.current ? colors.primary : colors["primary-soft"],
                },
              ]}
            />
          ))}
        </View>
      ) : null}
      <Chevron />
    </Tappable>
  );
}

/** « Ajouter ma photo » en une ligne ; elle ouvre l'appareil photo ou la photothèque. */
function PhotoRow() {
  const { add, sending, error } = usePhotoNudge();
  const p = fr.proDashboard.photo;
  return (
    <FoldRow
      icon={Camera}
      title={p.title}
      detail={sending ? p.sending : error ? null : p.text}
      alert={error}
      alertTone="danger"
      onPress={() => {
        if (!sending) void add();
      }}
    />
  );
}

/** Le reste, en lignes : documents qui expirent, avis à lire, photo de profil, niveau. */
export function WatchGroup({
  renewals,
  grade,
  review,
  missingPhoto,
}: {
  renewals: Dashboard["renewals"];
  grade: GradeView | null;
  review: Dashboard["latestReview"];
  missingPhoto: boolean;
}) {
  const next = grade ? levelProgress(grade.levels, grade.xp).next : null;
  return (
    <FoldGroup label={t.watchTitle}>
      {renewals.map((r) => (
        <FoldRow
          key={r.type}
          visual={
            <View style={[styles.badge, styles.warningBadge]}>
              <FileWarning size={20} color={colors.warning} />
            </View>
          }
          title={t.documentAlert(t.documentNames[r.type], r.daysLeft)}
          detail={t.documentAlertText(formatDayMonth(`${r.dateFin}T12:00:00Z`), r.daysLeft < 0)}
          href={{ pathname: "/pro-document", params: { type: r.type } }}
        />
      ))}
      {review ? (
        <FoldRow
          key="avis"
          visual={
            <View
              role="img"
              aria-label={t.reviewScore(review.score)}
              style={[styles.badge, styles.scoreBadge]}
            >
              <Text allowFontScaling={false} style={styles.score}>
                {review.score}
              </Text>
            </View>
          }
          title={t.review(review.authorName)}
          detail={review.comment ? `« ${review.comment} »` : t.respond}
          href="/pro-avis"
        />
      ) : null}
      {missingPhoto ? <PhotoRow key="photo" /> : null}
      {grade ? (
        <FoldRow
          key="niveau"
          icon={Award}
          title={t.levelTitle}
          detail={t.points(
            grade.xp,
            next ? (next.reward ? t.rewardAt(next.xpMin) : t.nextAt(next.xpMin)) : t.lastLevel,
          )}
          href="/pro-grade"
        />
      ) : null}
    </FoldGroup>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.6 },
  card: {
    overflow: "hidden",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    paddingHorizontal: spacing(4),
    paddingTop: 18,
    paddingBottom: 14,
  },
  headTitle: {
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  count: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 6,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.ink,
  },
  countText: { fontFamily: font.bold, fontSize: 13, color: colors.surface },
  quiet: { fontFamily: font.semibold, fontSize: 15, color: colors.ink },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  small: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  detail: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  lead: {
    gap: spacing(4),
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(5),
    backgroundColor: "#f1f4fe",
  },
  leadRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  leadObject: { width: 60, alignItems: "center" },
  leadKind: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: colors.ink },
  leadTitle: {
    fontFamily: font.bold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
    color: colors.foreground,
  },
  leadButton: {
    minHeight: 48,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  leadButtonText: { fontFamily: font.semibold, fontSize: 16, color: colors["primary-foreground"] },
  row: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: spacing(4),
    paddingVertical: 13,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  done: { opacity: 0.55 },
  rowObject: { width: 48, alignItems: "center" },
  rowTitle: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  work: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingBottom: 18,
  },
  workLink: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing(4) },
  state: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: colors.label },
  camera: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["primary-soft"],
  },
  weather: { paddingHorizontal: spacing(4), paddingBottom: 14 },
  time: { width: 62 },
  when: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  hour: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  emptyDay: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(4),
    paddingHorizontal: spacing(4),
    paddingBottom: 18,
  },
  month: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingVertical: 14,
  },
  amount: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.9,
    color: colors.foreground,
    fontVariant: ["tabular-nums"],
  },
  against: { fontFamily: font.semibold, fontSize: 14, lineHeight: 19, color: colors.label },
  success: { color: colors.success },
  collect: { fontFamily: font.semibold, fontSize: 14, lineHeight: 19, color: colors.warning },
  bars: { height: 50, flexDirection: "row", alignItems: "flex-end", gap: 6 },
  bar: { width: 10, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  badge: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  warningBadge: { borderRadius: 12, backgroundColor: colors["warning-soft"] },
  scoreBadge: { borderRadius: 20, backgroundColor: colors["success-soft"] },
  score: { fontFamily: font.bold, fontSize: 15, color: colors.success },
});
