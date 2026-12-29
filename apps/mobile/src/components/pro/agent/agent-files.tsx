import {
  agentFileTiles,
  type AgentAttachment,
  type AgentFile,
  type AgentFileTile,
} from "@menao/core";
import { Camera, FileText, Images, Play, TriangleAlert, X } from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { PhotoViewer } from "@/components/photo-viewer";
import { fr } from "@/i18n/fr";
import type { AgentFileSource } from "@/lib/agent-files";
import { signedUrlMap } from "@/lib/signed-urls";
import { theme } from "@/ui/theme";

const t = fr.proAgent.files;
const { colors, font, radius, spacing } = theme;

/** Choix de la pièce, au-dessus de la saisie : l'appareil photo d'abord, sur un chantier. */
export function FileMenu({ onPick }: { onPick: (source: AgentFileSource) => void }) {
  const item = (source: AgentFileSource, label: string, icon: ReactNode) => (
    <Pressable
      role="button"
      onPress={() => onPick(source)}
      style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
    >
      {icon}
      <Text style={styles.choiceText}>{label}</Text>
    </Pressable>
  );
  const icon = { size: 24, color: colors.primary };
  return (
    <View style={styles.menu}>
      {item("camera", t.photo, <Camera {...icon} />)}
      {item("library", t.library, <Images {...icon} />)}
      {item("document", t.document, <FileText {...icon} />)}
    </View>
  );
}

function DocumentTile({ name }: { name: string }) {
  return (
    <View style={styles.document}>
      <FileText size={20} color={colors.primary} />
      <Text numberOfLines={2} style={styles.documentName}>
        {name}
      </Text>
    </View>
  );
}

/** Pièces en préparation : aperçu, envoi, retrait. */
export function PendingFiles({
  list,
  onRemove,
}: {
  list: readonly AgentAttachment[];
  onRemove: (id: string) => void;
}) {
  if (list.length === 0) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.pending}
    >
      {list.map((a) => (
        <View key={a.id}>
          <View style={[styles.tile, a.status === "echec" && styles.failed]}>
            {a.kind === "document" ? (
              <DocumentTile name={a.name} />
            ) : a.url ? (
              <Image source={{ uri: a.url }} style={styles.image} alt={a.name} />
            ) : null}
            {a.status === "envoi" ? (
              <View role="status" aria-label={t.sending(a.name)} style={[styles.over, styles.busy]}>
                <ActivityIndicator color={colors["primary-foreground"]} />
              </View>
            ) : null}
            {a.status === "echec" ? (
              <View style={[styles.over, styles.wrong]}>
                <TriangleAlert size={20} color={colors.danger} />
              </View>
            ) : null}
          </View>
          <Pressable
            role="button"
            aria-label={t.remove(a.name)}
            hitSlop={10}
            onPress={() => onRemove(a.id)}
            style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
          >
            <X size={14} color={colors.surface} />
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

/** Pièces d'un message, au-dessus du texte ; un toucher les agrandit, un PDF s'ouvre. */
export function SentFiles({ files }: { files: readonly AgentFile[] }) {
  const [links, setLinks] = useState<ReadonlyMap<string, string>>(new Map());
  const [shown, setShown] = useState<AgentFileTile | null>(null);
  const missing = files.flatMap((f) => (f.url || !f.mime ? [] : [f.path])).join("\n");
  useEffect(() => {
    if (!missing) return;
    let alive = true;
    void signedUrlMap("assistant-files", missing.split("\n"))
      .then((map) => alive && setLinks(map))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [missing]);
  const urlOf = (f: AgentFile | undefined) => (f && (f.url ?? links.get(f.path))) ?? null;
  return (
    <View style={styles.sent}>
      {agentFileTiles(files).map((tile) => {
        const url = urlOf(tile.files[0]);
        const document = tile.kind === "document";
        return (
          <Pressable
            key={tile.key}
            role={document ? "link" : "button"}
            aria-label={document ? t.read(tile.name) : t.view(tile.name)}
            onPress={() => {
              if (!document) setShown(tile);
              else if (url) void Linking.openURL(url).catch(() => undefined);
            }}
            style={({ pressed }) => [
              styles.tile,
              !document && styles.large,
              pressed && styles.pressed,
            ]}
          >
            {document ? (
              <DocumentTile name={tile.name} />
            ) : url ? (
              <Image source={{ uri: url }} style={styles.image} alt="" />
            ) : null}
            {tile.kind === "video" ? (
              <View style={styles.over}>
                <View style={styles.play}>
                  <Play
                    size={14}
                    color={colors["primary-foreground"]}
                    fill={colors["primary-foreground"]}
                  />
                </View>
              </View>
            ) : null}
          </Pressable>
        );
      })}
      <PhotoViewer
        photos={(shown?.files ?? []).flatMap((f) => urlOf(f) ?? [])}
        index={shown ? 0 : null}
        onClose={() => setShown(null)}
      />
    </View>
  );
}

const TILE = 68;

const styles = StyleSheet.create({
  menu: { flexDirection: "row", gap: spacing(2) },
  choice: {
    flex: 1,
    minHeight: 80,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(1.5),
    borderRadius: 16,
    backgroundColor: colors.background,
  },
  choiceText: { fontFamily: font.semibold, fontSize: 13, color: colors.foreground },
  pressed: { opacity: 0.7 },
  // Place de la croix, qui dépasse de la vignette.
  pending: { gap: spacing(3), paddingTop: spacing(2), paddingRight: spacing(2) },
  tile: {
    width: TILE,
    height: TILE,
    overflow: "hidden",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  large: { width: 96, height: 96 },
  failed: { borderColor: colors.danger },
  image: { width: "100%", height: "100%" },
  document: { flex: 1, justifyContent: "space-between", padding: spacing(2) },
  documentName: {
    fontFamily: font.semibold,
    fontSize: 11,
    lineHeight: 14,
    color: colors.foreground,
  },
  over: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  busy: { backgroundColor: "rgba(17, 23, 40, 0.45)" },
  wrong: { backgroundColor: "rgba(255, 255, 255, 0.85)" },
  remove: {
    position: "absolute",
    top: -8,
    right: -8,
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.surface,
    backgroundColor: colors.ink,
  },
  sent: {
    maxWidth: "90%",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    alignSelf: "flex-end",
    gap: spacing(2),
  },
  play: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: "rgba(17, 23, 40, 0.7)",
  },
});
