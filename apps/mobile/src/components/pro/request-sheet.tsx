import type { RequestDetail } from "@menao/validation";
import * as WebBrowser from "expo-web-browser";
import {
  Clock,
  Lock,
  Mail,
  Navigation,
  Phone,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react-native";
import { useState } from "react";
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { AvatarImage } from "@/components/avatar";
import { PhotoViewer } from "@/components/photo-viewer";
import { FicheTag } from "@/components/pro/fiche-kit";
import { SheetDetails } from "@/components/pro/sheet-kit";
import { fr } from "@/i18n/fr";
import { formatLongDate } from "@/lib/dates";
import { formatClock, formatPhone } from "@/lib/format";
import type { RequestSizeView } from "@/lib/job-range";
import { callRequestClient } from "@/lib/pro-requests";
import { publicUrl } from "@/lib/project";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

/**
 * Contenu d'une demande, commun à la fiche d'une demande et à celle d'un chantier (F-455,
 * ADR 0616), comme sur le site : sans cadre, posé dans une carte ou dans une ligne qui s'ouvre.
 * Coordonnées et adresse exacte : seulement une fois le rendez-vous fixé (décision C, ADR 0014).
 */

const t = fr.proRequests;
const st = fr.proLiveRequests;
const l = fr.clientSpace.logement;
const { colors, font, radius, spacing } = theme;

const homeType = (code: string) => (l.types as Record<string, string>)[code] ?? code;

/** Quand le client souhaite commencer. */
export const requestWhen = (r: Pick<RequestDetail, "date_mode" | "date_souhaitee">) =>
  r.date_mode === "date" && r.date_souhaitee
    ? formatLongDate(r.date_souhaitee)
    : r.date_mode === "des_que_possible"
      ? t.dateAsap
      : t.dateUnknown;

const roomsLine = (r: Pick<RequestDetail, "rooms" | "surface">) =>
  [r.rooms.join(", "), r.surface ? fr.surfaces[r.surface] : null].filter(Boolean).join(" · ");

/** Ce qu'il y a à faire, en quelques mots : travaux, sinon pièce et surface. */
export const requestWhat = (r: Pick<RequestDetail, "rooms" | "surface" | "work_types">) =>
  r.work_types.join(", ") || roomsLine(r) || null;

/** « Appartement de 78 m², 3e étage, 1968 » : le logement en une ligne. */
export function requestHomeLine(
  r: Pick<RequestDetail, "logement" | "lieu_type" | "rooms" | "surface">,
): string | null {
  const h = r.logement;
  const type = h?.type ? homeType(h.type) : r.lieu_type ? fr.lieux[r.lieu_type] : null;
  if (!type) return roomsLine(r) || null;
  return [
    st.homeLine(type, h?.surface_m2 ?? null),
    h?.type === "appartement" && h.etage != null ? l.floor(h.etage) : null,
    h?.annee_construction ? String(h.annee_construction) : null,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Photos du client : vignettes ouvertes en grand d'un appui. */
function RequestPhotos({ urls }: { urls: string[] }) {
  const [viewing, setViewing] = useState<number | null>(null);
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={styles.photos}>
          {urls.map((url, i) => (
            <Pressable
              key={url}
              role="button"
              aria-label={t.photo(i + 1)}
              onPress={() => setViewing(i)}
            >
              <Image source={{ uri: url }} style={styles.photo} alt="" />
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <PhotoViewer photos={urls} index={viewing} onClose={() => setViewing(null)} />
    </>
  );
}

/** Les mots du client, en citation, son message et ses photos. */
export function RequestWords({
  detail: r,
  photoUrls,
}: {
  detail: RequestDetail;
  photoUrls: string[];
}) {
  return (
    <>
      <Text style={styles.quote}>{st.quoted(r.description.trim())}</Text>
      {r.message ? (
        <View style={styles.tight}>
          <Text style={styles.small}>{t.messageForYou}</Text>
          <Text style={styles.strong}>{r.message}</Text>
        </View>
      ) : null}
      {photoUrls.length > 0 ? <RequestPhotos urls={photoUrls} /> : null}
    </>
  );
}

function IconLine({ icon: Icon, children }: { icon: LucideIcon; children: string }) {
  return (
    <View style={styles.iconLine}>
      <Icon size={16} color={colors["muted-foreground"]} style={styles.iconTop} />
      <Text style={[styles.small, styles.flex]}>{children}</Text>
    </View>
  );
}

/** Quand rappeler le client. */
export function RequestCallback({ detail: r }: { detail: RequestDetail }) {
  return (
    <IconLine icon={Clock}>
      {r.callback_mode === "plage" && r.callback_from && r.callback_to
        ? t.callbackRange(formatClock(r.callback_from), formatClock(r.callback_to))
        : t.callbackAsap}
    </IconLine>
  );
}

/** « Le résumé de MENAO » : la demande reformulée, avec sa mise en garde. */
export function RequestBrief({ text }: { text: string }) {
  return (
    <>
      <Text style={styles.body}>{text}</Text>
      <IconLine icon={Sparkles}>{t.briefNote}</IconLine>
    </>
  );
}

/** Le chantier demandé en détail : pièces, travaux, puis le logement (F-237). */
export function RequestDetails({
  detail: r,
  full = false,
}: {
  detail: RequestDetail;
  /** Fiche d'un chantier : budget et début compris (en tête de la fiche d'une demande). */
  full?: boolean;
}) {
  const d = st.detail;
  const home = r.logement;
  const type = home?.type
    ? [
        homeType(home.type),
        home.type === "appartement" && home.etage != null ? l.floor(home.etage) : null,
        home.type === "appartement" && home.ascenseur ? l.withLift : null,
      ]
        .filter(Boolean)
        .join(", ")
    : null;
  const surface = [
    home?.surface_m2 ? l.surface(home.surface_m2) : null,
    home?.pieces ? l.rooms(home.pieces) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const items = [
    [d.lieu, type ?? (r.lieu_type ? fr.lieux[r.lieu_type] : null)],
    [d.surface, surface || null],
    [d.rooms, roomsLine(r) || null],
    [d.trade, r.trade],
    [d.works, r.work_types.join(", ") || null],
    [d.year, home?.annee_construction ? String(home.annee_construction) : null],
    [d.heating, home?.chauffage ? (l.chauffages[home.chauffage] ?? null) : null],
    [d.status, home?.statut ? (l.statuts[home.statut] ?? null) : null],
    ...(full
      ? [
          [d.budget, r.budget ? fr.budgets[r.budget] : null],
          [d.start, requestWhen(r)],
        ]
      : []),
  ].filter((item): item is [string, string] => Boolean(item[1]));
  return (
    <>
      <SheetDetails items={items} />
      {full && r.autres_metiers.length > 0 ? (
        // Chantier à plusieurs métiers (ADR 0167) : utile aussi au moment de préparer le devis.
        <Text style={styles.note}>{t.otherTrades(r.autres_metiers.join(", "))}</Text>
      ) : null}
    </>
  );
}

/**
 * « Taille estimée » (F-334, ADR 0517), jamais montrée au particulier : classe et fourchette, ce sur
 * quoi elle repose, et le budget du client quand il l'a donné (il passe toujours avant).
 */
export function RequestSize({
  size,
  budget,
}: {
  size: RequestSizeView;
  budget: RequestDetail["budget"];
}) {
  return (
    <>
      <View style={styles.tight}>
        <Text style={styles.headline}>{size.headline}</Text>
        <Text style={styles.small}>
          {[size.basedOn, t.size.notQuote].filter(Boolean).join(" ")}
        </Text>
      </View>
      {budget ? (
        <View style={styles.tight}>
          <Text style={styles.strong}>{t.size.budget(t.size.budgets[budget])}</Text>
          <Text style={styles.small}>{t.size.budgetFirst}</Text>
        </View>
      ) : null}
      <View style={styles.chips}>
        {size.inRange ? <FicheTag text={t.size.inRange} tone="primary" /> : null}
        <FicheTag text={size.confidence} tone="neutral" />
      </View>
    </>
  );
}

/** Tant que le rendez-vous n'est pas fixé : ce que l'artisan verra, et quand. */
export function RequestContactLocked() {
  return <IconLine icon={Lock}>{t.contactAfter}</IconLine>;
}

function ContactLine({
  icon: Icon,
  label,
  after,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  after?: React.ReactNode;
  onPress: () => void;
}) {
  return (
    <Tappable role="link" aria-label={label} onPress={onPress} style={styles.contact}>
      <Icon size={18} color={colors["primary-strong"]} />
      <Text style={styles.contactText} numberOfLines={1}>
        {label}
      </Text>
      {after}
    </Tappable>
  );
}

/** Photo du client, à la place de l'icône de sa ligne ; rien sans photo. */
export const clientPhoto = (r: Pick<RequestDetail, "client">) =>
  r.client.avatar_path ? (
    <AvatarImage uri={publicUrl("avatars", r.client.avatar_path)} style={styles.linePhoto} />
  ) : undefined;

/**
 * Le client une fois le rendez-vous fixé : photo, téléphone, e-mail, adresse et carte. `person` à
 * `false` sous une ligne qui porte déjà son nom et son adresse (fiche d'un chantier, F-455).
 */
export function RequestContact({
  detail: r,
  person = true,
}: {
  detail: RequestDetail;
  person?: boolean;
}) {
  const name = [r.client.first_name, r.client.last_name].filter(Boolean).join(" ");
  const place = r.adresse ?? [r.code_postal, r.ville_nom].filter(Boolean).join(" ");
  const { phone, email } = r.client;
  return (
    <>
      {person ? (
        <View style={styles.person}>
          {/* Photo du client une fois la demande acceptée (ADR 0360), sinon son initiale. */}
          {r.client.avatar_path ? (
            <AvatarImage uri={publicUrl("avatars", r.client.avatar_path)} style={styles.avatar} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{(r.client.first_name ?? "?").charAt(0)}</Text>
            </View>
          )}
          <View style={styles.flex}>
            <Text style={styles.name}>{name || t.client}</Text>
            {place ? <Text style={styles.small}>{place}</Text> : null}
          </View>
        </View>
      ) : null}
      <View>
        {phone ? (
          <ContactLine
            icon={Phone}
            label={formatPhone(phone)}
            // Numéro confirmé par un code SMS (lot 117, ADR 0501).
            after={
              r.phone_verified ? (
                <View style={styles.verified}>
                  <ShieldCheck size={14} color={colors.success} />
                  <Text style={styles.verifiedText}>{t.phoneVerified}</Text>
                </View>
              ) : undefined
            }
            // Appel tracé comme essai de contact (ADR 0501).
            onPress={() => callRequestClient(r.id, phone)}
          />
        ) : null}
        {email ? (
          <ContactLine
            icon={Mail}
            label={email}
            onPress={() => void Linking.openURL(`mailto:${email}`)}
          />
        ) : null}
        {r.lat !== null && r.lon !== null ? (
          <ContactLine
            icon={Navigation}
            label={t.openMap}
            onPress={() =>
              void WebBrowser.openBrowserAsync(
                `https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lon}#map=17/${r.lat}/${r.lon}`,
              )
            }
          />
        ) : null}
      </View>
      <RequestCallback detail={r} />
      {r.hors_zone ? <Text style={styles.outside}>{t.outsideZone}</Text> : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  linePhoto: { width: 40, height: 40, borderRadius: 12 },
  tight: { gap: spacing(1) },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 24, color: colors.foreground },
  quote: { fontFamily: font.regular, fontSize: 17, lineHeight: 26, color: colors.foreground },
  strong: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: colors.foreground },
  small: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  headline: {
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.4,
    color: colors.foreground,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(1.5) },
  photos: { flexDirection: "row", gap: spacing(2.5) },
  photo: { width: 92, height: 92, borderRadius: 14, backgroundColor: colors["primary-soft"] },
  iconLine: { flexDirection: "row", alignItems: "flex-start", gap: spacing(2.5) },
  iconTop: { marginTop: 2 },
  note: {
    overflow: "hidden",
    borderRadius: radius.input,
    backgroundColor: colors["primary-softer"],
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3),
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["primary-strong"],
  },
  person: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["primary-soft"],
  },
  avatarText: { fontFamily: font.bold, fontSize: 17, color: colors["primary-strong"] },
  name: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  contact: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing(3) },
  contactText: {
    flexShrink: 1,
    fontFamily: font.semibold,
    fontSize: 16,
    color: colors["primary-strong"],
  },
  verified: { flexDirection: "row", alignItems: "center", gap: 4 },
  verifiedText: { fontFamily: font.medium, fontSize: 13, color: colors.success },
  outside: {
    overflow: "hidden",
    borderRadius: radius.input,
    backgroundColor: colors["warning-soft"],
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2.5),
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.warning,
  },
});
