import { EXPENSE_TICKET_NOTE_MAX_LENGTH } from "@menao/core";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { ArrowRight, Camera, ImageIcon } from "lucide-react-native";
import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { FicheButton, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { SelectField, ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { allowAi } from "@/lib/ai-consent";
import { loadTicketChantiers, sendExpenseTicket } from "@/lib/expense-inbox";
import { pickPhotos, type PickedPhoto } from "@/lib/photos";
import { useTeamPosition } from "@/lib/team";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proTicket;
const { colors, font, spacing } = theme;

/**
 * « Envoyer un ticket » (lot 115 C, F-302, ADR 0495, maquette P115Boite) : le chef d'équipe ou
 * l'ouvrier photographie un ticket, choisit un de ses chantiers, ajoute un mot s'il veut, et
 * l'envoie au patron. Rien n'est lu ni affiché ici : ni montant, ni liste des dépenses, avant
 * comme après l'envoi. La pièce arrive chez le patron dans « À vérifier ».
 */
export default function TicketScreen() {
  const { chantier } = useLocalSearchParams<{ chantier?: string }>();
  const position = useTeamPosition();
  const [chantiers] = useFocusData(loadTicketChantiers);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // Le patron saisit ses dépenses lui-même (« Photo du ticket », rubrique Argent).
  if (position === "patron" || position === null) return <Redirect href="/pro" />;
  if (chantiers === undefined || position === undefined) return <FicheSkeleton title={t.title} />;

  const chantierId = chosen ?? (chantiers.some((c) => c.id === chantier) ? (chantier ?? "") : "");

  async function pick(source: "camera" | "library") {
    setFailure(null);
    const picked = await pickPhotos(source, 1);
    if ("error" in picked) return setFailure(picked.error);
    if (picked.photos[0]) setPhoto(picked.photos[0]);
  }

  async function send() {
    if (!photo) return setFailure(t.noPhoto);
    if (!chantierId) return setFailure(t.noChantier);
    setFailure(null);
    if (!(await allowAi())) return setFailure(fr.aiConsent.needed);
    setSending(true);
    const status = await sendExpenseTicket(photo, chantierId, note.trim());
    setSending(false);
    if (status === "rate_limited") return setFailure(t.rateLimited);
    if (status !== "ok") return setFailure(t.failed);
    toast.success(t.sent);
    router.back();
  }

  return (
    <FicheScreen
      title={t.title}
      footer={
        <>
          {failure ? <Notice tone="error">{failure}</Notice> : null}
          <FicheButton
            label={t.send}
            icon={ArrowRight}
            tall
            loading={sending}
            onPress={() => void send()}
          />
          <Text style={styles.hint}>{t.hint}</Text>
        </>
      }
    >
      {photo ? (
        <View style={styles.photoBlock}>
          <Image source={{ uri: photo.uri }} style={styles.photo} accessibilityLabel={t.photoAlt} />
          <Pressable role="button" hitSlop={8} onPress={() => void pick("camera")}>
            <Text style={styles.retake}>{t.retake}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.zone}>
          <FicheButton label={t.camera} icon={Camera} onPress={() => void pick("camera")} />
          <FicheButton
            label={t.library}
            variant="secondary"
            icon={ImageIcon}
            onPress={() => void pick("library")}
          />
        </View>
      )}
      <SelectField
        label={t.chantier}
        value={chantierId}
        options={chantiers.map((c) => ({ value: c.id, label: c.label }))}
        onChange={setChosen}
      />
      <ToolField
        label={t.note}
        value={note}
        onChangeText={setNote}
        maxLength={EXPENSE_TICKET_NOTE_MAX_LENGTH}
        multiline
      />
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  zone: {
    height: 220,
    justifyContent: "center",
    gap: spacing(3),
    padding: spacing(5),
    borderRadius: 18,
    backgroundColor: colors["primary-soft"],
  },
  photoBlock: { gap: spacing(2.5), alignItems: "center" },
  photo: { width: "100%", height: 220, borderRadius: 18, backgroundColor: colors["primary-soft"] },
  retake: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  hint: {
    fontFamily: font.regular,
    fontSize: 13,
    textAlign: "center",
    color: colors["muted-foreground"],
  },
});
