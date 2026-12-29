import {
  teamCan,
  type ProfileTip,
  type TeamPermission,
  type VisibilityCondition,
} from "@menao/core";
import type { WelcomeGift } from "@menao/validation";
import Constants from "expo-constants";
import { router, type Href } from "expo-router";
import {
  BadgeCheck,
  Building2,
  Camera,
  ChevronRight,
  Eye,
  FileText,
  Gift,
  Headset,
  LifeBuoy,
  ListChecks,
  PenLine,
  Store,
  TriangleAlert,
  UserRound,
  type LucideIcon,
} from "lucide-react-native";
import { useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { FadeInDown, ReduceMotion } from "react-native-reanimated";
import { ListGroup } from "@/components/list-kit";
import { ProgressRing } from "@/components/progress-ring";
import {
  FicheButton,
  FicheScreen,
  FicheSkeleton,
  FicheTag,
  TAG_TONES,
  type FicheTone,
} from "@/components/pro/fiche-kit";
import { AvatarImage } from "@/components/avatar";
import { fr } from "@/i18n/fr";
import { signOut } from "@/lib/auth";
import { formatDay } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { choosePhotoSource, pickAvatar, uploadPhoto } from "@/lib/photos";
import { loadProfileHub, type ProfileHub } from "@/lib/profile-hub";
import { loadSecretaryTodo } from "@/lib/secretary";
import { useSession } from "@/lib/session";
import type { HubStatus } from "@/lib/profile-hub-status";
import { forgetProfileSummary } from "@/lib/profile-summary";
import { useFocusData } from "@/lib/use-focus-data";
import { Body, Button, Notice, Tappable, toast } from "@/ui";
import { theme } from "@/ui/theme";
import { ExampleLock } from "@/components/examples";
import { setExamplesActive, useExamplesActive } from "@/lib/examples";

const t = fr.proHub;
const m = fr.proMe;
/** Mêmes mots que la plaque du menu du compte pour une fiche qui n'est pas en ligne. */
const sign = fr.proMenu;
const { colors, font, radius, spacing } = theme;

type Row = {
  key: "identity" | "help" | "secretary";
  icon: LucideIcon;
  /** Couleur du carré de l'icône (maquette « ProfilApp »). */
  tone: FicheTone;
  href: Href;
};

/**
 * Réglages personnels de la page de la photo (lot 105, ADR 0449). Sans « Notifications » (lot 5,
 * F-332) : la cloche de l'en-tête y mène, et leurs préférences sont dans « Mon compte ».
 */
const ROWS: Row[] = [
  // Secrétaire (ADR 0362) : appels à traiter, historique et réglages.
  { key: "secretary", icon: Headset, tone: "primary", href: "/pro-secretaire" },
  { key: "help", icon: LifeBuoy, tone: "neutral", href: "/aide" },
  { key: "identity", icon: UserRound, tone: "neutral", href: "/compte-reglages" },
];

/** Où mène le conseil de la jauge. */
export const TIP_HREF: Record<ProfileTip, Href> = {
  assure_verifie: "/pro-documents",
  photo_profil: "/pro-profil-public",
  realisations: "/pro-profil-public",
  presentation: "/pro-profil-public",
  specialites: "/pro-metiers",
  certifications: "/pro-metiers",
};

/** Icône du bouton de la carte « Prochaine étape ». */
const TIP_ICON: Record<ProfileTip, LucideIcon> = {
  assure_verifie: FileText,
  photo_profil: Camera,
  realisations: Camera,
  presentation: PenLine,
  specialites: ListChecks,
  certifications: BadgeCheck,
};

/** Cartes de « Mon entreprise » : la porte s'affiche si l'une d'elles est permise (ADR 0241). */
const COMPANY_PERMISSIONS: readonly TeamPermission[] = [
  "storefront",
  "dossier",
  "subscription",
  "team",
  "money",
];

/**
 * Page ouverte par la photo de l'en-tête des onglets (lot 105, ADR 0449), à la place de « Mon
 * profil » (ADR 0129), comme le site rangé (ADR 0447) : la photo et le nom, la disponibilité, puis
 * les réglages personnels. Pendant l'inscription, deux portes (Ma vitrine, Mon entreprise) en plus.
 * Aucun abonnement ni lien vers le site (CLAUDE.md règle 10).
 */
export function ProfileHubScreen() {
  const [hub, reload] = useFocusData(loadProfileHub);
  if (hub === undefined) return <FicheSkeleton title={m.title} />;
  return (
    <FicheScreen title={m.title} onRefresh={reload}>
      {hub === null ? (
        <Notice tone="error">{t.loadError}</Notice>
      ) : (
        <ProfileHubContent hub={hub} onChange={reload} />
      )}
    </FicheScreen>
  );
}

/** Apparition en cascade des blocs à l'ouverture (désactivée avec « Réduire les animations »). */
export const enter = (index: number) =>
  FadeInDown.delay(60 * index)
    .duration(320)
    .reduceMotion(ReduceMotion.System);

function ProfileHubContent({ hub, onChange }: { hub: ProfileHub; onChange: () => Promise<void> }) {
  const [leaving, setLeaving] = useState(false);
  // Appels pris par la secrétaire et encore à traiter (ADR 0362) : pastille de sa ligne.
  const [secretaryTodo] = useFocusData(loadSecretaryTodo);
  // Exemples (ADR 0184) : les portes s'ouvrent sur leurs exemples, les vrais réglages restent
  // fermés.
  const example = useExamplesActive();
  // Place dans l'entreprise (ADR 0241) : un membre ne voit que ses rubriques.
  const position = hub.teamPosition ?? "patron";
  const patron = position === "patron";
  const can = (permission: TeamPermission) => teamCan(position, permission);
  // Espace ouvert : le menu du compte mène déjà à la vitrine, à l'entreprise, à la secrétaire et à l'aide.
  // Pendant l'inscription, sans menu, elles restent ici (F-455).
  const menu = useSession().role === "artisan";
  const rows = ROWS.filter((row) =>
    menu ? row.key === "identity" : row.key !== "secretary" || can("secretary"),
  );
  const reviews = hub.statuses.reviews;
  const renewal = hub.business.compliance.renewal;
  const documents = hub.statuses.documents;

  // Interrupteur « Afficher des données d'exemple » (ADR 0190), à tout moment : l'espace
  // s'ouvre rempli d'exemples ; à l'arrêt, la page relit les vraies données.
  function toggleExamples(on: boolean) {
    setExamplesActive(on);
    if (on) router.dismissTo("/pro");
    else void onChange();
  }
  return (
    <>
      <Animated.View entering={enter(0)}>
        <Header hub={hub} onChange={onChange} example={example} />
      </Animated.View>
      {!patron ? null : hub.status === "brouillon" || hub.status === "refuse" ? (
        <Animated.View entering={enter(1)}>
          <Tappable
            role="link"
            aria-label={`${t.dossier}, ${t.dossierLeft(hub.itemsLeft)}`}
            onPress={() => router.push("/pro")}
            style={styles.dossier}
          >
            <View style={styles.dossierText}>
              <Text style={styles.dossierTitle}>{t.dossier}</Text>
              <Text style={styles.dossierHint}>{t.dossierLeft(hub.itemsLeft)}</Text>
            </View>
            <ChevronRight size={20} color={colors["primary-foreground"]} />
          </Tappable>
        </Animated.View>
      ) : hub.status === "en_verification" ? (
        <Notice tone="info">{t.dossierSent}</Notice>
      ) : null}
      {can("agenda") ? (
        <Animated.View entering={enter(2)}>
          <ExampleLock locked={example}>
            <Availability
              status={hub.statuses.availability}
              publicHidden={hub.publicHidden}
              missing={hub.missing}
            />
          </ExampleLock>
        </Animated.View>
      ) : null}
      {patron && hub.welcomeGift ? (
        <Animated.View entering={enter(3)}>
          <WelcomeGiftCard gift={hub.welcomeGift} />
        </Animated.View>
      ) : null}
      {!menu && can("storefront") ? (
        <Animated.View entering={enter(3)}>
          <Door
            icon={Store}
            tone="primary"
            title={m.storefront.title}
            hint={m.storefront.hint}
            href="/pro-vitrine"
            tags={[
              { text: m.strength(hub.strength.percent), tone: "neutral" },
              ...(reviews && (reviews.tone === "warning" || reviews.tone === "danger")
                ? [{ text: reviews.text, tone: "danger" as const }]
                : []),
            ]}
          />
        </Animated.View>
      ) : null}
      {!menu && COMPANY_PERMISSIONS.some(can) ? (
        <Animated.View entering={enter(4)}>
          <Door
            icon={Building2}
            tone="warning"
            title={m.company.title}
            hint={m.company.hint}
            href="/pro-mon-entreprise"
            tags={
              can("dossier") && renewal
                ? [{ text: m.toRenew, tone: "warning", icon: TriangleAlert }]
                : can("dossier") && documents && documents.tone !== "success"
                  ? [{ text: documents.text, tone: documents.tone }]
                  : []
            }
          />
        </Animated.View>
      ) : null}
      <Animated.View entering={enter(5)}>
        <ListGroup>
          {rows.map((row) => {
            const line = (
              <LinkLine
                key={row.key}
                icon={row.icon}
                tone={row.tone}
                label={t.rows[row.key]}
                href={row.href}
                status={
                  row.key === "secretary" && secretaryTodo && secretaryTodo.count > 0
                    ? {
                        text: t.values.secretary(secretaryTodo.count),
                        tone: secretaryTodo.urgent > 0 ? "danger" : "warning",
                      }
                    : null
                }
                detail={
                  row.key === "identity" ? hub.email : row.key === "help" ? t.rows.helpHint : null
                }
              />
            );
            return example && row.key !== "help" ? (
              <ExampleLock key={row.key} locked>
                {line}
              </ExampleLock>
            ) : (
              line
            );
          })}
          {patron ? (
            <ExamplesSwitch key="examples" value={example} onChange={toggleExamples} />
          ) : null}
        </ListGroup>
      </Animated.View>
      {example ? null : (
        <Button
          label={t.signOut}
          variant="danger"
          loading={leaving}
          onPress={async () => {
            setLeaving(true);
            await signOut();
            setLeaving(false);
          }}
        />
      )}
      <Body muted>{fr.account.version(Constants.expoConfig?.version ?? "")}</Body>
    </>
  );
}

/**
 * Disponibilité en tête (lot 105) : « Disponible · fiche visible » avec son point vert, ou l'état
 * de la pause ; « Modifier » ouvre « Mes disponibilités ». Fiche retirée du site public par
 * l'équipe : « Fiche masquée du site public » au lieu de « fiche visible » (point 130). Fiche pas
 * encore visible des particuliers (inscription, formule ou paiements) : ce qu'il reste, avec les
 * mots du menu du compte.
 */
function Availability({
  status,
  publicHidden,
  missing,
}: {
  status: HubStatus;
  publicHidden: boolean;
  missing: VisibilityCondition[];
}) {
  const available = status?.tone === "success";
  const joining = missing.includes("validation");
  const on = available && !publicHidden && missing.length === 0;
  const title = on
    ? m.availability.on
    : !available
      ? (status?.text ?? sign.note.manage)
      : joining
        ? sign.note.manage
        : missing.length > 0
          ? sign.state.hidden
          : m.availability.hidden;
  const hint = on
    ? m.availability.onHint
    : joining
      ? m.availability.soon
      : missing.length > 0
        ? `${sign.note.hidden} ${missing.map((key) => sign.note.missing[key]).join(", ")}`
        : m.availability.offHint;
  return (
    <Tappable
      role="link"
      aria-label={`${title}. ${hint}. ${m.availability.edit}`}
      onPress={() => router.push("/pro-disponibilites")}
      scaleTo={0.985}
      style={styles.availability}
    >
      <View style={[styles.availabilityDot, on ? styles.dotOn : styles.dotOff]} />
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{title}</Text>
        <Text style={styles.rowDetail}>{hint}</Text>
      </View>
      <Text style={styles.availabilityEdit}>{m.availability.edit}</Text>
    </Tappable>
  );
}

type DoorTag = { text: string; tone: FicheTone; icon?: LucideIcon };

/** Grande porte de la page de la photo : icône, titre, phrase, ce qui attend, chevron. */
function Door({
  icon: Icon,
  tone,
  title,
  hint,
  href,
  tags,
}: {
  icon: LucideIcon;
  tone: FicheTone;
  title: string;
  hint: string;
  href: Href;
  tags: DoorTag[];
}) {
  const c = TAG_TONES[tone];
  return (
    <Tappable
      role="link"
      aria-label={[title, hint, ...tags.map((tag) => tag.text)].join(", ")}
      onPress={() => router.push(href)}
      scaleTo={0.985}
      style={styles.door}
    >
      <View style={[styles.doorIcon, { backgroundColor: c.bg }]}>
        <Icon size={22} color={c.fg} />
      </View>
      <View style={styles.doorText}>
        <Text style={styles.doorTitle}>{title}</Text>
        <Text style={styles.rowDetail}>{hint}</Text>
        {tags.length > 0 ? (
          <View style={styles.pills}>
            {tags.map((tag) => (
              <FicheTag key={tag.text} text={tag.text} tone={tag.tone} />
            ))}
          </View>
        ) : null}
      </View>
      <ChevronRight size={20} color={colors["muted-foreground"]} />
    </Tappable>
  );
}

/** Carré d'icône coloré de 36 px des lignes et de l'interrupteur. */
export function RowIcon({ icon: Icon, tone }: { icon: LucideIcon; tone: FicheTone }) {
  const c = TAG_TONES[tone];
  return (
    <View style={[styles.rowIcon, { backgroundColor: c.bg }]}>
      <Icon size={18} color={c.fg} />
    </View>
  );
}

/**
 * Ligne façon iPhone (refonte « Nette », lot 5) : icône, libellé, détail, pastille d'état,
 * chevron. Partagée par la page de la photo, Ma vitrine et Mon entreprise (lot 105).
 */
export function LinkLine({
  icon,
  tone,
  label,
  status,
  detail,
  href,
}: {
  icon: LucideIcon;
  tone: FicheTone;
  label: string;
  status?: { text: string; tone: FicheTone } | null;
  detail?: string | null;
  href: Href;
}) {
  // Une pastille longue (« 2 départements »), ou toute pastille quand le texte est agrandi, passe
  // sous le libellé pour ne pas le couper.
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.15 || (status?.text.length ?? 0) > 12;
  const tag = status ? <FicheTag text={status.text} tone={status.tone} /> : null;
  return (
    <Tappable
      role="link"
      aria-label={[label, status?.text, detail].filter(Boolean).join(", ")}
      onPress={() => router.push(href)}
      scaleTo={0.985}
      style={styles.row}
    >
      <RowIcon icon={icon} tone={tone} />
      <View style={styles.rowText}>
        <Text style={styles.rowLabel} numberOfLines={2}>
          {label}
        </Text>
        {detail ? (
          <Text style={styles.rowDetail} numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
        {stacked ? <View style={styles.rowStatusStacked}>{tag}</View> : null}
      </View>
      {tag && !stacked ? <View style={styles.rowStatus}>{tag}</View> : null}
      <ChevronRight size={17} color={colors["muted-foreground"]} />
    </Tappable>
  );
}

/** « Afficher des données d'exemple » (ADR 0190), dernière ligne des réglages. */
function ExamplesSwitch({ value, onChange }: { value: boolean; onChange: (on: boolean) => void }) {
  return (
    <View style={styles.row}>
      <RowIcon icon={Eye} tone="neutral" />
      <Text style={[styles.rowLabel, styles.rowText]} numberOfLines={3}>
        {t.rows.examples}
      </Text>
      <Switch
        accessibilityLabel={t.rows.examples}
        value={value}
        onValueChange={(next) => {
          haptic.select();
          onChange(next);
        }}
        trackColor={{ true: colors.primary, false: colors["border-strong"] }}
        thumbColor={colors.surface}
      />
    </View>
  );
}

function Header({
  hub,
  onChange,
  example,
}: {
  hub: ProfileHub;
  onChange: () => Promise<void>;
  example: boolean;
}) {
  const [sending, setSending] = useState(false);

  // Photo changée d'un toucher, comme dans « Ma fiche ».
  async function changePhoto() {
    const source = await choosePhotoSource(t.photoTitle);
    if (!source) return;
    const picked = await pickAvatar(source);
    if ("error" in picked) return toast.error(picked.error);
    const photo = picked.photos[0];
    if (!photo) return;
    setSending(true);
    const status = await uploadPhoto({ purpose: "avatar" }, photo);
    setSending(false);
    if (status !== "ok")
      return toast.error(fr.search.upload[status] ?? fr.search.upload.unavailable);
    forgetProfileSummary();
    toast.success(t.photoDone);
    await onChange();
  }

  const statusLabel = hub.status === "valide" ? null : t.status[hub.status];
  const line = [hub.company, hub.trade, hub.city].filter(Boolean).join(" · ");
  return (
    <View style={styles.header}>
      <Tappable
        role="button"
        aria-label={t.changePhoto}
        onPress={changePhoto}
        disabled={sending || example}
        scaleTo={0.94}
        style={styles.avatarWrap}
      >
        <View style={styles.avatar}>
          {hub.avatarUrl ? (
            <AvatarImage uri={hub.avatarUrl} style={styles.avatarImage} />
          ) : (
            <Text style={styles.initials}>{hub.initials}</Text>
          )}
          {sending ? (
            <View style={styles.avatarBusy}>
              <ActivityIndicator color={colors["primary-foreground"]} />
            </View>
          ) : null}
        </View>
        <View style={styles.camera}>
          <Camera size={14} color={colors.label} />
        </View>
      </Tappable>
      <View style={styles.identity}>
        <Text role="heading" aria-level={1} style={styles.name} numberOfLines={2}>
          {hub.name}
        </Text>
        {line ? (
          <Text style={styles.company} numberOfLines={2}>
            {line}
          </Text>
        ) : null}
        {hub.verified || statusLabel || hub.gradeLevel !== null ? (
          <View style={styles.pills}>
            {hub.verified ? <FicheTag text={t.verified} tone="success" dot /> : null}
            {statusLabel ? <FicheTag text={statusLabel} tone="warning" /> : null}
            {hub.gradeLevel !== null ? (
              <FicheTag text={t.values.level(hub.gradeLevel)} tone="neutral" />
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Carte « Prochaine étape » sur fond bleu clair (refonte « Nette », lot 5) : anneau de la fiche
 * (`profileStrength`), le conseil suivant et son bouton ; « Votre fiche est complète » sinon.
 */
export function NextStep({ hub, example }: { hub: ProfileHub; example: boolean }) {
  const { percent, next } = hub.strength;
  const title = next ? t.tips[next] : t.complete;
  const hint = next ? t.tipHints[next] : t.completeHint;
  return (
    <View style={styles.next}>
      <View
        accessible
        aria-label={[t.strength(percent), next ? `${t.nextStep} : ${title}` : title, hint].join(
          ". ",
        )}
        style={styles.nextHead}
      >
        <ProgressRing percent={percent} size={54} stroke={6} track={colors.surface} />
        <View style={styles.nextText}>
          {next ? <Text style={styles.nextEyebrow}>{t.nextStep.toUpperCase()}</Text> : null}
          <Text style={styles.nextTitle}>{title}</Text>
          <Text style={styles.nextHint}>{hint}</Text>
        </View>
      </View>
      {next ? (
        <FicheButton
          label={t.tipActions[next]}
          icon={TIP_ICON[next]}
          disabled={example}
          onPress={() => router.push(TIP_HREF[next])}
        />
      ) : null}
    </View>
  );
}

/**
 * Cadeau de bienvenue du filleul (ADR 0154) : à choisir sur l'écran « Votre cadeau », puis l'état
 * de l'envoi.
 */
function WelcomeGiftCard({ gift }: { gift: WelcomeGift }) {
  const g = t.welcomeGift;
  return (
    <View style={styles.referral} accessibilityRole="summary">
      <View style={styles.referralHead}>
        <View style={styles.referralIcon}>
          <Gift size={20} color={colors.primary} />
        </View>
        <View style={styles.referralText}>
          <Text style={styles.referralTitle}>{g.title}</Text>
          <Text style={styles.referralLead}>
            {gift.status === "a_choisir"
              ? g.lead(gift.referrer)
              : [
                  gift.item ? g.summary(g.items[gift.item], gift.size) : null,
                  gift.status === "envoye" && gift.sent_at
                    ? g.sent(formatDay(gift.sent_at))
                    : g.pending,
                ]
                  .filter(Boolean)
                  .join(" · ")}
          </Text>
        </View>
      </View>
      {gift.status === "a_choisir" ? (
        <Button label={g.choose} icon={Gift} onPress={() => router.push("/pro-cadeau")} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Carte du cadeau de bienvenue (ADR 0154).
  referral: {
    gap: spacing(3),
    padding: spacing(4),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors["primary-soft"],
    backgroundColor: colors["primary-softer"],
  },
  referralHead: { flexDirection: "row", gap: spacing(3), alignItems: "flex-start" },
  referralIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  referralText: { flex: 1, gap: 2 },
  referralTitle: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  referralLead: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  header: { flexDirection: "row", alignItems: "center", gap: spacing(3.5) },
  avatarWrap: { width: 64, height: 64 },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    overflow: "hidden",
    backgroundColor: colors["primary-soft"],
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: { width: 64, height: 64 },
  avatarBusy: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(17,23,40,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  initials: { fontFamily: font.display, fontSize: 22, color: colors.ink },
  camera: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  identity: { flex: 1, minWidth: 0, gap: spacing(1.5) },
  name: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 30,
    letterSpacing: -0.8,
    color: colors.foreground,
  },
  company: { fontFamily: font.regular, fontSize: 15, lineHeight: 20, color: colors.label },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: spacing(1.5) },
  dossier: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    padding: spacing(4),
    borderRadius: radius.card,
    backgroundColor: colors.primary,
  },
  dossierText: { flex: 1, gap: 2 },
  dossierTitle: { fontFamily: font.bold, fontSize: 16, color: colors["primary-foreground"] },
  dossierHint: { fontFamily: font.regular, fontSize: 13, color: colors["primary-soft"] },
  // Carte « Prochaine étape » (maquette « ProfilApp »).
  next: {
    gap: spacing(4),
    padding: spacing(4),
    borderRadius: radius.card,
    backgroundColor: colors["primary-soft"],
  },
  nextHead: { flexDirection: "row", alignItems: "center", gap: spacing(3.5) },
  nextText: { flex: 1, gap: 2 },
  nextEyebrow: {
    fontFamily: font.bold,
    fontSize: 13,
    letterSpacing: 0.5,
    color: colors["primary-strong"],
  },
  nextTitle: { fontFamily: font.semibold, fontSize: 15, lineHeight: 21, color: colors.foreground },
  nextHint: { fontFamily: font.regular, fontSize: 14, lineHeight: 19, color: colors.label },
  // Lignes façon iPhone.
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 60,
    paddingHorizontal: spacing(3.5),
    paddingVertical: spacing(3),
    backgroundColor: colors.surface,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowLabel: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  rowDetail: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  rowStatus: { flexShrink: 1, maxWidth: "45%" },
  rowStatusStacked: { alignSelf: "flex-start", marginTop: spacing(1) },
  // Disponibilité et portes de la page de la photo (lot 105).
  availability: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    padding: spacing(3.5),
    ...theme.sheet,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  availabilityDot: { width: 12, height: 12, borderRadius: 6, marginHorizontal: spacing(1) },
  dotOn: { backgroundColor: colors.success, boxShadow: `0 0 0 5px ${colors["success-soft"]}` },
  dotOff: { backgroundColor: colors.warning, boxShadow: `0 0 0 5px ${colors["warning-soft"]}` },
  availabilityEdit: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  door: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    padding: spacing(3.5),
    ...theme.sheet,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  doorIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  doorText: { flex: 1, minWidth: 0, gap: spacing(1) },
  doorTitle: { fontFamily: font.display, fontSize: 18, color: colors.foreground },
});
