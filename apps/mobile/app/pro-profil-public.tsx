import {
  PORTFOLIO_MAX_PHOTOS,
  PRESENTATION_MIN_LENGTH,
  guidePosition,
  nextGuideStep,
  tradeImageChoices,
  tradeImageOf,
} from "@menao/core";
import { router } from "expo-router";
import { Camera, Check, ImageIcon, ImagePlus, Sparkles, X } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { PageHead, StepsBar } from "@/components/pro/dossier-kit";
import { HelpVideoCard } from "@/components/pro/onboarding-help";
import {
  CardHeading,
  FicheButton,
  FicheCard,
  FicheScreen,
  FicheSkeleton,
  FicheTag,
} from "@/components/pro/fiche-kit";
import { Segmented } from "@/components/segmented";
import { SignupHelpButton } from "@/components/pro/signup-help";
import { SwitchCard, ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import {
  loadDossier,
  saveGoogleListing,
  savePresentation,
  type Dossier,
} from "@/lib/artisan-dossier";
import { dossierGuide, openNextStep } from "@/lib/dossier-guide";
import {
  choosePhotoSource,
  pickAvatar,
  pickPhotos,
  tradeChoiceUrl,
  uploadPhoto,
  uploadTradeImage,
} from "@/lib/photos";
import { deletePortfolioPhoto, loadPortfolio, type PortfolioPhoto } from "@/lib/portfolio";
import { forgetProfileSummary } from "@/lib/profile-summary";
import { publicUrl } from "@/lib/project";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";
import { withDesk } from "@/components/scene/desk";
import { withTeamPermission } from "@/components/team-gate";

const t = fr.proPublicProfile;
const i = t.image;
const g = fr.proGuide;
const { colors, font, radius, spacing } = theme;

/**
 * Image (logo ou photo, facultative, ADR 0355), présentation et photos de réalisations de la fiche
 * (ADR 0113, 0124), comme sur le site : photo recadrée au carré et réduite à 512 px, présentation de 100 caractères au moins,
 * 12 photos de réalisations au plus. Puis le choix d'afficher la fiche dans Google (ADR 0171).
 * Refonte « Nette » (lot 9, maquette « ProfilDossierNette ») : grand titre, cartes, photo ronde,
 * interrupteur en carte et « Enregistrer la présentation » collé en bas.
 */
function PublicProfileScreen() {
  const [dossier, reload] = useFocusData(loadDossier);
  if (dossier === undefined) return <FicheSkeleton />;
  return <PublicProfileContent dossier={dossier} onSaved={reload} />;
}

/**
 * Présentation (100 caractères au moins), avec le compteur « 12 / 100 ». Sans présentation
 * enregistrée, le champ arrive rempli avec le brouillon (ADR 0372) ; « Proposer un texte » le
 * remet si l'artisan a tout effacé.
 * « Enregistrer la présentation » est collé en bas ; photo, réalisations et Google s'enregistrent
 * aussitôt.
 */
function PublicProfileContent({
  dossier,
  onSaved,
}: {
  dossier: Dossier | null;
  onSaved: () => Promise<void>;
}) {
  // Présentation proposée (presentationDraft) : sans présentation enregistrée, le champ arrive
  // rempli avec elle (ADR 0372), l'artisan relit et enregistre.
  const draft = dossier?.presentationDraft ?? null;
  const saved = dossier?.presentation?.trim() ? dossier.presentation : null;
  const [value, setValue] = useState(saved ?? draft ?? "");
  const [error, setError] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const prefilled = !saved && !!draft && value === draft;
  // Parcours guidé tant que le dossier se remplit : position, temps restant, suite en bas.
  const guide = dossier ? dossierGuide(dossier) : null;
  const guided = guide?.active === true;
  const position = guide && guided ? guidePosition(guide.steps, "profil") : null;
  const next = guide && guided ? nextGuideStep(guide.steps, "profil") : null;

  async function save() {
    setSending(true);
    const failure = await savePresentation(value);
    setSending(false);
    setError(failure ?? undefined);
    if (!failure) {
      toast.success(t.saved);
      // Parcours guidé (ADR 0374) : le dossier part s'il est complet, puis l'étape suivante.
      if (guided) return void ((await openNextStep("profil")) || router.back());
      void onSaved();
    }
  }

  return (
    <FicheScreen
      right={<SignupHelpButton />}
      deskNav={!position}
      onRefresh={onSaved}
      footer={
        <>
          {guided ? (
            <Text style={styles.footerNote}>{next ? g.next(g.names[next]) : g.nextDossier}</Text>
          ) : null}
          <FicheButton
            label={guided ? g.saveAndContinue : t.save}
            tall
            onPress={() => void save()}
            loading={sending}
          />
        </>
      }
    >
      {guide && position ? (
        <StepsBar
          label={g.step(position.index, position.total, g.names.profil)}
          step={position.index}
          total={position.total}
          text={guide.minutesLeft > 0 ? g.left(guide.minutesLeft) : ""}
        />
      ) : null}
      {/* « Ma fiche », comme sur le site : aussi le nom de sa ligne dans Ma vitrine (F-332). */}
      <PageHead title={t.title} lead={guided ? null : fr.proDossier.profilHint} />
      <HelpVideoCard id="v10-profil" />
      <ImageCard
        // Relu après un envoi : le choix suit l'image enregistrée.
        key={`${dossier?.avatarPath ?? ""}:${dossier?.imageLogo ? "logo" : "photo"}`}
        avatarPath={dossier?.avatarPath ?? null}
        isLogo={dossier?.imageLogo === true}
        tradeCodes={(dossier?.trades ?? []).map((trade) => trade.code)}
        onSaved={() => void onSaved()}
      />
      <FicheCard padding={4.5} gap={3}>
        <ToolField
          label={t.presentation}
          value={value}
          onChangeText={setValue}
          multiline
          numberOfLines={6}
          maxLength={2000}
          hint={t.presentationHint(PRESENTATION_MIN_LENGTH, value.trim().length)}
          error={error}
        />
        {prefilled ? <Text style={styles.prefilled}>{t.presentationPrefilled}</Text> : null}
        {draft && value.trim().length < PRESENTATION_MIN_LENGTH ? (
          <FicheButton
            label={t.presentationDraft}
            variant="secondary"
            icon={Sparkles}
            onPress={() => setValue(draft)}
          />
        ) : null}
      </FicheCard>
      <PortfolioCard />
      {dossier ? <GoogleCard initial={dossier.indexable} /> : null}
    </FicheScreen>
  );
}

/**
 * « Votre image » (ADR 0355), comme sur le site : une seule image, logo, photo ou image de son
 * métier (F-471), au choix de l'artisan, et facultative. Le logo est envoyé sans cadrage, montré en entier, et sert aussi sur
 * les documents ; la photo passe par le cadrage rond (ADR 0202).
 */
function ImageCard({
  avatarPath,
  isLogo,
  tradeCodes,
  onSaved,
}: {
  avatarPath: string | null;
  isLogo: boolean;
  tradeCodes: readonly string[];
  onSaved: () => void;
}) {
  // Sans image : le logo d'abord, ce que la plupart des artisans veulent montrer.
  const chosen = tradeImageOf(avatarPath);
  const choices = tradeImageChoices(
    chosen?.replace(/-\d+$/, "") ?? tradeCodes.find((code) => tradeImageChoices(code).length > 0),
  );
  const [kind, setKind] = useState<"logo" | "photo" | "metier">(
    chosen ? "metier" : isLogo || !avatarPath ? "logo" : "photo",
  );
  const [picked, setPicked] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const logo = kind === "logo";
  // L'image actuelle n'est montrée que sous le choix qui lui correspond.
  const current =
    avatarPath && !chosen && isLogo === logo ? publicUrl("avatars", avatarPath) : null;

  async function add() {
    setMessage(null);
    const source = await choosePhotoSource(i.title);
    if (!source) return;
    const taken = logo ? await pickPhotos(source, 1) : await pickAvatar(source);
    if ("error" in taken) return setMessage({ tone: "error", text: taken.error });
    const photo = taken.photos[0];
    if (!photo) return;
    setSending(true);
    const status = await uploadPhoto({ purpose: logo ? "image_logo" : "avatar" }, photo);
    setSending(false);
    if (status !== "ok") {
      return setMessage({
        tone: "error",
        text: fr.search.upload[status] ?? fr.search.upload.unavailable,
      });
    }
    forgetProfileSummary();
    toast.success(logo ? i.logoDone : t.photoDone);
    onSaved();
  }

  async function pick(choice: string) {
    if (sending || choice === chosen) return;
    setMessage(null);
    setPicked(choice);
    setSending(true);
    const status = await uploadTradeImage(choice);
    setSending(false);
    setPicked(null);
    if (status !== "ok") {
      return setMessage({
        tone: "error",
        text: fr.search.upload[status] ?? fr.search.upload.unavailable,
      });
    }
    forgetProfileSummary();
    toast.success(i.tradeDone);
    onSaved();
  }

  return (
    <FicheCard padding={4.5} gap={3}>
      <View style={styles.imageHead}>
        <CardHeading title={i.title} size={17} />
        <FicheTag text={i.optional} tone="neutral" />
      </View>
      <Text style={styles.text}>{i.lead}</Text>
      <Segmented
        label={i.choice}
        options={[
          { value: "logo", label: i.logo },
          { value: "photo", label: i.photo },
          ...(choices.length ? [{ value: "metier" as const, label: i.trade }] : []),
        ]}
        value={kind}
        onChange={setKind}
      />
      {kind === "metier" ? (
        <>
          <View role="radiogroup" aria-label={i.tradePick} style={styles.grid}>
            {choices.map((choice, index) => {
              const selected = (picked ?? chosen) === choice;
              return (
                <Pressable
                  key={choice}
                  role="radio"
                  aria-checked={selected}
                  aria-label={i.tradeAlt(index + 1)}
                  disabled={sending}
                  onPress={() => void pick(choice)}
                  style={({ pressed }) => [
                    styles.trade,
                    selected && styles.tradeOn,
                    pressed && styles.tradePressed,
                  ]}
                >
                  <Image
                    source={{ uri: tradeChoiceUrl(choice) }}
                    style={styles.tradeImage}
                    alt=""
                  />
                  {selected ? (
                    <View style={styles.tradeCheck}>
                      {picked ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                      ) : (
                        <Check size={16} color="#ffffff" strokeWidth={3} />
                      )}
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.text}>{i.tradeHint}</Text>
        </>
      ) : (
        <>
          <View style={styles.photoRow}>
            {current ? (
              <Image
                source={{ uri: current }}
                style={logo ? styles.logo : styles.avatar}
                resizeMode={logo ? "contain" : "cover"}
                alt={logo ? i.logo : t.photoTitle}
              />
            ) : (
              <View style={[logo ? styles.logo : styles.avatar, styles.avatarEmpty]}>
                {logo ? (
                  <ImageIcon size={26} color={colors["primary-strong"]} />
                ) : (
                  <Camera size={26} color={colors["primary-strong"]} />
                )}
              </View>
            )}
            <View style={styles.photoText}>
              <Text style={styles.text}>{logo ? i.logoHint : i.photoHint}</Text>
            </View>
          </View>
          <FicheButton
            label={
              logo ? (current ? i.changeLogo : i.addLogo) : current ? t.changePhoto : t.addPhoto
            }
            icon={logo ? ImageIcon : Camera}
            variant="secondary"
            onPress={() => void add()}
            loading={sending}
          />
        </>
      )}
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <Text style={styles.none}>{i.none}</Text>
    </FicheCard>
  );
}

/**
 * « Afficher ma fiche dans Google » (ADR 0144, 0171), enregistré aussitôt. Ni l'adresse de la fiche
 * ni le badge : l'application ne renvoie jamais vers le site (règle 10).
 */
function GoogleCard({ initial }: { initial: boolean }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  async function change(next: boolean) {
    setValue(next);
    const failure = await saveGoogleListing(next);
    setError(failure);
    if (failure) return setValue(!next);
    toast.success(t.googleSaved);
  }

  return (
    <SwitchCard
      label={t.google}
      hint={value ? t.googleHint : t.googleOff}
      value={value}
      onChange={(next) => void change(next)}
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
    </SwitchCard>
  );
}

/** Photos de réalisations : ajout (appareil photo ou photothèque) et retrait, 12 au plus. */
function PortfolioCard() {
  const [photos, reload] = useFocusData(loadPortfolio);
  const [progress, setProgress] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const list = photos ?? [];
  const remaining = PORTFOLIO_MAX_PHOTOS - list.length;

  async function add() {
    setMessage(null);
    const source = await choosePhotoSource(t.portfolioTitle);
    if (!source) return;
    const picked = await pickPhotos(source, Math.max(remaining, 1));
    if ("error" in picked) return setMessage({ tone: "error", text: picked.error });
    const chosen = picked.photos.slice(0, remaining);
    let sent = 0;
    for (const [index, photo] of chosen.entries()) {
      setProgress(t.portfolioSending(index + 1, chosen.length));
      const status = await uploadPhoto({ purpose: "portfolio" }, photo);
      if (status !== "ok") {
        setMessage({
          tone: "error",
          text: fr.search.upload[status] ?? fr.search.upload.unavailable,
        });
        break;
      }
      sent += 1;
    }
    setProgress(null);
    if (sent > 0) {
      forgetProfileSummary();
      if (sent === chosen.length) toast.success(t.portfolioDone(sent));
    }
    await reload();
  }

  async function remove(photo: PortfolioPhoto) {
    setMessage(null);
    const ok = await deletePortfolioPhoto(photo);
    if (!ok) setMessage({ tone: "error", text: t.portfolioDeleteError });
    forgetProfileSummary();
    await reload();
  }

  return (
    <FicheCard padding={4.5} gap={3}>
      <CardHeading title={t.portfolioTitle} size={17} />
      <Text style={styles.text}>{t.portfolioHint(PORTFOLIO_MAX_PHOTOS)}</Text>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      {photos === undefined ? (
        <ActivityIndicator color={colors.primary} />
      ) : list.length === 0 ? (
        <Text style={styles.text}>{t.portfolioEmpty}</Text>
      ) : (
        <View style={styles.grid}>
          {list.map((photo, index) => (
            <View key={photo.id} style={styles.tile}>
              <Image
                source={{ uri: photo.url }}
                style={styles.thumb}
                alt={t.portfolioPhoto(index + 1)}
              />
              <Pressable
                role="button"
                aria-label={t.portfolioDelete(index + 1)}
                onPress={() => remove(photo)}
                hitSlop={8}
                style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
              >
                <X size={16} color={colors["primary-foreground"]} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
      {progress ? <Text style={styles.text}>{progress}</Text> : null}
      {remaining > 0 ? (
        <FicheButton
          label={t.portfolioAdd}
          icon={ImagePlus}
          variant="secondary"
          onPress={() => void add()}
          loading={progress !== null}
        />
      ) : (
        <Text style={styles.text}>{t.portfolioFull(PORTFOLIO_MAX_PHOTOS)}</Text>
      )}
    </FicheCard>
  );
}

const styles = StyleSheet.create({
  footerNote: {
    fontFamily: font.regular,
    fontSize: 13,
    textAlign: "center",
    color: colors["muted-foreground"],
  },
  prefilled: {
    fontFamily: font.regular,
    fontSize: 13.5,
    lineHeight: 19,
    padding: spacing(3),
    borderRadius: radius.input,
    overflow: "hidden",
    backgroundColor: colors["primary-soft"],
    color: colors["primary-strong"],
  },
  text: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  photoRow: { flexDirection: "row", alignItems: "center", gap: spacing(4) },
  photoText: { flex: 1, gap: spacing(2.5), alignItems: "flex-start" },
  avatar: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors["primary-soft"] },
  avatarEmpty: { alignItems: "center", justifyContent: "center" },
  // Logo montré en entier, sur fond blanc bordé.
  logo: {
    width: 120,
    height: 80,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  imageHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(3),
  },
  none: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  tile: { width: "31%", aspectRatio: 1 },
  trade: {
    width: "48%",
    aspectRatio: 1.6,
    borderRadius: radius.input,
    borderWidth: 3,
    borderColor: "transparent",
    overflow: "hidden",
    backgroundColor: colors["primary-softer"],
  },
  tradeOn: { borderColor: colors.primary },
  tradePressed: { opacity: 0.8 },
  tradeImage: { width: "100%", height: "100%" },
  tradeCheck: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  thumb: {
    width: "100%",
    height: "100%",
    borderRadius: radius.input,
    backgroundColor: colors["primary-softer"],
  },
  remove: {
    position: "absolute",
    top: spacing(1),
    right: spacing(1),
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(17, 23, 40, 0.7)",
  },
  pressed: { opacity: 0.8 },
});

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withDesk(withTeamPermission("storefront", PublicProfileScreen));
