import {
  appendDictation,
  ARTISAN_NOTE_MAX_LENGTH,
  ARTISAN_NOTE_MAX_PHOTOS,
  type ArtisanNote,
  type ArtisanNoteLink,
} from "@menao/core";
import { router, useLocalSearchParams } from "expo-router";
import {
  Camera,
  ChevronRight,
  FolderInput,
  HardHat,
  Trash2,
  UserRound,
  X,
} from "lucide-react-native";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Text,
  type TextInputInstance,
  View,
} from "react-native";
import { SHEET_CLOSED_MS } from "@/components/bottom-sheet";
import { DictationButton } from "@/components/dictation-button";
import { PhotoViewer } from "@/components/photo-viewer";
import { FicheButton, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { NoteLinkSheet } from "@/components/pro/note-link-sheet";
import { fr } from "@/i18n/fr";
import { choosePhotoSource, pickPhotos, type PickedPhoto } from "@/lib/photos";
import { deleteNote, loadNotes, NOTES_KEY, saveNote } from "@/lib/pro-notes";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Tappable, toast } from "@/ui";
import { FramedInput } from "@/ui/framed-input";
import { theme } from "@/ui/theme";

const t = fr.proNotes;
const { colors, font, radius, spacing } = theme;

/** Texte qui n'a pas pu partir en quittant l'écran (réseau coupé) : rendu à la réouverture. */
const unsent = new Map<string, string>();

type Params = {
  id?: string;
  chantier?: string;
  client?: string;
  titre?: string;
  detail?: string;
};

/** Une note du carnet (F-481) : `id` pour en rouvrir une, sinon une nouvelle, rangée ou non. */
export default function NoteScreen() {
  const params = useLocalSearchParams<Params>();
  const [notebook] = useFocusData(loadNotes, undefined, NOTES_KEY);
  if (!params.id) {
    const id = params.chantier ?? params.client;
    return (
      <NoteEditor
        note={null}
        urls={{}}
        link={
          id
            ? {
                kind: params.chantier ? "chantier" : "client",
                id,
                title: params.titre || "",
                detail: params.detail || null,
              }
            : null
        }
      />
    );
  }
  if (notebook === undefined) return <FicheSkeleton title={t.one} />;
  const note = notebook?.notes.find((n) => n.id === params.id);
  return note ? (
    <NoteEditor key={note.id} note={note} urls={notebook?.urls ?? {}} link={note.link} />
  ) : (
    <FicheScreen title={t.one}>
      <Notice tone="error">{notebook ? t.gone : fr.errors.generic}</Notice>
    </FicheScreen>
  );
}

function NoteEditor({
  note: opened,
  urls,
  link: initialLink,
}: {
  note: ArtisanNote | null;
  urls: Record<string, string>;
  link: ArtisanNoteLink | null;
}) {
  // La note telle qu'ouverte : une relecture en arrière-plan ne change rien à la saisie.
  const [note] = useState(opened);
  const [start] = useState(initialLink);
  const slot = note?.id ?? "nouvelle";
  const [savedId, setSavedId] = useState(note?.id ?? null);
  const [text, setText] = useState(() => unsent.get(slot) ?? note?.text ?? "");
  const [link, setLink] = useState(initialLink);
  const [added, setAdded] = useState<PickedPhoto[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  const [viewed, setViewed] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const field = useRef<TextInputInstance>(null);
  // Ouverte depuis le menu « + », la feuille qui se referme prend le curseur : il est donné après elle
  // (avec `autoFocus`, le champ se croit déjà actif et ne le reprend plus).
  useEffect(() => {
    if (opened) return;
    const timer = setTimeout(() => field.current?.focus(), SHEET_CLOSED_MS + 120);
    return () => clearTimeout(timer);
  }, [opened]);
  /** Gardée ou supprimée : rien à enregistrer en partant. */
  const done = useRef(false);

  const photos = [
    ...(note?.photos ?? [])
      .filter((p) => !removed.includes(p.id))
      .map((p) => ({
        key: p.id,
        uri: urls[p.path] ?? null,
        drop: () => setRemoved((r) => [...r, p.id]),
      })),
    ...added.map((p) => ({
      key: p.uri,
      uri: p.uri as string | null,
      drop: () => setAdded((list) => list.filter((x) => x !== p)),
    })),
  ];
  const visible = photos.flatMap((p) => (p.uri ? [p.uri] : []));
  const filled = text.trim() !== "" || photos.length > 0;
  const dirty =
    text.trim() !== (note?.text ?? "").trim() ||
    link?.id !== start?.id ||
    added.length > 0 ||
    removed.length > 0;
  const draft = { id: savedId, text, link, added, removed };

  async function save() {
    setSaving(true);
    setError(null);
    const saved = await saveNote(draft);
    setSaving(false);
    if (saved.error) {
      setSavedId(saved.id);
      setAdded(saved.failed);
      if (saved.id) setRemoved([]);
      return setError(saved.error);
    }
    done.current = true;
    unsent.delete(slot);
    router.back();
  }

  // Quitter l'écran garde ce qui vient d'être écrit, comme le tiroir du site.
  const leave = useEffectEvent(() => {
    if (done.current || saving || !dirty || !filled) return;
    unsent.set(slot, text);
    void saveNote(draft).then((saved) => {
      if (saved.error) return toast.error(saved.error);
      unsent.delete(slot);
      toast.success(t.kept);
    });
  });
  useEffect(() => () => leave(), []);

  async function addPhotos() {
    const source = await choosePhotoSource(t.photo);
    if (!source) return;
    const picked = await pickPhotos(source, ARTISAN_NOTE_MAX_PHOTOS - photos.length);
    if ("error" in picked) return setError(picked.error);
    setError(null);
    setAdded((list) => [...list, ...picked.photos]);
  }

  function remove() {
    if (!note) return;
    Alert.alert(t.deleteAsk, undefined, [
      { text: t.keep, style: "cancel" },
      {
        text: t.deleteConfirm,
        style: "destructive",
        onPress: () =>
          void deleteNote(note.id).then((refused) => {
            if (refused) return setError(refused);
            done.current = true;
            unsent.delete(slot);
            router.back();
          }),
      },
    ]);
  }

  const LinkIcon = link?.kind === "client" ? UserRound : HardHat;
  return (
    <FicheScreen
      title={note ? t.one : t.newTitle}
      footer={
        <FicheButton
          label={t.save}
          tall
          loading={saving}
          disabled={!filled || (note !== null && !dirty)}
          onPress={() => void save()}
        />
      }
    >
      <View style={styles.paper}>
        <FramedInput
          aria-label={t.fieldLabel}
          value={text}
          onChangeText={setText}
          placeholder={t.placeholder}
          placeholderTextColor={colors["subtle-foreground"]}
          maxLength={ARTISAN_NOTE_MAX_LENGTH}
          multiline
          scrollEnabled={false}
          inputRef={field}
          frame={null}
          style={styles.input}
        />
        {photos.length > 0 ? (
          <View style={styles.photos}>
            {photos.map((p, at) => (
              <View key={p.key}>
                <Pressable
                  role="button"
                  aria-label={t.seePhoto(at + 1)}
                  onPress={() => p.uri && setViewed(visible.indexOf(p.uri))}
                >
                  {p.uri ? (
                    <Image source={{ uri: p.uri }} style={styles.photo} alt="" />
                  ) : (
                    <View style={styles.photo} />
                  )}
                </Pressable>
                <Pressable
                  role="button"
                  aria-label={t.removePhoto(at + 1)}
                  hitSlop={8}
                  onPress={p.drop}
                  style={styles.drop}
                >
                  <X size={16} color={colors.foreground} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
        {link ? (
          <View style={styles.link}>
            <LinkIcon size={17} color={colors.ink} />
            <Text style={styles.linkText} numberOfLines={1}>
              {[link.title, link.detail].filter(Boolean).join(", ")}
            </Text>
            <Pressable
              role="button"
              aria-label={t.unlink}
              hitSlop={8}
              onPress={() => setLink(null)}
              style={styles.unlink}
            >
              <X size={17} color={colors.ink} />
            </Pressable>
          </View>
        ) : null}
        <View style={styles.tools}>
          <DictationButton
            texts={t.dictation}
            onError={setError}
            onText={(said) => setText((current) => appendDictation(current, said))}
          />
          {photos.length < ARTISAN_NOTE_MAX_PHOTOS ? (
            <Tool icon={Camera} label={t.photo} onPress={() => void addPhotos()} />
          ) : null}
          <Tool
            icon={FolderInput}
            label={link ? t.linkChange : t.link}
            onPress={() => setPicking(true)}
          />
        </View>
      </View>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {note?.link?.kind === "chantier" && link?.id === note.link.id ? (
        <Tappable
          role="link"
          onPress={() => router.push(`/pro-chantier/${link.id}`)}
          scaleTo={0.985}
          style={styles.row}
        >
          <Text style={styles.rowText}>{t.openChantier}</Text>
          <ChevronRight size={20} color={colors["subtle-foreground"]} />
        </Tappable>
      ) : null}
      {note ? (
        <Pressable role="button" onPress={remove} style={styles.delete}>
          <Trash2 size={18} color={colors.danger} />
          <Text style={styles.deleteText}>{t.delete}</Text>
        </Pressable>
      ) : null}
      <NoteLinkSheet
        visible={picking}
        current={link}
        onClose={() => setPicking(false)}
        onPick={(next) => {
          setLink(next);
          setPicking(false);
        }}
      />
      <PhotoViewer photos={visible} index={viewed} onClose={() => setViewed(null)} />
    </FicheScreen>
  );
}

function Tool({
  icon: Icon,
  label,
  onPress,
}: {
  icon: typeof Camera;
  label: string;
  onPress: () => void;
}) {
  return (
    <Tappable role="button" onPress={onPress} scaleTo={0.97} style={styles.tool}>
      <Icon size={20} color={colors.foreground} />
      <Text style={styles.toolText}>{label}</Text>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  paper: {
    gap: spacing(3.5),
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: {
    minHeight: 130,
    fontFamily: font.regular,
    fontSize: 18,
    lineHeight: 27,
    textAlignVertical: "top",
    color: colors.foreground,
  },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: spacing(3) },
  photo: { width: 88, height: 88, borderRadius: 14, backgroundColor: colors.background },
  drop: {
    position: "absolute",
    top: -8,
    right: -8,
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    minHeight: 42,
    paddingLeft: 14,
    paddingRight: 6,
    borderRadius: radius.pill,
    backgroundColor: colors["primary-soft"],
  },
  linkText: { flex: 1, fontFamily: font.semibold, fontSize: 15, color: colors.ink },
  unlink: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  tools: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing(2) },
  tool: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
  },
  toolText: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  row: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rowText: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  delete: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(2),
  },
  deleteText: { fontFamily: font.semibold, fontSize: 16, color: colors.danger },
});
