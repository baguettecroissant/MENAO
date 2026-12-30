import {
  addDays,
  memberName,
  openInstructions,
  parisToday,
  workTime,
  type TeamDay,
  type TeamMemberDay,
} from "@menao/core";
import { router } from "expo-router";
import { ChevronDown, Plus } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Avatar } from "@/components/avatar";
import { FicheButton } from "@/components/pro/fiche-kit";
import { InstructionList } from "@/components/pro/instruction-list";
import { InstructionSheet } from "@/components/pro/instruction-sheet";
import { Segmented } from "@/components/segmented";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { dayOn, instructionPeople } from "@/lib/team-view";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proLive.team;
const { colors, font, radius, spacing } = theme;

/**
 * « Votre équipe » (F-487, ADR 0648), comme sur le site : qui est où aujourd'hui et demain, ce qui
 * est coché, et une consigne en trois touchers. Absente sans équipe.
 */
export function TeamCard({
  days,
  onChanged,
}: {
  days: readonly TeamDay[];
  onChanged: () => Promise<unknown>;
}) {
  const [tab, setTab] = useState<"today" | "tomorrow">("today");
  const [open, setOpen] = useState<string | null>(null);
  const [giving, setGiving] = useState<{ person?: string } | null>(null);
  const today = parisToday();
  const day = dayOn(days, tab === "today" ? today : addDays(today, 1));
  const others = (d: TeamDay | undefined) => d?.members.filter((m) => !m.me) ?? [];
  // Une équipe se voit dans n'importe quel jour lu.
  if (!days.some((d) => others(d).length > 0)) return null;
  // Un chef d'équipe y retrouve aussi les consignes qu'il a reçues.
  const members = day?.members.filter((m) => !m.me || m.instructions.length > 0) ?? [];
  const shown = members.some((m) => m.userId === open) ? open : null;
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text role="heading" style={styles.title}>
          {t.title}
        </Text>
        <Segmented
          label={t.day}
          options={[
            { value: "today", label: t.today },
            { value: "tomorrow", label: t.tomorrow },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      {members.map((m) => (
        <Member
          key={m.userId}
          member={m}
          date={day?.date}
          open={shown === m.userId}
          onToggle={() => setOpen(shown === m.userId ? null : m.userId)}
          onGive={() => setGiving({ person: m.userId })}
          onChanged={onChanged}
        />
      ))}
      {shown === null ? (
        <Tappable
          role="button"
          onPress={() => {
            haptic.select();
            setGiving({});
          }}
          scaleTo={0.985}
          style={styles.give}
        >
          <Plus size={18} color={colors.ink} />
          <Text style={styles.giveText}>{t.give}</Text>
        </Tappable>
      ) : null}
      <InstructionSheet
        visible={giving !== null}
        people={instructionPeople(days)}
        person={giving?.person}
        dueOn={tab === "tomorrow" ? addDays(today, 1) : undefined}
        onClose={() => setGiving(null)}
        onSaved={onChanged}
      />
    </View>
  );
}

function Member({
  member: m,
  date,
  open,
  onToggle,
  onGive,
  onChanged,
}: {
  member: TeamMemberDay;
  date: string | undefined;
  open: boolean;
  onToggle: () => void;
  onGive: () => void;
  onChanged: () => Promise<unknown>;
}) {
  const name = m.me ? t.you : memberName(m);
  const todo = openInstructions(m).length;
  const [first, ...rest] = m.works;
  const where = first
    ? `${workTime(first.start)}, ${first.title}${rest.length ? t.more(rest.length) : ""}`
    : t.free;
  const state = m.instructions.length === 0 ? null : todo ? t.todo(todo) : t.allDone;
  return (
    <View style={styles.member}>
      <Tappable
        role="button"
        aria-expanded={open}
        aria-label={[name, where, state].filter(Boolean).join(", ")}
        onPress={() => {
          haptic.select();
          onToggle();
        }}
        scaleTo={0.985}
        style={styles.row}
      >
        <Avatar
          url={null}
          name={m.firstName || m.lastName ? memberName(m) : "?"}
          size={40}
          initials
        />
        <View style={styles.texts}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.where} numberOfLines={2}>
            {where}
          </Text>
        </View>
        {state ? (
          <View style={[styles.pill, todo === 0 && styles.pillDone]}>
            <Text
              maxFontSizeMultiplier={1.3}
              style={[styles.pillText, todo === 0 && styles.pillTextDone]}
            >
              {state}
            </Text>
          </View>
        ) : null}
        <View style={open && styles.turned}>
          <ChevronDown size={20} color={colors["subtle-foreground"]} />
        </View>
      </Tappable>
      {open ? (
        <View style={styles.inside}>
          {m.works.map((w) => (
            <Pressable
              key={`${w.chantierId}-${w.start}`}
              role="link"
              onPress={() => router.push(`/pro-chantier/${w.chantierId}`)}
              style={({ pressed }) => [styles.work, pressed && styles.workPressed]}
            >
              <Text style={styles.workText}>
                <Text style={styles.workTime}>{workTime(w.start)}</Text>
                {` ${w.title}`}
                {w.town ? <Text style={styles.muted}>{`, ${w.town}`}</Text> : null}
              </Text>
            </Pressable>
          ))}
          <InstructionList
            items={m.instructions}
            onRemove={!m.me}
            day={date}
            onChanged={onChanged}
          />
          {m.me ? null : (
            <View style={styles.start}>
              <FicheButton
                label={t.giveTo(m.firstName ?? name)}
                icon={Plus}
                variant="secondary"
                onPress={onGive}
              />
            </View>
          )}
        </View>
      ) : null}
    </View>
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
  // Petit téléphone ou grands textes : les deux jours passent sous le titre.
  head: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: spacing(2),
    rowGap: spacing(2.5),
    paddingHorizontal: spacing(4),
    paddingTop: 14,
    paddingBottom: spacing(3),
  },
  title: {
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  member: { borderTopWidth: 1, borderTopColor: colors.border },
  row: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3),
  },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  name: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  where: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors["primary-soft"],
  },
  pillDone: { backgroundColor: colors["success-soft"] },
  pillText: { fontFamily: font.bold, fontSize: 13, color: colors.ink },
  pillTextDone: { color: colors.success },
  turned: { transform: [{ rotate: "180deg" }] },
  inside: { gap: spacing(2), paddingHorizontal: spacing(4), paddingBottom: spacing(4) },
  work: {
    minHeight: theme.touchTarget,
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  workPressed: { backgroundColor: colors["primary-soft"] },
  workText: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.foreground },
  workTime: { fontFamily: font.semibold },
  muted: { color: colors["muted-foreground"] },
  start: { alignItems: "flex-start" },
  give: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    paddingHorizontal: spacing(4),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  giveText: { fontFamily: font.semibold, fontSize: 15, color: colors.ink },
});
