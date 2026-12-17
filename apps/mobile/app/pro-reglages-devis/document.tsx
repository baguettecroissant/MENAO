import {
  DOCUMENT_COLORS,
  DOCUMENT_COLOR_KEYS,
  DOCUMENT_TEMPLATES,
  QUOTE_NOTE_MAX_LENGTH,
  type DocumentColor,
  type DocumentTemplate,
} from "@menao/core";
import { router } from "expo-router";
import { Check, ImageOff } from "lucide-react-native";
import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { FicheSkeleton } from "@/components/pro/fiche-kit";
import { PreviewSheet, previewInputFrom } from "@/components/pro/quote-preview";
import {
  Hint,
  Section,
  SettingsCard,
  SettingsScreen,
  useBackToSettings,
  useFormKey,
} from "@/components/pro/quote-settings-kit";
import { ToolField } from "@/components/pro/tools-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import {
  QUOTE_SETTINGS_KEY,
  loadQuoteSettings,
  saveDocumentColor,
  saveDocumentTemplate,
  saveQuoteNote,
  type QuoteSettings,
} from "@/lib/quote-settings";
import { invalidateScreen } from "@/lib/screen-cache";
import { useAutoSave } from "@/lib/use-auto-save";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proQuoteSettings;
const td = t.document;
const { colors, font, radius, spacing } = theme;

/** « Mon document » (lot 116) : modèle, couleur, logo de Mon entreprise et note en bas des devis. */
function DocumentScreen() {
  const [data, reload] = useFocusData(loadQuoteSettings, undefined, QUOTE_SETTINGS_KEY);
  const back = useBackToSettings();
  const [key, touch] = useFormKey(data ? JSON.stringify([data.style, data.note]) : "");
  if (data === undefined) return <FicheSkeleton title={t.blocks.document} />;
  if (data === null) {
    return (
      <SettingsScreen
        back={t.backToList}
        onBack={back}
        title={t.blocks.document}
        onRefresh={reload}
      >
        <Notice tone="error">{t.error}</Notice>
      </SettingsScreen>
    );
  }
  return <DocumentForm key={key} data={data} onTouch={touch} onBack={back} />;
}

function DocumentForm({
  data,
  onTouch,
  onBack,
}: {
  data: QuoteSettings;
  onTouch: () => void;
  onBack: () => void;
}) {
  const save = useAutoSave(() => invalidateScreen(QUOTE_SETTINGS_KEY));
  const [template, setTemplate] = useState<DocumentTemplate>(data.style.template);
  const [color, setColor] = useState<DocumentColor>(data.style.color);
  const [note, setNote] = useState(data.note);
  const [previewOpen, setPreviewOpen] = useState(false);

  function chooseTemplate(next: DocumentTemplate) {
    setTemplate(next);
    onTouch();
    save.run("template", () => saveDocumentTemplate(next));
  }

  return (
    <SettingsScreen
      back={t.backToList}
      onBack={onBack}
      title={t.blocks.document}
      status={save.status}
      onPreview={() => setPreviewOpen(true)}
      overlay={
        <PreviewSheet
          input={previewInputFrom(data, { style: { template, color }, note })}
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          onTemplate={chooseTemplate}
        />
      }
    >
      <Section title={td.templateTitle}>
        <View role="radiogroup" aria-label={td.templateTitle} style={styles.templates}>
          {DOCUMENT_TEMPLATES.map((value) => (
            <TemplateCard
              key={value}
              template={value}
              color={DOCUMENT_COLORS[color].hex}
              on={value === template}
              onPress={() => chooseTemplate(value)}
            />
          ))}
        </View>
        <Hint error={Boolean(save.errors.template)}>
          {save.errors.template ?? td.templates[template].hint}
        </Hint>
      </Section>

      <Section title={td.colorTitle}>
        <View role="radiogroup" aria-label={td.colorTitle} style={styles.colors}>
          {DOCUMENT_COLOR_KEYS.map((value) => {
            const on = value === color;
            return (
              <Pressable
                key={value}
                role="radio"
                aria-checked={on}
                aria-label={td.colors[value]}
                onPress={() => {
                  if (on) return;
                  haptic.select();
                  setColor(value);
                  onTouch();
                  save.run("color", () => saveDocumentColor(value));
                }}
                style={({ pressed }) => [
                  styles.color,
                  on && styles.colorOn,
                  pressed && !on && styles.pressed,
                ]}
              >
                <View style={[styles.swatch, { backgroundColor: DOCUMENT_COLORS[value].hex }]}>
                  {on ? <Check size={15} color="#ffffff" strokeWidth={3} /> : null}
                </View>
                <Text style={[styles.colorName, on && styles.colorNameOn]} numberOfLines={1}>
                  {td.colors[value]}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {save.errors.color ? <Hint error>{save.errors.color}</Hint> : null}
      </Section>

      <Section title={td.logoTitle}>
        <SettingsCard>
          <View style={styles.logoRow}>
            <View style={styles.logoBox}>
              {data.logo ? (
                <Image
                  source={{ uri: data.logo.url }}
                  style={styles.logo}
                  resizeMode="contain"
                  accessibilityLabel={td.logoAlt}
                />
              ) : (
                <ImageOff size={22} color={colors["subtle-foreground"]} />
              )}
            </View>
            <View style={styles.logoText}>
              <Text style={styles.logoName}>{data.logo ? td.logoName : td.logoNone}</Text>
              <Text style={styles.logoHint}>{td.logoHint}</Text>
            </View>
            <Tappable
              role="button"
              onPress={() => router.push("/pro-entreprise")}
              scaleTo={0.96}
              style={styles.logoButton}
            >
              <Text style={styles.logoButtonText}>{data.logo ? td.logoChange : td.logoAdd}</Text>
            </Tappable>
          </View>
        </SettingsCard>
      </Section>

      <ToolField
        label={td.noteTitle}
        labelRight={
          <Text style={styles.counter}>{td.noteCount(note.length, QUOTE_NOTE_MAX_LENGTH)}</Text>
        }
        hint={td.noteHint}
        error={save.errors.note}
        value={note}
        onChangeText={(next) => {
          setNote(next);
          onTouch();
          save.later("note", () => saveQuoteNote(next));
        }}
        onBlur={() => save.flush("note")}
        multiline
        maxLength={QUOTE_NOTE_MAX_LENGTH}
        textAlignVertical="top"
      />
    </SettingsScreen>
  );
}

/**
 * Vignette d'un modèle, dans la couleur choisie : Classique (filet de couleur), Moderne (bandeau
 * et en-tête de tableau en couleur), Compact (lignes serrées).
 */
function TemplateCard({
  template,
  color,
  on,
  onPress,
}: {
  template: DocumentTemplate;
  color: string;
  on: boolean;
  onPress: () => void;
}) {
  const lines = template === "compact" ? 9 : 5;
  return (
    <Pressable
      role="radio"
      aria-checked={on}
      aria-label={`${td.templates[template].name}, ${td.templates[template].hint}`}
      onPress={() => {
        if (on) return;
        haptic.select();
        onPress();
      }}
      style={({ pressed }) => [
        styles.template,
        on && styles.templateOn,
        pressed && !on && styles.pressed,
      ]}
    >
      <View style={styles.page} aria-hidden>
        {template === "moderne" ? (
          <View style={[styles.band, { backgroundColor: color }]} />
        ) : (
          <View style={styles.pageHead}>
            <View style={[styles.pageTitle, { backgroundColor: color }]} />
            {template === "classique" ? (
              <View style={[styles.rule, { backgroundColor: color }]} />
            ) : null}
          </View>
        )}
        <View
          style={[
            styles.tableHead,
            template === "moderne"
              ? { backgroundColor: color }
              : { borderBottomWidth: 1, borderBottomColor: colors["border-strong"] },
          ]}
        />
        <View style={[styles.tableLines, template === "compact" && styles.tableLinesCompact]}>
          {Array.from({ length: lines }, (_, i) => (
            <View
              key={i}
              style={[
                styles.line,
                template === "compact" && styles.lineCompact,
                { width: `${90 - (i % 3) * 18}%` },
              ]}
            />
          ))}
        </View>
      </View>
      <Text style={[styles.templateName, on && styles.templateNameOn]}>
        {td.templates[template].name}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.75 },
  templates: { flexDirection: "row", gap: spacing(2.5) },
  template: {
    flex: 1,
    alignItems: "center",
    gap: spacing(2),
    paddingTop: spacing(3),
    paddingBottom: spacing(2.5),
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  templateOn: { borderWidth: 2, borderColor: colors.foreground },
  templateName: { fontFamily: font.semibold, fontSize: 14, color: colors.label },
  templateNameOn: { fontFamily: font.bold, color: colors.foreground },
  page: {
    width: 62,
    height: 86,
    overflow: "hidden",
    borderRadius: 4,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  band: { height: 14 },
  pageHead: { paddingHorizontal: 6, paddingTop: 7, gap: 3 },
  pageTitle: { width: 22, height: 4, borderRadius: 1 },
  rule: { height: 1 },
  tableHead: { marginHorizontal: 6, height: 5, borderRadius: 1 },
  tableLines: { paddingHorizontal: 6, gap: 5 },
  tableLinesCompact: { gap: 3 },
  line: { height: 3, borderRadius: 1, backgroundColor: colors["border-strong"] },
  lineCompact: { height: 2 },
  colors: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2.5) },
  color: {
    flexBasis: "47%",
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    minHeight: 48,
    paddingHorizontal: spacing(3),
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  colorOn: { borderWidth: 2, borderColor: colors.foreground },
  swatch: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  colorName: { flexShrink: 1, fontFamily: font.medium, fontSize: 14, color: colors.label },
  colorNameOn: { fontFamily: font.bold, color: colors.foreground },
  logoRow: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  logoBox: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  logo: { width: 52, height: 52 },
  logoText: { flex: 1, gap: 2 },
  logoName: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  logoHint: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  logoButton: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: spacing(3.5),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  logoButtonText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  counter: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
});

export default withTeamPermission("money", DocumentScreen);
