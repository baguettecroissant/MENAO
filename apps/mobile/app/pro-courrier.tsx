import {
  addressFromText,
  appendDictation,
  LETTER_MAX,
  LETTER_RECIPIENT_MAX,
  LETTER_SUBJECT_MAX,
  parisToday,
  type Letter,
} from "@menao/core";
import { letterModel } from "@menao/documents";
import { router, useLocalSearchParams } from "expo-router";
import { Pencil, Share as ShareIcon, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Alert, View } from "react-native";
import { DictationButton } from "@/components/dictation-button";
import { LetterPaper } from "@/components/documents/letter-paper";
import { FicheButton, FicheLink, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { DateField, ToolField } from "@/components/pro/tools-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { sharePdf } from "@/lib/pdf";
import {
  deleteLetter,
  LETTERS_KEY,
  loadLetters,
  saveLetter,
  type LetterBox,
} from "@/lib/pro-letters";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proLetters;
const { spacing } = theme;

/** Un courrier (F-489) : la feuille telle qu'elle s'imprimera, ou ce qui s'écrit. */
function LetterScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  // Gardé, un nouveau courrier prend la place de sa saisie : l'écran repart de zéro.
  return <LetterView key={id ?? "nouveau"} id={id} />;
}

function LetterView({ id }: { id?: string }) {
  const [box, reload] = useFocusData(loadLetters, undefined, LETTERS_KEY);
  const [editing, setEditing] = useState(false);
  if (!id) return <LetterForm letter={null} onDone={(saved) => router.replace(open(saved))} />;
  if (box === undefined) return <FicheSkeleton title={t.one} />;
  const letter = box?.letters.find((l) => l.id === id);
  if (!box || !letter) {
    return (
      <FicheScreen title={t.one}>
        <Notice tone="error">{box ? t.gone : fr.errors.generic}</Notice>
      </FicheScreen>
    );
  }
  return editing ? (
    <LetterForm
      letter={letter}
      onDone={() => void reload().then(() => setEditing(false))}
      onCancel={() => setEditing(false)}
    />
  ) : (
    <OpenLetter letter={letter} box={box} onEdit={() => setEditing(true)} />
  );
}

export default withTeamPermission("money", LetterScreen);

const open = (id: string) => ({ pathname: "/pro-courrier" as const, params: { id } });

function OpenLetter({
  letter,
  box,
  onEdit,
}: {
  letter: Letter;
  box: LetterBox;
  onEdit: () => void;
}) {
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function share() {
    setSharing(true);
    setError(null);
    const shared = await sharePdf({ letterId: letter.id }, `Courrier-${letter.dated}`);
    setSharing(false);
    if (!shared) setError(t.pdfFailed);
  }
  const remove = () =>
    Alert.alert(t.deleteAsk, undefined, [
      { text: t.keep, style: "cancel" },
      {
        text: t.deleteConfirm,
        style: "destructive",
        onPress: () =>
          void deleteLetter(letter.id).then((refused) =>
            refused ? setError(refused) : router.back(),
          ),
      },
    ]);
  return (
    <FicheScreen
      title={t.one}
      footer={
        <View style={{ flexDirection: "row", gap: spacing(2.5) }}>
          <FicheButton
            label={t.edit}
            icon={Pencil}
            variant="secondary"
            tall
            grow
            onPress={onEdit}
          />
          <FicheButton
            label={t.pdf}
            icon={ShareIcon}
            tall
            grow
            loading={sharing}
            onPress={() => void share()}
          />
        </View>
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {letter.address.length === 0 ? <Notice tone="info">{t.noAddress}</Notice> : null}
      <LetterPaper
        model={letterModel({ letter, issuer: box.issuer, signataire: box.signataire })}
        logoUrl={box.logoUrl}
      />
      <FicheLink icon={Trash2} label={t.delete} tone="danger" onPress={remove} />
    </FicheScreen>
  );
}

function LetterForm({
  letter,
  onDone,
  onCancel,
}: {
  letter: Letter | null;
  onDone: (id: string) => void;
  onCancel?: () => void;
}) {
  const [recipient, setRecipient] = useState(letter?.recipient ?? "");
  const [address, setAddress] = useState((letter?.address ?? []).join("\n"));
  const [subject, setSubject] = useState(letter?.subject ?? "");
  const [body, setBody] = useState(letter?.body ?? "");
  const [dated, setDated] = useState(letter?.dated ?? parisToday(new Date()));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const filled = [recipient, subject, body].every((v) => v.trim());

  async function save() {
    setSaving(true);
    setError(null);
    const saved = await saveLetter({
      id: letter?.id ?? null,
      recipient,
      address: addressFromText(address),
      subject,
      body,
      dated,
      chantierId: letter?.chantierId ?? null,
      clientId: letter?.clientId ?? null,
    });
    setSaving(false);
    if ("error" in saved) return setError(saved.error);
    onDone(saved.id);
  }
  return (
    <FicheScreen
      title={letter ? t.editTitle : t.newTitle}
      footer={
        <View style={{ flexDirection: "row", gap: spacing(2.5) }}>
          {onCancel ? (
            <FicheButton label={t.cancel} variant="secondary" tall grow onPress={onCancel} />
          ) : null}
          <FicheButton
            label={t.save}
            tall
            grow
            loading={saving}
            disabled={!filled}
            onPress={() => void save()}
          />
        </View>
      }
    >
      <ToolField
        label={t.recipient}
        value={recipient}
        onChangeText={setRecipient}
        placeholder={t.recipientHint}
        maxLength={LETTER_RECIPIENT_MAX}
      />
      <ToolField
        label={t.address}
        value={address}
        onChangeText={setAddress}
        placeholder={t.addressHint}
        multiline
      />
      <ToolField
        label={t.subject}
        value={subject}
        onChangeText={setSubject}
        maxLength={LETTER_SUBJECT_MAX}
      />
      <DateField label={t.dated} date={dated} minDate="2020-01-01" onDate={setDated} />
      <ToolField
        label={t.body}
        value={body}
        onChangeText={setBody}
        placeholder={t.bodyHint}
        maxLength={LETTER_MAX}
        multiline
        tall
        scrollEnabled={false}
      />
      <View style={{ flexDirection: "row" }}>
        <DictationButton
          texts={t.dictation}
          onError={setError}
          onText={(words) => setBody((current) => appendDictation(current, words))}
        />
      </View>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </FicheScreen>
  );
}
