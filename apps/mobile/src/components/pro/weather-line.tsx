import {
  frenchSpacing,
  WEATHER_SOURCE,
  weatherIcon,
  weatherSaid,
  type WeatherDay,
} from "@menao/core";
import { CloudDrizzle, CloudRain, CloudSun, Snowflake, Wind } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { toast } from "@/ui";
import { theme } from "@/ui/theme";

const { colors, font } = theme;

const ICONS = {
  pluie: CloudRain,
  vent: Wind,
  gel: Snowflake,
  gouttes: CloudDrizzle,
  sec: CloudSun,
} as const;

/** « Pluie de 10 h à 16 h, 6 à 13 °C ». */
export const weatherText = (day: WeatherDay) => frenchSpacing(weatherSaid(day));

function WeatherIcon({ day, size }: { day: WeatherDay; size: number }) {
  const icon = weatherIcon(day);
  const Icon = ICONS[icon];
  const color =
    icon === "sec"
      ? colors["muted-foreground"]
      : icon === "gouttes"
        ? colors.label
        : colors.warning;
  return <Icon size={size} color={color} />;
}

/**
 * Le temps qu'il fera aux heures de chantier, en une ligne (F-487, ADR 0648). La source, que le site
 * montre au survol, se lit en touchant la ligne.
 */
export function WeatherLine({ day, tomorrow = false }: { day: WeatherDay; tomorrow?: boolean }) {
  return (
    <Pressable
      role="button"
      accessibilityHint={WEATHER_SOURCE}
      hitSlop={10}
      onPress={() => toast.info(WEATHER_SOURCE)}
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}
    >
      <WeatherIcon day={day} size={20} />
      <Text style={styles.text}>
        {tomorrow ? (
          <Text style={styles.strong}>{`${fr.proLive.team.tomorrow}\u00a0: `}</Text>
        ) : null}
        {weatherText(day)}
      </Text>
    </Pressable>
  );
}

/** Sous la date, dans l'agenda : l'icône et le maximum ; VoiceOver lit tout avec la date. */
export function DayWeather({ day }: { day: WeatherDay }) {
  return (
    <View style={styles.small}>
      <WeatherIcon day={day} size={15} />
      <Text maxFontSizeMultiplier={1.2} style={styles.max}>
        {`${String(day.max).replace("-", "−")}°`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
  pressed: { opacity: 0.6 },
  text: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.label,
  },
  strong: { fontFamily: font.semibold },
  small: { flexDirection: "row", alignItems: "center", gap: 3 },
  max: {
    fontFamily: font.semibold,
    fontSize: 13,
    color: colors["muted-foreground"],
    fontVariant: ["tabular-nums"],
  },
});
