import {
  DOCUMENT_TEMPLATES,
  parisToday,
  type DocumentStyle,
  type DocumentTemplate,
  type QuoteRetention,
} from "@menao/core";
import { sampleQuoteData, type QuotePdfData } from "@menao/documents";
import type { PreviewLogo, PreviewPage } from "@menao/documents/preview";
import { StatusBar } from "expo-status-bar";
import { Eye, X } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Image as SvgImage, Line, Rect, Text as SvgText } from "react-native-svg";
import { fr } from "@/i18n/fr";
import { useDismissable } from "@/lib/dismiss-sheets";
import { haptic } from "@/lib/haptics";
import { pageHeightFor, svgShapes, visiblePage } from "@/lib/preview-svg";
import type { QuoteSettings } from "@/lib/quote-settings";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

/**
 * Aperçu fidèle du devis (lot 116, F-307, maquette « Sur téléphone ») : le devis d'exemple avec
 * les réglages en cours, dessiné comme le PDF (`previewQuote` de @menao/documents) puis affiché en
 * SVG. pdf-lib n'est chargé qu'au premier dessin (liste des réglages, ou ouverture de l'aperçu
 * d'un bloc), par import dynamique : jamais au démarrage de l'application.
 */

const t = fr.proQuoteSettings;
const { colors, font, radius, spacing } = theme;

/** Police du PDF ; le téléphone qui ne l'a pas prend la sienne (mêmes positions). */
const PDF_FONT = "Helvetica";
/** Papier de la page, blanc comme le PDF. */
const PAPER = "#ffffff";

/** Réglages qui changent le devis d'exemple. */
export type PreviewInput = {
  issuer: QuotePdfData["issuer"];
  vatBp: number | null;
  validityDays: number;
  note: string;
  depositPercent: number;
  startPercent: number;
  style: DocumentStyle;
  logo: { path: string; url: string } | null;
  /** Retenue de garantie par défaut (F-308), citée sur le devis d'exemple. */
  retention?: QuoteRetention;
};

/** Réglages enregistrés, remplacés par ceux en cours de saisie dans un bloc. */
export function previewInputFrom(
  data: QuoteSettings,
  current: Partial<PreviewInput> = {},
): PreviewInput {
  return {
    issuer: data.issuer,
    vatBp: data.vatExempt ? null : data.defaultVatBp,
    validityDays: data.validityDays,
    note: data.note,
    depositPercent: data.schedule.deposit,
    startPercent: data.schedule.start,
    style: data.style,
    logo: data.logo,
    retention: data.retention ?? null,
    ...current,
  };
}

type PreviewModule = typeof import("@menao/documents/preview");
let previewModule: Promise<PreviewModule> | null = null;
const logoSizes = new Map<string, Promise<PreviewLogo | null>>();

/** Dimensions du logo, lues une fois par adresse ; null s'il ne se lit pas (pas de logo). */
function logoSize(url: string | undefined): Promise<PreviewLogo | null> {
  if (!url) return Promise.resolve(null);
  let size = logoSizes.get(url);
  if (!size) {
    size = Image.getSize(url)
      .then(({ width, height }) => (width > 0 && height > 0 ? { width, height } : null))
      .catch(() => {
        // Lecture ratée (réseau) : retentée au prochain dessin.
        logoSizes.delete(url);
        return null;
      });
    logoSizes.set(url, size);
  }
  return size;
}

/** Pause avant de redessiner pendant qu'on règle (frappe dans la note, par exemple). */
const REDRAW_DELAY_MS = 150;

/**
 * Pages du devis d'exemple pour ces réglages ; `null` : rien à dessiner (aperçu fermé). Les pages
 * précédentes restent affichées pendant qu'on redessine.
 */
export function useQuotePreview(input: PreviewInput | null): {
  pages: PreviewPage[] | null;
  failed: boolean;
} {
  const [pages, setPages] = useState<PreviewPage[] | null>(null);
  const [failed, setFailed] = useState(false);
  // Le logo compte par son chemin : son lien signé peut changer sans que l'image change.
  const key = input ? JSON.stringify({ ...input, logo: input.logo?.path ?? null }) : null;
  const drawn = pages !== null;
  useEffect(() => {
    if (!input) return;
    let active = true;
    const timer = setTimeout(
      () => {
        previewModule ??= import("@menao/documents/preview");
        Promise.all([previewModule, logoSize(input.logo?.url)])
          .then(([{ previewQuote }, logo]) =>
            previewQuote(
              sampleQuoteData({
                issuer: input.issuer,
                vatBp: input.vatBp,
                validityDays: input.validityDays,
                note: input.note.trim(),
                depositPercent: input.depositPercent,
                startPercent: input.startPercent,
                style: input.style,
                retention: input.retention ?? null,
                today: parisToday(),
              }),
              logo,
            ),
          )
          .then((next) => {
            if (!active) return;
            setPages(next);
            setFailed(false);
          })
          .catch(() => {
            if (active) setFailed(true);
          });
      },
      drawn ? REDRAW_DELAY_MS : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // `key` résume `input` : on ne redessine que si les réglages changent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { pages, failed };
}

/** Une page A4 du devis, à `width` points d'écran, telle que le PDF la dessine. */
export function PreviewPageSvg({
  page,
  width,
  logoUrl,
}: {
  page: PreviewPage;
  width: number;
  logoUrl: string | null;
}) {
  const shapes = useMemo(() => svgShapes(page), [page]);
  return (
    <Svg
      width={width}
      height={pageHeightFor(page, width)}
      viewBox={`0 0 ${page.width} ${page.height}`}
    >
      <Rect x={0} y={0} width={page.width} height={page.height} fill={PAPER} />
      {shapes.map((shape) => {
        switch (shape.kind) {
          case "text":
            return (
              <SvgText
                // Un texte droit ne reprend jamais la case d'un texte incliné (le filigrane) :
                // react-native-svg lui laisserait l'inclinaison quand on change de modèle.
                key={shape.transform ? `${shape.key}-incline` : shape.key}
                x={shape.x}
                y={shape.y}
                fontSize={shape.fontSize}
                fontFamily={PDF_FONT}
                fontWeight={shape.bold ? "bold" : "normal"}
                fill={shape.fill}
                opacity={shape.opacity}
                transform={shape.transform}
              >
                {shape.text}
              </SvgText>
            );
          case "rect":
            return (
              <Rect
                key={shape.key}
                x={shape.x}
                y={shape.y}
                width={shape.width}
                height={shape.height}
                fill={shape.fill}
                stroke={shape.stroke}
                strokeWidth={shape.strokeWidth}
              />
            );
          case "line":
            return (
              <Line
                key={shape.key}
                x1={shape.x1}
                y1={shape.y1}
                x2={shape.x2}
                y2={shape.y2}
                stroke={shape.stroke}
                strokeWidth={shape.strokeWidth}
              />
            );
          case "image":
            return logoUrl ? (
              <SvgImage
                key={shape.key}
                x={shape.x}
                y={shape.y}
                width={shape.width}
                height={shape.height}
                href={{ uri: logoUrl }}
                preserveAspectRatio="xMidYMid meet"
              />
            ) : null;
        }
      })}
    </Svg>
  );
}

/** Papier blanc d'une page (vignette, plein écran) ; page vide pendant le premier dessin. */
function Paper({
  page,
  width,
  logoUrl,
  label,
}: {
  page: PreviewPage | null;
  width: number;
  logoUrl: string | null;
  label?: string;
}) {
  const height = page ? pageHeightFor(page, width) : (width * 842) / 595;
  return (
    <View
      role="img"
      aria-label={label}
      style={[styles.paper, { width, height }]}
      pointerEvents="none"
    >
      {page ? <PreviewPageSvg page={page} width={width} logoUrl={logoUrl} /> : null}
    </View>
  );
}

/** Bouton sombre « Voir l'aperçu » (carte de la liste des blocs, barre du bas des blocs). */
function OpenButton({ onPress, tall = false }: { onPress: () => void; tall?: boolean }) {
  return (
    <Tappable
      role="button"
      aria-label={t.preview.open}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      scaleTo={0.98}
      style={[styles.open, tall ? styles.openTall : null]}
    >
      <Eye size={tall ? 19 : 15} color={colors["primary-foreground"]} strokeWidth={2.2} />
      <Text style={[styles.openText, tall ? styles.openTextTall : null]}>{t.preview.open}</Text>
    </Tappable>
  );
}

/** Carte « Votre devis, tel quel » : vignette de la première page et « Voir l'aperçu ». */
export function PreviewCard({
  pages,
  failed,
  logoUrl,
  onOpen,
}: {
  pages: PreviewPage[] | null;
  failed: boolean;
  logoUrl: string | null;
  onOpen: () => void;
}) {
  const first = pages?.[0] ?? null;
  return (
    <View style={styles.card}>
      <Pressable onPress={onOpen} aria-label={t.preview.open}>
        <Paper
          page={first}
          width={77}
          logoUrl={logoUrl}
          label={pages ? t.preview.pageLabel(1, pages.length) : t.preview.loading}
        />
      </Pressable>
      <View style={styles.cardText}>
        <Text style={styles.cardTitle}>{t.preview.cardTitle}</Text>
        <Text style={styles.cardLead}>{failed ? t.preview.error : t.preview.cardLead}</Text>
        <OpenButton onPress={onOpen} />
      </View>
    </View>
  );
}

/** Barre du bas des blocs, comme sur les autres fiches : le bouton ne couvre jamais un réglage. */
export function PreviewBar({ onPress }: { onPress: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom + spacing(3) }]}>
      <OpenButton onPress={onPress} tall />
    </View>
  );
}

/**
 * Aperçu plein écran sur fond sombre : la vraie page, zoomable au pincement (iOS) ou à faire
 * défiler, « page n sur N », et les trois modèles en bas, qui changent (et enregistrent) le modèle.
 */
export function QuotePreviewModal({
  visible,
  onClose,
  pages,
  failed,
  logoUrl,
  template,
  onTemplate,
}: {
  visible: boolean;
  onClose: () => void;
  pages: PreviewPage[] | null;
  failed: boolean;
  logoUrl: string | null;
  template: DocumentTemplate;
  onTemplate: (template: DocumentTemplate) => void;
}) {
  useDismissable(visible, onClose);
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const [current, setCurrent] = useState(1);
  const [viewport, setViewport] = useState(0);
  const width = screenWidth - spacing(6);
  const first = pages?.[0];
  const pageHeight = first ? pageHeightFor(first, width) : (width * 842) / 595;
  const total = pages?.length ?? 1;
  const page = Math.min(current, total);
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      {visible ? <StatusBar style="light" /> : null}
      <View style={[styles.dark, { paddingTop: insets.top }]}>
        <View style={styles.top}>
          <Pressable
            role="button"
            aria-label={t.preview.close}
            onPress={onClose}
            hitSlop={8}
            style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
          >
            <X size={22} color={colors["primary-foreground"]} strokeWidth={2.2} />
          </Pressable>
          <Text role="heading" style={styles.topTitle} numberOfLines={1}>
            {t.preview.title}
          </Text>
          <View style={styles.close} />
        </View>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.pages}
          maximumZoomScale={3}
          minimumZoomScale={1}
          bouncesZoom
          centerContent
          scrollEventThrottle={32}
          onLayout={(e) => setViewport(e.nativeEvent.layout.height)}
          onScroll={(e) =>
            setCurrent(
              visiblePage({
                offsetY: e.nativeEvent.contentOffset.y,
                viewport,
                zoom: e.nativeEvent.zoomScale ?? 1,
                pageHeight,
                gap: spacing(3),
                total,
              }),
            )
          }
        >
          {pages ? (
            pages.map((p, i) => (
              <Paper
                key={i}
                page={p}
                width={width}
                logoUrl={logoUrl}
                label={t.preview.pageLabel(i + 1, pages.length)}
              />
            ))
          ) : (
            <View style={[styles.waiting, { width, height: pageHeight }]}>
              {failed ? (
                <Text style={styles.failed}>{t.preview.error}</Text>
              ) : (
                <ActivityIndicator color={colors.primary} accessibilityLabel={t.preview.loading} />
              )}
            </View>
          )}
        </ScrollView>
        <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing(3) }]}>
          <Text style={styles.hint} aria-live="polite">
            {Platform.OS === "ios" ? t.preview.pinch(page, total) : t.preview.pageOf(page, total)}
          </Text>
          <View role="radiogroup" aria-label={t.preview.templatesLabel} style={styles.templates}>
            {DOCUMENT_TEMPLATES.map((value) => {
              const on = value === template;
              return (
                <Pressable
                  key={value}
                  role="radio"
                  aria-checked={on}
                  aria-label={t.document.templates[value].name}
                  onPress={() => {
                    if (on) return;
                    haptic.select();
                    onTemplate(value);
                  }}
                  style={({ pressed }) => [
                    styles.template,
                    on && styles.templateOn,
                    pressed && styles.closePressed,
                  ]}
                >
                  <Text style={[styles.templateText, on && styles.templateTextOn]}>
                    {t.document.templates[value].name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

/**
 * Aperçu plein écran d'un bloc : le devis n'est dessiné qu'à l'ouverture (pdf-lib chargé à ce
 * moment-là), avec les réglages en cours, même pas encore enregistrés.
 */
export function PreviewSheet({
  input,
  open,
  onClose,
  onTemplate,
}: {
  input: PreviewInput;
  open: boolean;
  onClose: () => void;
  onTemplate: (template: DocumentTemplate) => void;
}) {
  const { pages, failed } = useQuotePreview(open ? input : null);
  return (
    <QuotePreviewModal
      visible={open}
      onClose={onClose}
      pages={pages}
      failed={failed}
      logoUrl={input.logo?.url ?? null}
      template={input.style.template}
      onTemplate={onTemplate}
    />
  );
}

const styles = StyleSheet.create({
  paper: {
    overflow: "hidden",
    borderRadius: 3,
    backgroundColor: PAPER,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors["border-strong"],
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    padding: spacing(3),
    borderRadius: 20,
    // Grège de la maquette : la page blanche s'en détache.
    backgroundColor: "#e9e6dd",
  },
  cardText: { flex: 1, alignItems: "flex-start", gap: spacing(1.5) },
  cardTitle: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  cardLead: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  open: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    height: 36,
    paddingHorizontal: spacing(3),
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
  },
  openTall: { height: 50, justifyContent: "center", gap: spacing(2.5) },
  openText: { fontFamily: font.semibold, fontSize: 13.5, color: colors["primary-foreground"] },
  openTextTall: { fontSize: 16.5 },
  bar: {
    paddingHorizontal: spacing(4),
    paddingTop: spacing(3),
    backgroundColor: colors.paper,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  dark: { flex: 1, backgroundColor: colors.foreground },
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    paddingHorizontal: spacing(2),
    paddingVertical: spacing(1.5),
  },
  close: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  closePressed: { opacity: 0.7 },
  topTitle: {
    flex: 1,
    textAlign: "center",
    fontFamily: font.bold,
    fontSize: 15,
    color: colors["primary-foreground"],
  },
  scroll: { flex: 1 },
  pages: { alignItems: "center", gap: spacing(3), padding: spacing(3) },
  waiting: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 3,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  failed: {
    fontFamily: font.medium,
    fontSize: 14,
    color: colors["primary-foreground"],
    textAlign: "center",
    paddingHorizontal: spacing(6),
  },
  bottom: { alignItems: "center", gap: spacing(2.5), paddingTop: spacing(3) },
  hint: { fontFamily: font.regular, fontSize: 12.5, color: "rgba(255, 255, 255, 0.75)" },
  templates: { flexDirection: "row", gap: spacing(1.5) },
  template: {
    paddingHorizontal: spacing(3.5),
    paddingVertical: spacing(2),
    borderRadius: radius.pill,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
  },
  templateOn: { backgroundColor: colors.surface },
  templateText: { fontFamily: font.semibold, fontSize: 13.5, color: colors["primary-foreground"] },
  templateTextOn: { color: colors.foreground },
});
