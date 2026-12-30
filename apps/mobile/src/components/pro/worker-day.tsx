import {
  addDays,
  agentRouteUrl,
  parisToday,
  workPlace,
  workTime,
  type TeamDay,
  type TeamWork,
  type WeatherDay,
} from "@menao/core";
import { router } from "expo-router";
import { Camera, ChevronRight, Navigation } from "lucide-react-native";
import type { ReactNode } from "react";
import { Linking, Platform, StyleSheet, Text, View } from "react-native";
import { FicheButton } from "@/components/pro/fiche-kit";
import { TimeRow } from "@/components/pro/home-blocks";
import { InstructionList } from "@/components/pro/instruction-list";
import { WeatherLine } from "@/components/pro/weather-line";
import { fr } from "@/i18n/fr";
import { comingWeather, dayOn, isEvening } from "@/lib/team-view";
import { Tappable, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proLive.team.mine;
const { colors, font, spacing } = theme;

function DayCard({
  title,
  weather,
  children,
}: {
  title: string;
  weather?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text role="heading" style={styles.title}>
          {title}
        </Text>
        {weather}
      </View>
      {children}
    </View>
  );
}

/** Où aller : l'heure en grand, l'adresse, l'itinéraire et l'appareil photo. */
function Site({ work }: { work: TeamWork }) {
  const place = workPlace(work);
  const time = workTime(work.start);
  const visit = work.kind === "rdv" ? t.visit : null;
  return (
    <View style={styles.site}>
      <Tappable
        role="link"
        aria-label={[time, visit, work.title, place].filter(Boolean).join(", ")}
        onPress={() => router.push(`/pro-chantier/${work.chantierId}`)}
        scaleTo={0.985}
        style={styles.siteLink}
      >
        <Text style={styles.hour} maxFontSizeMultiplier={1.3}>
          {time}
        </Text>
        <View style={styles.texts}>
          {visit ? <Text style={styles.visit}>{visit}</Text> : null}
          <Text style={styles.siteTitle}>{work.title}</Text>
          {place ? <Text style={styles.place}>{place}</Text> : null}
        </View>
        <ChevronRight size={20} color={colors["subtle-foreground"]} />
      </Tappable>
      <View style={styles.buttons}>
        {place ? (
          <FicheButton
            label={t.route}
            icon={Navigation}
            tall
            grow="fit"
            onPress={() =>
              void Linking.openURL(
                agentRouteUrl(place, Platform.OS === "ios" ? "apple" : "google"),
              ).catch(() => toast.error(fr.errors.generic))
            }
          />
        ) : null}
        <FicheButton
          label={t.photo}
          icon={Camera}
          variant="secondary"
          tall
          grow="fit"
          onPress={() =>
            router.push({
              pathname: "/pro-chantier/[id]",
              params: { id: work.chantierId, photo: "1" },
            })
          }
        />
      </View>
    </View>
  );
}

/** « Ma journée » d'un ouvrier (F-487, ADR 0648), comme sur le site : où aller, quoi faire, et demain. */
export function WorkerDay({
  days,
  weather: forecast,
  now,
  onChanged,
}: {
  days: readonly TeamDay[];
  weather: readonly WeatherDay[] | null | undefined;
  now: Date;
  onChanged: () => Promise<unknown>;
}) {
  const today = parisToday(now);
  const tomorrow = addDays(today, 1);
  const mine = (date: string) => dayOn(days, date)?.members.find((m) => m.me);
  const day = mine(today);
  const next = mine(tomorrow);
  const weather = comingWeather(forecast, now);
  const works = day?.works ?? [];
  const todo = day?.instructions ?? [];
  const late = isEvening(now);
  const ahead =
    next && (next.works.length > 0 || next.instructions.length > 0) ? (
      <DayCard
        key="demain"
        title={t.tomorrow}
        weather={weather?.tomorrow ? <WeatherLine day={weather.day} /> : null}
      >
        {next.works.map((w) => (
          <TimeRow
            key={`${w.chantierId}-${w.start}`}
            time={workTime(w.start)}
            title={w.title}
            detail={workPlace(w) ?? ""}
            href={`/pro-chantier/${w.chantierId}`}
          />
        ))}
        {next.instructions.length > 0 ? (
          <View style={styles.list}>
            <InstructionList items={next.instructions} day={tomorrow} onChanged={onChanged} />
          </View>
        ) : null}
      </DayCard>
    ) : null;
  return (
    <>
      {late ? ahead : null}
      <DayCard
        key="journee"
        title={t.title}
        weather={weather && !weather.tomorrow ? <WeatherLine day={weather.day} /> : null}
      >
        {works.length === 0 ? <Text style={styles.nothing}>{t.nothing}</Text> : null}
        {works.map((w) => (
          <Site key={`${w.chantierId}-${w.start}`} work={w} />
        ))}
      </DayCard>
      {todo.length > 0 ? (
        <DayCard key="a-faire" title={t.todo}>
          <View style={styles.list}>
            <InstructionList items={todo} big onChanged={onChanged} />
          </View>
        </DayCard>
      ) : null}
      {late ? null : ahead}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: "hidden",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  head: { gap: 6, paddingHorizontal: spacing(4), paddingTop: 18, paddingBottom: 14 },
  title: {
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  nothing: {
    paddingHorizontal: spacing(4),
    paddingVertical: 18,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  site: {
    gap: spacing(4),
    paddingHorizontal: spacing(4),
    paddingVertical: 18,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  siteLink: { flexDirection: "row", alignItems: "center", gap: 14 },
  hour: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.8,
    color: colors.foreground,
    fontVariant: ["tabular-nums"],
  },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  visit: { fontFamily: font.semibold, fontSize: 14, lineHeight: 19, color: colors.label },
  siteTitle: {
    fontFamily: font.bold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
    color: colors.foreground,
  },
  place: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2.5) },
  list: {
    paddingHorizontal: spacing(4),
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
