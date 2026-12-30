import {
  appendDictation,
  SHOWCASE_BODY_MAX,
  SHOWCASE_TITLE_MAX,
  showcaseError,
  showcaseMessage,
  showcasePhotos,
  showcaseTitle,
} from "@menao/core";
import { router, useLocalSearchParams } from "expo-router";
import { Check, ImageOff } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { BeforeAfter } from "@/components/before-after";
import { DictationButton } from "@/components/dictation-button";
import { FicheButton, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { ToolField } from "@/components/pro/tools-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { formatDayMonth } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { askShowcase, loadShowcasePhotos, type ShownPhoto } from "@/lib/showcase";
import { useFocusData, useLastLoaded } from "@/lib/use-focus-data";
import { Checkbox, Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.showcase;
const { colors, font, spacing } = theme;

/** Choisir les deux photos, dire ce qui a été fait, et demander son accord au client (F-490). */
function ShowcaseScreen() {
  const { chantier = "" } = useLocalSearchParams<{ chantier: string }>();
  const load = useCallback(() => loadShowcasePhotos(chantier), [chantier]);
  const photos = useLastLoaded(useFocusData(load, undefined, `avant-apres-photos:${chantier}`)[0]);
  if (photos === undefined) return <FicheSkeleton title={t.formTitle} />;
  if (!photos || photos.length === 0) {
    return (
      <FicheScreen title={t.formTitle}>
        <Notice tone="error">{fr.errors.generic}</Notice>
      </FicheScreen>
    );
  }
  return <ShowcaseForm chantierId={chantier} photos={photos} />;
}

function ShowcaseForm({ chantierId, photos }: { chantierId: string; photos: ShownPhoto[] }) {
  const params = useLocalSearchParams<{ titre?: string; client?: string; carnet?: string }>();
  const client = params.client ?? null;
  const declares = params.carnet === "1";
  const [start] = useState(() => showcasePhotos(photos));
  const [before, setBefore] = useState(start.before);
  const [after, setAfter] = useState(start.after);
  const [title, setTitle] = useState(() => showcaseTitle(params.titre ?? ""));
  const [body, setBody] = useState("");
  const [message, setMessage] = useState(() => showcaseMessage(client));
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const urlOf = (path: string | null) => photos.find((p) => p.path === path)?.url ?? null;
  const afterUrl = urlOf(after);

  const refuse = (words: string) => {
    haptic.error();
    setSaving(false);
    setError(words);
  };
  const send = async () => {
    const wrong = showcaseError({ title, body, before, after, declares, agreed });
    if (wrong || !after) return refuse(t.errors[wrong ?? "photo"]);
    if (!declares && !message.trim()) return refuse(t.errors.message);
    setSaving(true);
    setError(null);
    const failure = await askShowcase({
      chantierId,
      title,
      body,
      before,
      after,
      message,
      agreed: declares,
    });
    if (failure) return refuse(failure.message ?? fr.errors.generic);
    haptic.success();
    toast.success(declares ? t.published : t.asked);
    router.back();
  };

  const strip = (
    label: string,
    chosen: string | null,
    other: string | null,
    choose: (path: string | null) => void,
    none = false,
  ) => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.strip}
        contentContainerStyle={styles.photos}
      >
        {none ? (
          <Pressable
            role="radio"
            aria-checked={chosen === null}
            onPress={() => choose(null)}
            style={[styles.photo, styles.none, chosen === null && styles.chosen]}
          >
            <ImageOff size={20} color={colors.label} />
            <Text style={styles.noneText}>{t.noBefore}</Text>
          </Pressable>
        ) : null}
        {start.all.map((photo, i) => {
          const on = photo.path === chosen;
          const taken = photo.path === other;
          return (
            <Pressable
              key={photo.path}
              role="radio"
              aria-checked={on}
              aria-disabled={taken}
              disabled={taken}
              aria-label={t.photo(i + 1, formatDayMonth(photo.at))}
              onPress={() => {
                haptic.select();
                choose(photo.path);
              }}
              style={[styles.photo, on && styles.chosen, taken && styles.taken]}
            >
              <Image source={{ uri: photo.url }} style={styles.image} alt="" />
              <Text style={styles.day}>{formatDayMonth(photo.at)}</Text>
              {on ? (
                <View style={styles.check}>
                  <Check size={15} color={colors["primary-foreground"]} strokeWidth={3} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <FicheScreen
      title={t.formTitle}
      footer={
        <FicheButton
          tall
          label={declares ? t.publish : t.ask}
          loading={saving}
          onPress={() => void send()}
        />
      }
    >
      {afterUrl ? <BeforeAfter before={urlOf(before)} after={afterUrl} title={title} /> : null}
      {strip(t.before, before, after, setBefore, true)}
      {strip(t.after, after, before, setAfter)}
      <ToolField
        label={t.titleLabel}
        value={title}
        onChangeText={setTitle}
        maxLength={SHOWCASE_TITLE_MAX}
      />
      <ToolField
        label={t.bodyLabel}
        value={body}
        onChangeText={setBody}
        placeholder={t.bodyHint}
        maxLength={SHOWCASE_BODY_MAX}
        multiline
      />
      <View style={{ flexDirection: "row" }}>
        <DictationButton
          texts={t.dictation}
          onError={setError}
          onText={(words) =>
            setBody((current) => appendDictation(current, words).slice(0, SHOWCASE_BODY_MAX))
          }
        />
      </View>
      {declares ? (
        <Checkbox label={t.declare} checked={agreed} onChange={setAgreed} />
      ) : (
        <ToolField
          label={t.messageLabel(client)}
          value={message}
          onChangeText={setMessage}
          maxLength={1000}
          multiline
          scrollEnabled={false}
        />
      )}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </FicheScreen>
  );
}

export default withTeamPermission("money", ShowcaseScreen);

const styles = StyleSheet.create({
  field: { gap: spacing(2) },
  label: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  strip: { marginHorizontal: -spacing(5) },
  photos: { gap: spacing(2.5), paddingHorizontal: spacing(5) },
  photo: {
    width: 96,
    height: 96,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "transparent",
    overflow: "hidden",
  },
  chosen: { borderColor: colors.primary, borderStyle: "solid" },
  taken: { opacity: 0.35 },
  none: {
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderStyle: "dashed",
    borderColor: colors["border-strong"],
  },
  noneText: { fontFamily: font.semibold, fontSize: 12, color: colors.label },
  image: { width: "100%", height: "100%" },
  day: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingVertical: 2,
    textAlign: "center",
    fontFamily: font.medium,
    fontSize: 11,
    color: "#ffffff",
    backgroundColor: "rgba(11, 18, 48, 0.6)",
  },
  check: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
});
