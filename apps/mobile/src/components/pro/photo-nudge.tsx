import { useState } from "react";
import { fr } from "@/i18n/fr";
import { choosePhotoSource, pickAvatar, uploadPhoto } from "@/lib/photos";
import { forgetProfileSummary } from "@/lib/profile-summary";

const t = fr.proDashboard.photo;

/**
 * Artisan sans photo de profil : la ligne de l'accueil qui invite à en ajouter une, puis l'envoie
 * (cadrée dans l'écran de cadrage, 512 px, comme sur le site, ADR 0202). La ligne disparaît dès que
 * la photo est relue.
 */
export function usePhotoNudge() {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setError(null);
    const source = await choosePhotoSource(t.choose);
    if (!source) return;
    const picked = await pickAvatar(source);
    if ("error" in picked) {
      setError(picked.error);
      return;
    }
    const photo = picked.photos[0];
    if (!photo) return;
    setSending(true);
    const status = await uploadPhoto({ purpose: "avatar" }, photo);
    setSending(false);
    if (status === "ok") forgetProfileSummary();
    else setError(fr.search.upload[status] ?? fr.search.upload.unavailable);
  }

  return { add, sending, error };
}
