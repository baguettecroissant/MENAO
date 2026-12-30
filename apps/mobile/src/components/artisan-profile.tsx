import {
  availability,
  companyInitials,
  parisToday,
  respondsFast,
  reviewStars,
  tradeTitle,
  type PublicShowcase,
} from "@menao/core";
import {
  BadgeCheck,
  Clock,
  GraduationCap,
  HeartHandshake,
  ShieldCheck,
  Star,
  type LucideIcon,
} from "lucide-react-native";
import { Fragment, useState, type ReactNode } from "react";
import {
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { BeforeAfter } from "@/components/before-after";
import { MenaoScore } from "@/components/menao-score";
import { PhotoViewer } from "@/components/photo-viewer";
import { NamedDoor } from "@/components/scene/door-arts";
import { EnamelPlate } from "@/components/scene/enamel-plate";
import { HungPhotos, WallScreen } from "@/components/scene/front-wall";
import { InView } from "@/components/scene/in-view";
import { PaperSheet, PaperStamp } from "@/components/scene/paper-card";
import { PencilTick } from "@/components/scene/pencil-tick";
import { ScoreBreakdown } from "@/components/score-breakdown";
import { fr } from "@/i18n/fr";
import { formatLongDate } from "@/lib/dates";
import type { ArtisanPage, PublicReview } from "@/lib/requests";
import { usePublicShowcases } from "@/lib/showcase";
import { LinkText } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.profile;
const { colors, font, radius, spacing } = theme;
/** Au-delà, une raison sociale prend une taille plus petite. */
const LONG_NAME = 20;
/** Chantiers « avant et après » montrés d'office. */
const VISIBLE_SHOWCASES = 3;
/** Avis affichés avant « Afficher les N avis ». */
const VISIBLE_REVIEWS = 3;

type Profile = ArtisanPage["profile"];

/**
 * Fiche d'un artisan (F-10, F-444), comme sur le site (F-358) : on arrive devant chez lui, sur un
 * mur à la couleur de son métier où sont accrochés son portrait et ses chantiers ; puis sa
 * présentation, ses photos, ses notes et ses avis, la feuille de contrôle de l'équipe et ses
 * expertises. `door` : ce qu'on lit sous sa porte, en fin de page.
 * Jamais de téléphone ni d'e-mail avant l'acceptation de la demande.
 */
export function ArtisanProfileScreen({
  page,
  tradeCode,
  door,
  footer,
}: {
  page: ArtisanPage;
  /** Métier recherché : affiché s'il est exercé, sinon le métier principal. */
  tradeCode?: string | null;
  door?: ReactNode;
  footer?: ReactNode;
}) {
  const { profile, photoUrls, reviews } = page;
  const showcases = usePublicShowcases(profile.id);
  const trade = profile.trades.find((one) => one.code === tradeCode) ?? profile.trades[0];
  return (
    <WallScreen
      trade={trade?.code}
      footer={footer}
      wall={
        <>
          <HungPhotos
            name={profile.display_name}
            avatar={page.avatarUrl}
            logo={profile.image_logo}
            photos={photoUrls}
          />
          <Front profile={profile} trade={trade ? tradeTitle(trade, profile.feminine) : ""} />
        </>
      }
    >
      {profile.presentation ? (
        <Section title={t.about(profile.display_name)}>
          <Text style={styles.words}>{profile.presentation}</Text>
          {profile.company_name ? (
            <Text style={styles.small}>
              {t.company} : {profile.company_name}
            </Text>
          ) : null}
        </Section>
      ) : null}

      {showcases.length > 0 ? (
        <Section title={fr.showcase.publicTitle}>
          <ProfileShowcases items={showcases} />
        </Section>
      ) : null}

      {/* Sans photo, la partie n'apparaît pas (lot 61, ADR 0351). */}
      {photoUrls.length > 0 ? (
        <Section title={t.recent}>
          <PhotoGallery urls={photoUrls} />
        </Section>
      ) : null}

      <Section title={t.clientReviews}>
        {profile.menao_score ? (
          <View style={styles.card}>
            <MenaoScore score={profile.menao_score} titled />
          </View>
        ) : null}
        {profile.score ? (
          <View style={styles.card}>
            <ScoreBreakdown score={profile.score} />
          </View>
        ) : (
          <View style={styles.empty}>
            <BadgeCheck size={20} color={colors.label} />
            <Text style={styles.emptyText}>{t.scoreEmpty}</Text>
          </View>
        )}
        {reviews.length > 0 ? (
          <Reviews reviews={reviews} artisanName={profile.display_name} />
        ) : null}
        {profile.google ? (
          <View style={styles.google}>
            <Text style={styles.strong}>
              {t.google(
                profile.google.rating.toLocaleString("fr-FR", { minimumFractionDigits: 1 }),
                profile.google.count,
              )}
            </Text>
            <LinkText
              label={t.googleLink}
              onPress={() => profile.google && Linking.openURL(profile.google.url)}
            />
          </View>
        ) : null}
        <Text style={styles.small}>{t.reviewsRule}</Text>
      </Section>

      <Guarantees profile={profile} />

      {profile.work_types.length > 0 ? (
        <Section title={t.expertise}>
          <View style={styles.skills}>
            {profile.work_types.map((work) => (
              <Text key={work.code} style={styles.skill}>
                {work.label}
              </Text>
            ))}
          </View>
        </Section>
      ) : null}

      {profile.partners.length > 0 ? (
        <Section title={t.partners}>
          <Text style={styles.text}>{t.partnersHint(profile.display_name)}</Text>
          {profile.partners.map((partner) => (
            <View key={partner.id} style={styles.partner}>
              <EnamelPlate text={companyInitials(partner.name)} width={56} />
              <View style={styles.partnerText}>
                <Text style={styles.strong}>{partner.name}</Text>
                {partner.trade ? <Text style={styles.small}>{partner.trade}</Text> : null}
              </View>
            </View>
          ))}
        </Section>
      ) : null}

      {door ? <Door name={profile.display_name}>{door}</Door> : null}
    </WallScreen>
  );
}

/** Ce qu'on lit sur le mur : son nom, son métier, ses pastilles et ses repères. */
function Front({ profile, trade }: { profile: Profile; trade: string }) {
  const avail = availability(
    { paused: profile.paused, availableFrom: profile.available_from },
    parisToday(),
  );
  const zone =
    profile.zone.mode === "rayon" && profile.zone.radius_km
      ? fr.results.zoneRadius(profile.zone.radius_km, profile.zone.city)
      : fr.results.zoneCommunes(profile.zone.communes);
  const years = profile.experience_years;
  const facts: [string, string][] = [
    ...(years === null ? [] : [[t.experience, t.experienceValue(years)] as [string, string]]),
    [t.zone, zone],
    // Jamais « vérifiée » avant la vérification : l'aperçu s'ouvre dès l'inscription.
    ...(profile.verified
      ? [
          (profile.decennale_exempt
            ? [t.insuranceRcPro, t.insuranceRcProValue]
            : [t.insurance, t.insuranceValue]) as [string, string],
        ]
      : []),
  ];
  return (
    <View style={styles.front}>
      <Text role="heading" aria-level={1} style={styles.nameBlock}>
        <Text style={[styles.name, profile.display_name.length > LONG_NAME && styles.nameLong]}>
          {profile.display_name}
        </Text>
        {trade ? <Text style={styles.trade}>{`\n${trade}`}</Text> : null}
      </Text>
      <View style={styles.pills}>
        {profile.verified ? (
          <Pill icon={ShieldCheck} color={colors["primary-strong"]} text={t.verifiedBadge} />
        ) : null}
        {avail.kind === "paused" ? (
          <Pill color={colors.label} text={t.unavailable} />
        ) : avail.kind === "from" ? (
          <Pill color={colors.label} text={fr.results.availableFrom(formatLongDate(avail.date))} />
        ) : (
          <Pill dot color={colors.success} text={fr.results.availableNow} />
        )}
        {respondsFast(profile.response_minutes) ? (
          <Pill icon={Clock} color={colors["primary-strong"]} text={t.fastResponse} />
        ) : null}
      </View>
      {profile.recommended_by ? (
        <View style={styles.recommended}>
          <HeartHandshake size={17} color={colors.foreground} />
          <Text style={styles.recommendedText}>{t.recommendedBy(profile.recommended_by.name)}</Text>
        </View>
      ) : null}
      <View style={styles.facts}>
        {facts.map(([label, value]) => (
          <View key={label} style={styles.fact}>
            <Text style={styles.factLabel}>{label}</Text>
            <Text style={styles.factValue}>{value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Pastille blanche posée sur le mur. */
function Pill({
  icon: Icon,
  dot = false,
  color,
  text,
}: {
  icon?: LucideIcon;
  dot?: boolean;
  color: string;
  text: string;
}) {
  return (
    <View style={styles.pill}>
      {Icon ? <Icon size={15} color={color} strokeWidth={2.2} /> : null}
      {dot ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
      <Text style={[styles.pillText, { color }]}>{text}</Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text role="heading" aria-level={2} style={styles.heading}>
        {title}
      </Text>
      {children}
    </View>
  );
}

/** « Avant et après » (F-490, ADR 0651) : des chantiers finis, montrés avec l'accord du client. */
function ProfileShowcases({ items }: { items: PublicShowcase[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, VISIBLE_SHOWCASES);
  return (
    <View style={styles.showcases}>
      {shown.map((item) => (
        <View key={item.id} style={styles.showcase}>
          <BeforeAfter before={item.before} after={item.after} title={item.title} />
          <Text style={styles.strong}>{item.title}</Text>
          {item.city ? <Text style={styles.small}>{item.city}</Text> : null}
          {item.body ? <Text style={styles.text}>{item.body}</Text> : null}
        </View>
      ))}
      {items.length > shown.length ? (
        <LinkText label={fr.showcase.showAll(items.length)} onPress={() => setAll(true)} />
      ) : null}
      <Text style={styles.small}>{fr.showcase.publicRule}</Text>
    </View>
  );
}

/** Chantiers récents : le premier en grand, les autres autour ; un appui les ouvre en plein écran. */
function PhotoGallery({ urls }: { urls: string[] }) {
  const [viewing, setViewing] = useState<number | null>(null);
  // Nombre pair de photos : la dernière, seule sur sa ligne, la remplit.
  const wide = (i: number) => i > 0 && i === urls.length - 1 && urls.length % 2 === 0;
  return (
    <>
      <View style={styles.gallery}>
        {urls.map((uri, i) => (
          <Pressable
            key={uri}
            role="button"
            aria-label={fr.photoViewer.open(i + 1, urls.length)}
            onPress={() => setViewing(i)}
            style={({ pressed }) => [
              i === 0 ? styles.photoFirst : wide(i) ? styles.photoWide : styles.photo,
              pressed && styles.pressed,
            ]}
          >
            <Image source={{ uri }} style={styles.photoImage} alt="" />
          </Pressable>
        ))}
      </View>
      <PhotoViewer photos={urls} index={viewing} onClose={() => setViewing(null)} />
    </>
  );
}

type Check = { title: string; detail?: string | null; tags?: string[]; declared?: boolean };

/**
 * Garanties et assurances : la feuille de contrôle de l'équipe, cochée au crayon et tamponnée si le
 * dossier est vérifié. Ce que l'artisan déclare lui-même n'est jamais coché.
 */
function Guarantees({ profile }: { profile: Profile }) {
  const until = (one: { valid_until: string | null; insurer: string | null } | null) =>
    one?.valid_until ? t.decennaleUntil(formatLongDate(one.valid_until), one.insurer) : null;
  const checks: Check[] = [
    ...(profile.verified
      ? [{ title: t.verifiedTitle, detail: t.verifiedDetail(profile.decennale_exempt) }]
      : []),
    ...(profile.decennale_exempt
      ? [{ title: t.decennaleExemptTitle, detail: t.decennaleExemptDetail }]
      : profile.decennale?.valid_until
        ? [{ title: t.decennaleTitle, detail: until(profile.decennale) }]
        : []),
    ...(profile.rc_pro?.valid_until
      ? [{ title: t.rcProTitle, detail: until(profile.rc_pro) }]
      : []),
    ...(profile.diplome
      ? [
          {
            title: t.diplomaTitle(fr.diplomesMetier[profile.diplome]),
            detail: t.diplomaDetail,
            declared: true,
          },
        ]
      : []),
    ...profile.certifications.map((c) => ({
      title: t.certificationTitle(c.type),
      detail: t.certificationDetail(c.numero, formatLongDate(c.valid_until)),
    })),
    ...(profile.rge.length > 0
      ? [{ title: t.rgeTitle, detail: t.rgeDetail, tags: profile.rge.map((q) => q.domain) }]
      : []),
  ];
  if (checks.length === 0) return null;
  return (
    <InView>
      {(seen) => (
        <PaperSheet style={[styles.sheet, profile.verified && styles.sheetStamped]}>
          <Text role="heading" aria-level={2} style={styles.heading}>
            {t.guarantees}
          </Text>
          <View style={styles.checks}>
            {checks.map(({ title, detail, tags, declared }, i) => (
              <View key={`${title}-${i}`} style={styles.check}>
                {declared ? (
                  <GraduationCap size={22} color={colors.label} />
                ) : (
                  <PencilTick shown={seen} delay={250 + i * 180} size={24} />
                )}
                <View style={styles.checkText}>
                  <Text style={styles.strong}>{title}</Text>
                  {detail ? <Text style={styles.checkDetail}>{detail}</Text> : null}
                  {tags ? (
                    <View style={styles.tags}>
                      {tags.map((tag) => (
                        <Text key={tag} style={styles.tag}>
                          {tag}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
          {profile.verified && seen ? (
            <View aria-hidden pointerEvents="none" style={styles.stamp}>
              <PaperStamp text={t.verifiedBadge.toUpperCase()} delay={250 + checks.length * 180} />
            </View>
          ) : null}
        </PaperSheet>
      )}
    </InView>
  );
}

function Reviews({ reviews, artisanName }: { reviews: PublicReview[]; artisanName: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? reviews : reviews.slice(0, VISIBLE_REVIEWS);
  return (
    <View aria-label={t.reviews} style={styles.reviews}>
      {shown.map((review, i) => (
        <Fragment key={review.id}>
          {i > 0 ? <View style={styles.rule} /> : null}
          <ReviewItem review={review} artisanName={artisanName} />
        </Fragment>
      ))}
      {all || reviews.length <= VISIBLE_REVIEWS ? null : (
        <LinkText label={t.showAllReviews(reviews.length)} onPress={() => setAll(true)} />
      )}
    </View>
  );
}

function ReviewItem({ review, artisanName }: { review: PublicReview; artisanName: string }) {
  const stars = reviewStars(review.score);
  return (
    <View style={styles.review}>
      <View style={styles.reviewHead}>
        <View style={styles.reviewWho}>
          <Text style={styles.strong}>{review.author}</Text>
          <Text style={styles.small}>
            {review.experienceOn
              ? t.receivedOn(formatLongDate(review.experienceOn))
              : formatLongDate(review.createdAt.slice(0, 10))}
          </Text>
        </View>
        <View style={styles.verified}>
          <BadgeCheck size={16} color={colors.success} />
          <Text style={styles.verifiedText}>{t.verified}</Text>
        </View>
      </View>
      <View role="img" aria-label={t.stars(review.score, stars)} style={styles.stars}>
        {Array.from({ length: 5 }, (_, i) => (
          <Star
            key={i}
            size={16}
            color={i < stars ? colors.primary : colors["border-strong"]}
            fill={i < stars ? colors.primary : "transparent"}
          />
        ))}
      </View>
      <Text style={styles.comment}>{review.comment}</Text>
      {review.reply ? (
        <View style={styles.reply}>
          <Text style={styles.strong}>{t.replyFrom(artisanName)}</Text>
          <Text style={styles.text}>{review.reply}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Sa porte, à son nom : la demande s'engage dans la fente quand on y arrive. */
function Door({ name, children }: { name: string; children: ReactNode }) {
  const window = useWindowDimensions();
  const width = Math.min(window.width - 2 * spacing(5), 416);
  return (
    <InView>
      {(seen) => (
        <View style={[styles.door, { width }]}>
          <View style={styles.doorPhoto}>
            <NamedDoor
              name={name}
              width={width}
              height={width * 0.98}
              letter={seen ? "out" : "hidden"}
            />
          </View>
          <View style={styles.doorText}>{children}</View>
        </View>
      )}
    </InView>
  );
}

const styles = StyleSheet.create({
  showcases: { gap: spacing(6) },
  showcase: { gap: spacing(1.5) },
  pressed: { opacity: 0.85 },
  // Le mur.
  front: { gap: spacing(4) },
  nameBlock: { color: colors.foreground },
  name: { fontFamily: font.display, fontSize: 36, lineHeight: 38, letterSpacing: -1.4 },
  nameLong: { fontSize: 29, lineHeight: 32, letterSpacing: -1 },
  trade: { fontFamily: font.display, fontSize: 19, lineHeight: 30, letterSpacing: -0.4 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    paddingVertical: spacing(1.5),
    paddingHorizontal: spacing(3),
    borderRadius: radius.pill,
    backgroundColor: "#ffffff",
    boxShadow: "0 1px 2px rgba(60, 30, 5, 0.24)",
  },
  pillText: { fontFamily: font.semibold, fontSize: 14, lineHeight: 19 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  recommended: { flexDirection: "row", alignItems: "center", gap: spacing(1.5) },
  recommendedText: { flex: 1, fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  facts: { borderTopWidth: 1, borderTopColor: "rgba(17, 23, 40, 0.22)" },
  fact: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing(4),
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(17, 23, 40, 0.22)",
  },
  factLabel: { fontFamily: font.regular, fontSize: 16, color: "rgba(17, 23, 40, 0.8)" },
  factValue: {
    flexShrink: 1,
    fontFamily: font.semibold,
    fontSize: 16,
    textAlign: "right",
    color: colors.foreground,
  },
  // La feuille.
  section: { gap: spacing(5) },
  heading: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 29,
    letterSpacing: -0.8,
    color: colors.foreground,
  },
  words: { fontFamily: font.regular, fontSize: 18, lineHeight: 28.5, color: colors.foreground },
  text: { fontFamily: font.regular, fontSize: 16, lineHeight: 23, color: colors.label },
  small: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  strong: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: colors.foreground },
  gallery: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  photoFirst: { width: "100%", aspectRatio: 4 / 3 },
  photoWide: { width: "100%", aspectRatio: 2 },
  photo: { flexBasis: "40%", flexGrow: 1, aspectRatio: 1 },
  photoImage: {
    width: "100%",
    height: "100%",
    borderRadius: 14,
    backgroundColor: colors["primary-soft"],
  },
  card: {
    padding: spacing(5),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  empty: { flexDirection: "row", gap: spacing(2) },
  emptyText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 23,
    color: colors.label,
  },
  google: { gap: spacing(1) },
  reviews: { gap: spacing(5) },
  rule: { height: 1, backgroundColor: colors.border },
  review: { gap: spacing(2.5) },
  reviewHead: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3) },
  reviewWho: { flex: 1, gap: 1 },
  verified: { flexDirection: "row", alignItems: "center", gap: spacing(1), paddingTop: 2 },
  verifiedText: { fontFamily: font.semibold, fontSize: 14, color: colors.success },
  stars: { flexDirection: "row", gap: 2 },
  comment: { fontFamily: font.regular, fontSize: 17, lineHeight: 26, color: colors.foreground },
  reply: {
    gap: spacing(1),
    borderLeftWidth: 2,
    borderLeftColor: colors["border-strong"],
    paddingLeft: spacing(3.5),
  },
  // Feuille de contrôle.
  sheet: { paddingTop: spacing(9), paddingBottom: spacing(6), paddingLeft: 30, paddingRight: 20 },
  sheetStamped: { paddingBottom: spacing(20) },
  checks: { marginTop: spacing(5) },
  check: {
    flexDirection: "row",
    gap: spacing(3),
    paddingVertical: spacing(3.5),
    borderTopWidth: 1,
    borderTopColor: "rgba(120, 98, 52, 0.26)",
  },
  checkText: { flex: 1, gap: 2 },
  checkDetail: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing(1.5), paddingTop: spacing(1.5) },
  tag: {
    overflow: "hidden",
    paddingVertical: 3,
    paddingHorizontal: spacing(2.5),
    borderRadius: 11,
    backgroundColor: colors["primary-soft"],
    fontFamily: font.semibold,
    fontSize: 13,
    color: colors["primary-strong"],
  },
  stamp: { position: "absolute", right: 18, bottom: 26, opacity: 0.86 },
  // Expertises, partenaires.
  skills: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  skill: {
    paddingVertical: 9,
    paddingHorizontal: spacing(4),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    fontFamily: font.medium,
    fontSize: 15,
    color: colors.foreground,
  },
  partner: { flexDirection: "row", alignItems: "center", gap: spacing(4) },
  partnerText: { flex: 1 },
  // Sa porte.
  door: {
    alignSelf: "center",
    borderRadius: 24,
    backgroundColor: colors.surface,
    boxShadow: "0 0 0 1px rgba(17, 23, 40, 0.06), 0 24px 48px -24px rgba(17, 23, 40, 0.42)",
  },
  doorPhoto: { overflow: "hidden", borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  doorText: { gap: spacing(3), padding: spacing(6) },
});
