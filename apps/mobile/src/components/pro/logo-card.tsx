import { ImagePlus } from "lucide-react-native";
import { useState } from "react";
import { Image, StyleSheet, Text } from "react-native";
import { CardHeading, FicheButton, FicheCard } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { removeLogo } from "@/lib/my-company";
import { choosePhotoSource, pickPhotos, uploadPhoto } from "@/lib/photos";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proCompany;
const { colors, font, radius } = theme;

type Message = { tone: "error" | "success" | "info"; text: string } | null;

/**
 * Logo des devis, factures et procès-verbaux (ADR 0038) : l'ajouter, le remplacer ou le retirer.
 * Sur « Entreprise et SIRET » pendant l'inscription, et seul sur « Logo de l'entreprise » pour un
 * artisan validé (lot 5, F-332).
 */
export function LogoCard({
  logoUrl,
  onChange,
}: {
  logoUrl: string | null;
  onChange: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<"send" | "remove" | null>(null);
  const [message, setMessage] = useState<Message>(null);

  async function send() {
    setMessage(null);
    const source = await choosePhotoSource(t.logoTitle);
    if (!source) return;
    const picked = await pickPhotos(source, 1);
    if ("error" in picked) return setMessage({ tone: "error", text: picked.error });
    const photo = picked.photos[0];
    if (!photo) return;
    setBusy("send");
    const status = await uploadPhoto({ purpose: "logo" }, photo);
    setBusy(null);
    if (status !== "ok") {
      return setMessage({
        tone: "error",
        text: fr.search.upload[status] ?? fr.search.upload.unavailable,
      });
    }
    toast.success(t.logoDone);
    await onChange();
  }

  async function remove() {
    setMessage(null);
    setBusy("remove");
    const ok = await removeLogo();
    setBusy(null);
    if (ok) toast.success(t.logoRemoved);
    else setMessage({ tone: "error", text: fr.errors.generic });
    await onChange();
  }

  return (
    <FicheCard padding={4.5} gap={3}>
      <CardHeading title={t.logoTitle} size={17} />
      <Text style={styles.text}>{t.logoIntro}</Text>
      {logoUrl ? (
        <Image source={{ uri: logoUrl }} style={styles.logo} resizeMode="contain" alt={t.logoAlt} />
      ) : null}
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <FicheButton
        label={logoUrl ? t.logoChange : t.logoSend}
        icon={ImagePlus}
        variant="secondary"
        onPress={() => void send()}
        loading={busy === "send"}
      />
      {logoUrl ? (
        <FicheButton
          label={t.logoRemove}
          variant="secondary"
          onPress={() => void remove()}
          loading={busy === "remove"}
        />
      ) : null}
    </FicheCard>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  logo: {
    width: "100%",
    height: 96,
    borderRadius: radius.input,
    backgroundColor: colors["primary-softer"],
  },
});
