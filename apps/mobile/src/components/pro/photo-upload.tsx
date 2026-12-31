import { MAX_CHANTIER_PHOTOS_PER_BATCH, uploadBatch } from "@menao/core";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import {
  choosePhotoSource,
  pickPhotos,
  uploadPhoto,
  type PhotoTarget,
  type PickedPhoto,
} from "@/lib/photos";
import { UPLOAD_CONCURRENCY } from "@/lib/uploads";
import { Button, LinkText, Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proFollowUp;
const { colors, font, spacing } = theme;

/**
 * « Ajouter une photo » au journal du chantier (F-22), comme sur le site : prise de vue ou jusqu'à
 * 10 photos de la photothèque, réduites sur le téléphone puis envoyées par petits groupes
 * (F-268) ; le journal est ensuite rechargé. Le hook sert aux boutons posés ailleurs (« Photo » du
 * suivi, F-92), le composant au bouton seul ou au lien. `target` : photos des réserves ou de leur
 * levée (F-268) plutôt que le journal. Les photos qui ne sont pas passées restent là (`left`), avec
 * « Réessayer » (F-491) : rien à rechoisir.
 */
export function usePhotoUpload({
  chantierId,
  label = t.addPhoto,
  onAdded,
  target,
  addedText = t.photosAdded,
  toasts = false,
}: {
  chantierId: string;
  label?: string;
  onAdded: () => void;
  target?: PhotoTarget;
  addedText?: (n: number) => string;
  /** Compte rendu dans un message passager : le bouton peut être loin de la carte (F-455). */
  toasts?: boolean;
}) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  // Le bilan d'un envoi réussi s'efface de lui-même : il ne reste pas affiché (avec son
  // compte) quand d'autres photos sont ajoutées ailleurs sur la fiche (F-268, P2-41).
  useEffect(() => {
    if (notice?.tone !== "success") return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const [left, setLeft] = useState<PickedPhoto[]>([]);
  const report = (tone: "success" | "error", text: string) =>
    toasts ? toast[tone](text) : setNotice({ tone, text });

  async function add() {
    if (progress) return;
    const source = await choosePhotoSource(label);
    if (!source) return;
    const picked = await pickPhotos(source, MAX_CHANTIER_PHOTOS_PER_BATCH);
    if ("error" in picked) return report("error", picked.error);
    // Celles qui attendaient partent d'abord.
    if (picked.photos.length > 0) await send([...left, ...picked.photos]);
  }

  async function send(photos: PickedPhoto[]) {
    if (progress) return;
    setNotice(null);
    setLeft([]);
    const result = await uploadBatch(
      photos,
      (photo) => uploadPhoto(target ?? { purpose: "chantier_photo", chantierId }, photo),
      (done, total) => setProgress({ done, total }),
      UPLOAD_CONCURRENCY,
    );
    setProgress(null);
    setLeft(result.left);
    const problems = [
      ...(result.stopped
        ? [t.photoErrors[result.stopped === "rate_limited" ? "rate_limited" : "limit"]]
        : []),
      ...(result.refused ? [t.photoErrors.refused(result.refused)] : []),
      ...(result.left.length ? [t.photoErrors.failed(result.left.length)] : []),
    ];
    const lines = [...(result.added ? [addedText(result.added)] : []), ...problems];
    if (lines.length) report(problems.length ? "error" : "success", lines.join(" "));
    if (result.added) onAdded();
  }

  return { add, progress, notice, left: left.length, retry: () => void send(left) };
}

/**
 * « Photo de chantier » du (+) : la prise de vue s'ouvre une seule fois, dès l'arrivée sur la fiche
 * (F-268, P2-38).
 */
export function useOpenPhotoOnce(wanted: boolean, add: () => Promise<void>) {
  const opened = useRef(false);
  useEffect(() => {
    if (!wanted || opened.current) return;
    opened.current = true;
    router.setParams({ photo: undefined });
    void add();
  }, [wanted, add]);
}

/** Avancement de l'envoi et résultat (photos ajoutées, erreurs). */
export function PhotoUploadStatus({
  progress,
  notice,
}: Pick<ReturnType<typeof usePhotoUpload>, "progress" | "notice">) {
  return (
    <>
      {progress ? (
        <Text role="status" style={styles.hint}>
          {t.uploading(progress.done, progress.total)}
        </Text>
      ) : null}
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
    </>
  );
}

/** Photos en attente (F-491) : elles repartent d'un toucher. */
export function PhotoRetry({
  left,
  retry,
  told = false,
}: Pick<ReturnType<typeof usePhotoUpload>, "left" | "retry"> & {
  /** Déjà dit par le compte rendu juste au-dessus : le bouton seul. */
  told?: boolean;
}) {
  if (left === 0) return null;
  return (
    <View style={styles.group}>
      {told ? null : <Notice tone="error">{t.photoErrors.failed(left)}</Notice>}
      <Button label={t.photosRetry(left)} variant="secondary" onPress={retry} />
    </View>
  );
}

export function PhotoUpload({
  chantierId,
  label = t.addPhoto,
  variant = "button",
  hint = t.photosHint,
  target,
  addedText,
  onAdded,
}: {
  chantierId: string;
  label?: string;
  /** Bouton (journal) ou lien (« Ce chantier est-il terminé ? »). */
  variant?: "button" | "link";
  hint?: string;
  /** Photos des réserves ou de leur levée (F-268) plutôt que le journal. */
  target?: PhotoTarget;
  addedText?: (n: number) => string;
  onAdded: () => void;
}) {
  const { add, progress, notice, left, retry } = usePhotoUpload({
    chantierId,
    label,
    onAdded,
    target,
    addedText,
  });
  return (
    <View style={[styles.group, variant === "link" && styles.centered]}>
      {variant === "link" ? (
        <LinkText label={label} onPress={add} />
      ) : (
        <Button label={label} variant="secondary" onPress={add} loading={progress !== null} />
      )}
      {variant === "button" ? <Text style={styles.hint}>{hint}</Text> : null}
      <PhotoUploadStatus progress={progress} notice={notice} />
      <PhotoRetry left={left} retry={retry} told={notice !== null} />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing(2) },
  centered: { alignItems: "center" },
  hint: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
});
