import { matchArtisanNotes, sortArtisanNotes, teamCan, type ArtisanNote } from "@menao/core";
import { router, useLocalSearchParams } from "expo-router";
import { ClipboardList, HardHat, Mail, Pencil, Pin, UserRound } from "lucide-react-native";
import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { ListSearch } from "@/components/list-kit";
import { FicheButton, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { FoldGroup, FoldRow } from "@/components/pro/fold";
import { RealObject } from "@/components/real-object";
import { fr } from "@/i18n/fr";
import { useExamplesActive } from "@/lib/examples";
import { formatDayNear } from "@/lib/format";
import { loadNotes, NOTES_KEY, pinNote } from "@/lib/pro-notes";
import { useTeamPosition } from "@/lib/team";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Tappable, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proNotes;
const { colors, font, radius, spacing } = theme;
/** En dessous, chercher prend plus de temps que lire. */
const SEARCH_FROM = 6;
const THUMBS = 4;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * « Mes notes » (F-481, ADR 0642), comme sur le site : le carnet privé de l'artisan. Ouvert depuis
 * la fiche d'un chantier ou d'un client, il ne montre que les notes rangées avec.
 */
export default function NotesScreen() {
  // `visite` : compte rendu de la visite du chantier (F-18), quand il y en a eu une.
  const params = useLocalSearchParams<{
    chantier?: string;
    client?: string;
    titre?: string;
    detail?: string;
    visite?: string;
  }>();
  const only = params.chantier ?? params.client ?? null;
  const [notebook, reload] = useFocusData(loadNotes, undefined, NOTES_KEY);
  const example = useExamplesActive();
  const position = useTeamPosition();
  const [query, setQuery] = useState("");
  /** Punaise touchée : la carte bouge tout de suite, la base suit. */
  const [pins, setPins] = useState<Record<string, boolean>>({});

  if (notebook === undefined) return <FicheSkeleton title={t.title} />;
  const all = (notebook?.notes ?? [])
    .filter((n) => !only || n.link?.id === only)
    .map((n) => ({ ...n, pinned: pins[n.id] ?? n.pinned }));
  const shown = matchArtisanNotes(sortArtisanNotes(all), query);

  async function pin(note: ArtisanNote) {
    const pinned = !note.pinned;
    setPins((p) => ({ ...p, [note.id]: pinned }));
    const refused = await pinNote(note.id, pinned);
    if (refused) toast.error(refused);
    await reload();
    setPins(({ [note.id]: _done, ...rest }) => rest);
  }
  const write = () =>
    router.push({
      pathname: "/pro-note",
      params: only
        ? {
            [params.chantier ? "chantier" : "client"]: only,
            titre: params.titre ?? "",
            detail: params.detail ?? "",
          }
        : {},
    });

  return (
    <FicheScreen
      // Le grand titre dit déjà « Mes notes » : la barre ne le répète que sur une fiche.
      title={only ? t.title : undefined}
      onRefresh={reload}
      footer={
        example ? undefined : <FicheButton label={t.write} icon={Pencil} tall onPress={write} />
      }
    >
      <View style={styles.head}>
        <Text role="heading" style={styles.title}>
          {only && params.titre ? params.titre : t.title}
        </Text>
        <Text style={styles.muted}>{t.private}</Text>
      </View>
      {!only && !example && teamCan(position, "money") ? (
        <FoldGroup>
          <FoldRow icon={Mail} title={t.letters} brief href="/pro-courriers" />
        </FoldGroup>
      ) : null}
      {params.chantier && params.visite !== undefined ? (
        <FoldGroup>
          <FoldRow
            icon={ClipboardList}
            title={t.visit}
            detail={params.visite || t.visitNone}
            brief
            href={{
              pathname: "/pro-chantier/[id]/notes",
              params: { id: params.chantier, notes: params.visite },
            }}
          />
        </FoldGroup>
      ) : null}
      {all.length >= SEARCH_FROM ? (
        <ListSearch value={query} onChangeText={setQuery} placeholder={t.search} />
      ) : null}
      {notebook === null ? <Notice tone="error">{fr.errors.generic}</Notice> : null}
      {notebook && shown.length === 0 ? (
        <View style={styles.blank}>
          {all.length === 0 ? <RealObject name="carnet" width={120} height={120} /> : null}
          <Text style={styles.empty}>{all.length === 0 ? t.empty : t.noMatch}</Text>
        </View>
      ) : null}
      {shown.map((note) => (
        <NoteCard
          key={note.id}
          note={note}
          urls={notebook?.urls ?? {}}
          showLink={!only}
          onOpen={
            example
              ? undefined
              : () => router.push({ pathname: "/pro-note", params: { id: note.id } })
          }
          onPin={example ? undefined : () => void pin(note)}
        />
      ))}
    </FicheScreen>
  );
}

function NoteCard({
  note,
  urls,
  showLink,
  onOpen,
  onPin,
}: {
  note: ArtisanNote;
  urls: Record<string, string>;
  showLink: boolean;
  onOpen?: () => void;
  onPin?: () => void;
}) {
  const LinkIcon = note.link?.kind === "client" ? UserRound : HardHat;
  const more = note.photos.length - THUMBS;
  return (
    <View style={styles.card}>
      <Tappable
        role="button"
        aria-label={t.open(note.text.slice(0, 60) || t.photosOnly)}
        disabled={!onOpen}
        onPress={onOpen ?? (() => undefined)}
        scaleTo={0.985}
        style={styles.open}
      >
        <Text style={styles.date}>{capital(formatDayNear(note.updatedAt))}</Text>
        {note.text ? (
          <Text style={styles.text} numberOfLines={9}>
            {note.text}
          </Text>
        ) : null}
        {note.photos.length > 0 ? (
          <View style={styles.photos}>
            {note.photos.slice(0, THUMBS).map((p, at) => {
              const url = urls[p.path];
              return (
                <View key={p.id} style={styles.photo}>
                  {url ? <Image source={{ uri: url }} style={styles.image} alt="" /> : null}
                  {more > 0 && at === THUMBS - 1 ? (
                    <View style={styles.more}>
                      <Text style={styles.moreText}>+{more}</Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}
        {showLink && note.link ? (
          <View style={styles.link}>
            <LinkIcon size={17} color={colors.ink} />
            <Text style={styles.linkText} numberOfLines={1}>
              {[note.link.title, note.link.detail].filter(Boolean).join(", ")}
            </Text>
          </View>
        ) : null}
      </Tappable>
      {onPin || note.pinned ? (
        <Pressable
          role="button"
          aria-label={note.pinned ? t.unpin : t.pin}
          aria-pressed={note.pinned}
          disabled={!onPin}
          onPress={onPin}
          style={({ pressed }) => [styles.pin, pressed && styles.pressed]}
        >
          <Pin
            size={20}
            color={note.pinned ? colors["primary-strong"] : colors["subtle-foreground"]}
            fill={note.pinned ? colors["primary-strong"] : "none"}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { gap: spacing(1) },
  title: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 33,
    letterSpacing: -0.9,
    color: colors.foreground,
  },
  muted: { fontFamily: font.regular, fontSize: 15, color: colors["muted-foreground"] },
  blank: { alignItems: "center", gap: spacing(3), paddingVertical: spacing(8) },
  empty: {
    fontFamily: font.regular,
    fontSize: 16,
    textAlign: "center",
    color: colors["muted-foreground"],
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: "0 1px 2px rgba(60, 44, 14, 0.06), 0 14px 26px -18px rgba(60, 44, 14, 0.34)",
  },
  open: { gap: spacing(2.5), padding: 18 },
  date: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    paddingRight: 36,
    color: colors["muted-foreground"],
  },
  text: { fontFamily: font.regular, fontSize: 17, lineHeight: 25, color: colors.foreground },
  photos: { flexDirection: "row", gap: spacing(2) },
  photo: {
    width: 68,
    height: 68,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: colors.background,
  },
  image: { width: "100%", height: "100%" },
  more: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(11, 18, 48, 0.55)",
  },
  moreText: { fontFamily: font.bold, fontSize: 18, color: "#ffffff" },
  link: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  linkText: { flex: 1, fontFamily: font.semibold, fontSize: 15, color: colors.ink },
  pin: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.6 },
});
