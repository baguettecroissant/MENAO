"use client";

import {
  addDays,
  parisDateTime,
  parisToday,
  WEATHER_SOURCE,
  weatherIcon,
  weatherSaid,
  type WeatherDay,
} from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { CloudDrizzle, CloudRain, CloudSun, Snowflake, Wind } from "lucide-react";
import { useState } from "react";
import { fr } from "@/i18n/fr";
import { fetchWeather, weatherKey } from "@/lib/artisan/team-day-data";
import { createClient } from "@/lib/supabase/client";

const ICONS = {
  pluie: CloudRain,
  vent: Wind,
  gel: Snowflake,
  gouttes: CloudDrizzle,
  sec: CloudSun,
} as const;

/** Prévisions autour de l'artisan, gardées une heure (F-487, ADR 0648). */
export function useWeather(enabled = true): WeatherDay[] | undefined {
  const [supabase] = useState(createClient);
  return useQuery({
    queryKey: weatherKey,
    queryFn: () => fetchWeather(supabase),
    staleTime: 3_600_000,
    enabled,
  }).data;
}

export function WeatherIcon({
  day,
  className = "size-5",
}: {
  day: WeatherDay;
  className?: string;
}) {
  const icon = weatherIcon(day);
  const Icon = ICONS[icon];
  return (
    <Icon
      aria-hidden="true"
      className={`shrink-0 ${icon === "sec" ? "text-muted-foreground" : icon === "gouttes" ? "text-label" : "text-warning"} ${className}`}
    />
  );
}

/** Aujourd'hui tant que la journée n'est pas finie, demain ensuite : le soir, c'est demain qui compte. */
export function comingWeather(weather: readonly WeatherDay[] | undefined, now: Date) {
  const today = parisToday(now);
  const day = parisDateTime(now).minutes < 17 * 60 && weather?.find((d) => d.date === today);
  if (day) return { day, tomorrow: false };
  const next = weather?.find((d) => d.date === addDays(today, 1));
  return next ? { day: next, tomorrow: true } : null;
}

/** Le temps qu'il fera aux heures de chantier, en une ligne. */
export function WeatherLine({
  day,
  tomorrow = false,
  className = "",
}: {
  day: WeatherDay;
  tomorrow?: boolean;
  className?: string;
}) {
  return (
    <p
      title={WEATHER_SOURCE}
      className={`flex items-center gap-2 text-[0.9375rem] text-label ${className}`}
    >
      <WeatherIcon day={day} />
      <span className="min-w-0">
        {tomorrow && <b className="font-semibold">{fr.proLive.team.tomorrow} : </b>}
        {weatherSaid(day)}
      </span>
    </p>
  );
}

/** Sous la date, dans l'agenda : l'icône et le maximum ; tout se lit au survol et à voix haute. */
export function DayWeather({ date }: { date: string }) {
  const day = useWeather()?.find((d) => d.date === date);
  if (!day) return null;
  const said = weatherSaid(day);
  return (
    <span
      title={`${said}. ${WEATHER_SOURCE}`}
      className="flex items-center gap-1 text-[0.8125rem] font-semibold text-muted-foreground tabular-nums"
    >
      <WeatherIcon day={day} className="size-4" />
      <span aria-hidden="true">{day.max}°</span>
      <span className="sr-only">{said}</span>
    </span>
  );
}

/** La source, sous l'agenda : la licence des prévisions la demande. */
export function WeatherSource() {
  return useWeather()?.length ? (
    <p className="text-sm text-muted-foreground">{WEATHER_SOURCE}</p>
  ) : null;
}
