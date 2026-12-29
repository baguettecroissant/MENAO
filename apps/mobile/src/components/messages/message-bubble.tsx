import { REVIEW_REPORT_LIMITS } from "@menao/core";
import { messageReportSchema } from "@menao/validation";
import * as WebBrowser from "expo-web-browser";
import { FileText } from "lucide-react-native";
import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { z } from "zod";
import { PhotoViewer } from "@/components/photo-viewer";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { reportMessage, type ConversationMessage } from "@/lib/messages";
import { NoteBubble, PhotosRequestCard, SlotsCard, VoiceMessage } from "./rich";
import { Button, Notice, TextField } from "@/ui";
import { useInk } from "@/ui/ink";
import { theme } from "@/ui/theme";

const t = fr.messages;
const { colors, font, radius, spacing } = theme;

/**
 * Un message de la conversation (F-40) : les siens à droite, ceux de l'artisan à gauche, heure et
 * « Lu » sous son dernier message lu. Les photos s'ouvrent en grand, les PDF dans le navigateur
 * (URL signées). Refonte « Nette » (lot 4) : ses bulles en bleu nuit (coin bas droit moins
 * arrondi), les bulles reçues blanches bordées (coin bas gauche), photos en vignettes arrondies.
 * « Signaler ce message » s'ouvre d'un appui long sur une bulle reçue (action VoiceOver
 * « Signaler ce message ») au lieu d'un lien sous chaque bulle (F-239).
 * TODO(legal) : vérifier qu'un signalement par appui long reste « facile d'accès » au sens du DSA
 * (art. 16) ; sinon, remettre un lien visible.
 */
export function MessageBubble({
  message: m,
  showRead,
  chantierId = "",
  forClient = false,
  locked = false,
  otherName = "",
  onChange,
  onSend,
  onBlock,
}: {
  message: ConversationMessage;
  /** Son dernier message lu par l'artisan. */
  showRead: boolean;
  /** Messagerie riche (F-331) : créneaux à choisir et photos demandées, côté client. */
  chantierId?: string;
  forClient?: boolean;
  /** Écriture fermée : créneaux et photos demandées se lisent, sans réponse possible. */
  locked?: boolean;
  otherName?: string;
  onChange?: () => void;
  onSend?: (body: string) => void;
  /** « Bloquer … » à côté du signalement (F-344) ; absent si la personne ne peut pas bloquer. */
  onBlock?: () => void;
}) {
  const [reporting, setReporting] = useState(false);
  const reportable = !m.mine && !m.hidden && m.kind !== "note";
  if (m.kind === "note") return <NoteBubble message={m} />;
  const rich =
    m.hidden || !onChange ? null : m.kind === "creneaux" ? (
      <SlotsCard
        message={m}
        forClient={forClient}
        locked={locked}
        onChange={onChange}
        onSend={(body) => onSend?.(body)}
      />
    ) : m.kind === "demande_photos" ? (
      <PhotosRequestCard
        message={m}
        chantierId={chantierId}
        forClient={forClient}
        locked={locked}
        onChange={onChange}
      />
    ) : null;
  const openReport = () => {
    haptic.tap();
    setReporting(true);
  };
  return (
    <View style={[styles.item, m.mine ? styles.mine : styles.theirs]}>
      {m.author ? <Text style={styles.author}>{m.author}</Text> : null}
      {reportable ? (
        <Pressable
          onLongPress={openReport}
          delayLongPress={350}
          accessibilityActions={[{ name: "report", label: t.report }]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === "report") openReport();
          }}
        >
          {rich ?? <Content message={m} />}
        </Pressable>
      ) : (
        (rich ?? <Content message={m} />)
      )}
      <Text style={styles.time}>
        {m.time}
        {showRead ? ` · ${t.read}` : ""}
      </Text>
      {reporting ? (
        <ReportMessage
          messageId={m.id}
          otherName={otherName}
          onBlock={onBlock}
          onCancel={() => setReporting(false)}
        />
      ) : null}
    </View>
  );
}

function Content({ message: m }: { message: ConversationMessage }) {
  const ink = useInk();
  if (m.hidden) {
    return (
      <View style={styles.hidden}>
        <Text style={styles.hiddenText}>{t.hidden}</Text>
      </View>
    );
  }
  const mine = [styles.bubbleMine, { backgroundColor: ink }];
  if (m.kind === "vocal") return <VoiceMessage message={m} />;
  if (m.kind === "photo" && m.url) return <PhotoMessage url={m.url} />;
  if (m.kind === "fichier" && m.url) {
    const url = m.url;
    return (
      <Pressable
        role="link"
        aria-label={t.openFile}
        onPress={() => WebBrowser.openBrowserAsync(url)}
        style={[styles.bubble, styles.file, m.mine ? mine : styles.bubbleTheirs]}
      >
        <FileText size={16} color={m.mine ? colors["primary-foreground"] : colors.foreground} />
        <Text style={[styles.bubbleText, m.mine && styles.bubbleTextMine, styles.fileText]}>
          {t.file}
        </Text>
      </Pressable>
    );
  }
  return (
    <View style={[styles.bubble, m.mine ? mine : styles.bubbleTheirs]}>
      <Text selectable style={[styles.bubbleText, m.mine && styles.bubbleTextMine]}>
        {m.body}
      </Text>
    </View>
  );
}

/** Photo envoyée : ouverte en grand d'un appui. */
function PhotoMessage({ url }: { url: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        role="button"
        aria-label={t.openPhoto}
        onPress={() => setOpen(true)}
        style={styles.photoFrame}
      >
        <Image source={{ uri: url }} style={styles.photo} resizeMode="cover" alt="" />
      </Pressable>
      <PhotoViewer photos={[url]} index={open ? 0 : null} onClose={() => setOpen(false)} />
    </>
  );
}

/** « Signaler ce message » : motif transmis à l'équipe MENAO (ticket « Message signalé »). */
function ReportMessage({
  messageId,
  otherName,
  onBlock,
  onCancel,
}: {
  messageId: string;
  otherName: string;
  onBlock?: () => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit() {
    const parsed = messageReportSchema.safeParse({ reason });
    if (!parsed.success) {
      setError(z.flattenError(parsed.error).fieldErrors.reason?.[0]);
      return;
    }
    setError(undefined);
    setFailure(null);
    setPending(true);
    const failed = await reportMessage(messageId, parsed.data.reason);
    setPending(false);
    if (failed) return setFailure(failed);
    setSent(true);
  }

  const blockButton = onBlock ? (
    <Button label={t.block.action(otherName)} variant="danger" onPress={onBlock} />
  ) : null;
  if (sent) {
    return (
      <>
        <Notice tone="success">{t.reportSent}</Notice>
        {blockButton}
      </>
    );
  }
  return (
    <View style={styles.report}>
      <Text style={styles.reportTitle}>{t.report}</Text>
      <TextField
        label={t.reportLabel}
        hint={t.reportHint}
        value={reason}
        onChangeText={(value) => {
          setReason(value);
          setError(undefined);
        }}
        maxLength={REVIEW_REPORT_LIMITS.max}
        multiline
        error={error}
      />
      {failure ? <Notice tone="error">{failure}</Notice> : null}
      <Button label={t.reportSubmit} onPress={submit} loading={pending} />
      {blockButton}
      <Button label={t.reportCancel} variant="ghost" onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  author: { fontFamily: font.medium, fontSize: 12, color: colors["muted-foreground"] },
  item: { maxWidth: "82%", gap: spacing(1) },
  mine: { alignSelf: "flex-end", alignItems: "flex-end" },
  theirs: { alignSelf: "flex-start", alignItems: "flex-start" },
  bubble: {
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: spacing(2.5),
  },
  bubbleMine: { borderBottomRightRadius: 6 },
  bubbleTheirs: {
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  bubbleText: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.foreground },
  bubbleTextMine: { color: colors["primary-foreground"] },
  file: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    minHeight: theme.touchTarget,
  },
  fileText: { fontFamily: font.medium, textDecorationLine: "underline" },
  photoFrame: { overflow: "hidden", borderRadius: 14, backgroundColor: colors.border },
  photo: { width: 200, height: 150 },
  hidden: {
    borderRadius: radius.card,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors["border-strong"],
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(2.5),
  },
  hiddenText: {
    fontFamily: font.regular,
    fontSize: 14,
    fontStyle: "italic",
    color: colors["muted-foreground"],
  },
  time: { fontFamily: font.regular, fontSize: 12, color: colors["muted-foreground"] },
  reportTitle: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  report: {
    width: 288,
    maxWidth: "100%",
    gap: spacing(2),
    borderRadius: radius.input,
    backgroundColor: colors.surface,
    padding: spacing(3),
  },
});
