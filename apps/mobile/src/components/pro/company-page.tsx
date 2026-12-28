import {
  companyInitials,
  isDocumentInOrder,
  nextDocumentExpiry,
  sireneDisplayName,
  teamCan,
  type CompanyDocumentLine,
  type TeamPermission,
} from "@menao/core";
import type { Href } from "expo-router";
import {
  BadgeCheck,
  Building2,
  Check,
  CreditCard,
  FileCheck2,
  FileClock,
  FileCog,
  FileText,
  ImageIcon,
  MapPin,
  Percent,
  Phone,
  Send,
  Star,
  Users,
  Wrench,
} from "lucide-react-native";
import { useState, type ComponentProps } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { CompanyEInvoice } from "@/components/pro/company-einvoice";
import { CompanyIban } from "@/components/pro/company-iban";
import { RenewalAlert } from "@/components/pro/company-renewal";
import { FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { FoldLine, FoldRow, FoldSection } from "@/components/pro/fold";
import { enter } from "@/components/pro/profile-hub";
import { EnamelPlate } from "@/components/scene/enamel-plate";
import { fr } from "@/i18n/fr";
import { loadCompanySummaries, type CompanySummaries } from "@/lib/company";
import { useExamplesActive } from "@/lib/examples";
import { formatDay } from "@/lib/format";
import { loadPlanCard, type PlanCard } from "@/lib/plan";
import { loadProfileHub, type ProfileHub } from "@/lib/profile-hub";
import type { HubStatus } from "@/lib/profile-hub-status";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proCompanyPage;
const rows = fr.proHub.rows;
const { colors, font, spacing } = theme;

/**
 * « Mon entreprise » dans l'appli (lot 105, ADR 0449 ; F-455, ADR 0616), comme sur le site : tout
 * ce qui ne se voit pas sur la fiche publique, en quatre groupes de lignes. Une ligne dit où l'on
 * en est, en couleur seulement si elle attend un geste ; le détail et les réglages sont à un
 * toucher, sur leur écran ou sur place. Chaque ligne selon la place dans l'équipe (ADR 0241). Ma
 * formule : ni prix ni achat (CLAUDE.md règle 10).
 */
export function CompanyPageScreen() {
  const [hub, reload] = useFocusData(loadProfileHub);
  const [plan, reloadPlan] = useFocusData(loadPlanCard, undefined, "entreprise:formule");
  const [lines, reloadLines] = useFocusData(loadCompanySummaries, undefined, "entreprise:resumes");
  const example = useExamplesActive();
  if (hub === undefined || plan === undefined || lines === undefined) {
    return <FicheSkeleton title={t.title} />;
  }
  return (
    <FicheScreen
      title={t.title}
      onRefresh={() => Promise.all([reload(), reloadPlan(), reloadLines()])}
    >
      {hub === null ? (
        <Notice tone="error">{t.loadError}</Notice>
      ) : (
        <CompanyContent
          hub={hub}
          plan={plan}
          lines={lines}
          example={example}
          onChanged={reloadLines}
        />
      )}
    </FicheScreen>
  );
}

function CompanyContent({
  hub,
  plan,
  lines,
  example,
  onChanged,
}: {
  hub: ProfileHub;
  plan: PlanCard | null;
  lines: CompanySummaries | null;
  example: boolean;
  onChanged: () => Promise<void>;
}) {
  const position = hub.teamPosition ?? "patron";
  const can = (permission: TeamPermission) => teamCan(position, permission);
  const patron = position === "patron";
  const { business } = hub;
  const { renewal } = business.compliance;
  // Exemples (ADR 0184) : les mêmes lignes, sans écran derrière.
  const link = (href: Href) => (example ? null : href);
  const money = can("subscription") || can("money") || can("accounting") || patron;
  const showPlan = can("subscription") && !example;
  const team = can("team") ? hub.team : null;
  const einvoice = patron ? lines?.einvoice : null;
  return (
    <>
      <Animated.View entering={enter(0)} style={styles.head}>
        <Logo url={hub.logoUrl} name={business.name} />
        <View style={styles.headText}>
          <Text role="heading" aria-level={1} style={styles.name}>
            {business.name}
          </Text>
          <Identity hub={hub} patron={patron} />
        </View>
      </Animated.View>

      {can("dossier") && renewal ? (
        <Animated.View entering={enter(1)}>
          <RenewalAlert renewal={renewal} href={link(documentHref(renewal.type))} />
        </Animated.View>
      ) : null}

      {can("dossier") ? (
        <Animated.View entering={enter(1)}>
          <Papers hub={hub} link={link} />
        </Animated.View>
      ) : null}

      {money ? (
        <Animated.View entering={enter(2)}>
          <FoldSection title={t.money.title}>
            {can("subscription") ? (
              <Row
                icon={CreditCard}
                title={t.money.online}
                {...summary(hub.statuses.payments, t.money.onlineOn)}
                href={link("/pro-paiements")}
              />
            ) : null}
            {patron && lines ? <CompanyIban iban={lines.iban} onSaved={onChanged} /> : null}
            {/* « TVA et mentions des factures » (lot 118, ADR 0502) : le responsable l'enregistre. */}
            {patron && lines?.vat ? (
              <Row
                icon={Percent}
                title={t.money.vat}
                {...(lines.vat.pending
                  ? { alert: t.money.vatToConfirm }
                  : {
                      detail: t.money.vatValue(
                        fr.proVat.regimes[lines.vat.regime].label,
                        lines.vat.regime === "franchise" ? null : lines.vat.debits,
                      ),
                    })}
                href={link("/pro-tva")}
              />
            ) : null}
            {/* Lot 116 (ADR 0499) : prix, conditions, échéancier et document des devis. */}
            {can("money") && !example ? (
              <Row
                icon={FileCog}
                title={t.money.quoteSettings}
                detail={
                  lines ? t.money.schedule(lines.schedule.deposit, lines.schedule.start) : null
                }
                href={{ pathname: "/pro-reglages-devis", params: { depuis: "entreprise" } }}
              />
            ) : null}
            {can("accounting") && !example ? (
              <Row
                icon={Send}
                title={fr.proAccountant.title}
                detail={lines ? accountantSummary(lines.accountant) : null}
                href="/pro-comptable"
              />
            ) : null}
          </FoldSection>
        </Animated.View>
      ) : null}

      {can("storefront") ? (
        <Animated.View entering={enter(3)}>
          <FoldSection title={t.activity.title}>
            <Row
              icon={Building2}
              title={rows.company}
              {...summary(
                hub.statuses.company,
                [business.legalForm, sireneDisplayName(hub.city)].filter(Boolean).join(" · "),
              )}
              href={link("/pro-entreprise")}
            />
            {example ? null : (
              <Row
                icon={ImageIcon}
                title={t.activity.logo}
                detail={hub.logoUrl ? fr.proHub.values.logoAdded : t.money.ibanMissing}
                href="/pro-logo"
              />
            )}
            <Row
              icon={Wrench}
              title={rows.trades}
              {...summary(hub.statuses.trades, example ? null : tradeList(hub.trades))}
              href={link("/pro-metiers")}
            />
            <Row
              icon={MapPin}
              title={rows.zone}
              {...summary(
                hub.statuses.zone,
                lines?.zone ? t.activity.radius(lines.zone.km, lines.zone.place) : null,
              )}
              href={link("/pro-zone")}
            />
          </FoldSection>
        </Animated.View>
      ) : null}

      {showPlan || team || einvoice ? (
        <Animated.View entering={enter(4)}>
          <FoldSection title={t.planTeam.title}>
            {showPlan ? (
              <Row
                icon={Star}
                title={plan?.name ? t.planBadge(plan.name) : fr.proPlan.title}
                {...(!plan
                  ? null
                  : !plan.name
                    ? { alert: t.planTeam.none }
                    : plan.pastDue
                      ? { alert: t.planTeam.pastDue, alertTone: "danger" as const }
                      : { detail: plan.state })}
                href="/pro-formule"
              />
            ) : null}
            {showPlan && plan?.voice ? (
              <Row
                icon={Phone}
                title={t.planTeam.minutes}
                {...minutesSummary(plan.voice)}
                href="/pro-formule"
              />
            ) : null}
            {team ? (
              <Row
                icon={Users}
                title={t.planTeam.team}
                detail={t.planTeam.seats(team.used, team.seats)}
                href={link("/pro-equipe")}
              />
            ) : null}
            {/* Facture électronique (lot 120, ADR 0504) : responsable seulement. */}
            {einvoice ? <CompanyEInvoice einvoice={einvoice} reload={onChanged} /> : null}
          </FoldSection>
        </Animated.View>
      ) : null}
    </>
  );
}

/** Une ligne vers son écran ; sans écran (exemples), la même sans flèche. */
function Row({ href, ...line }: ComponentProps<typeof FoldLine> & { href: Href | null }) {
  return href ? <FoldRow {...line} href={href} /> : <FoldLine {...line} />;
}

type Summary = { detail?: string | null; alert?: string; alertTone?: "warning" | "danger" };

/** Résumé d'une ligne : en règle, ce qu'elle contient ; sinon ce qui manque, en couleur. */
function summary(status: HubStatus, whenFine: string | null): Summary {
  if (!status) return { detail: whenFine };
  if (status.tone === "warning" || status.tone === "danger") {
    return { alert: status.text, alertTone: status.tone };
  }
  return { detail: whenFine || status.text };
}

/** Écran d'une pièce à renouveler : la photo tout de suite. */
const documentHref = (type: string): Href => ({ pathname: "/pro-document", params: { type } });

/** « Plombier, carreleur » : la suite sans majuscule. */
const tradeList = (labels: readonly string[]) =>
  labels.map((label, i) => (i === 0 ? label : label.toLocaleLowerCase("fr-FR"))).join(", ") || null;

/** « Chaque mois · compta@cabinet.fr », ou ce qui manque. */
function accountantSummary(settings: CompanySummaries["accountant"]): string {
  if (!settings) return t.money.accountantOff;
  if (!settings.enabled) return t.money.accountantPaused;
  return `${fr.proAccountant.periods[settings.period].label} · ${settings.email}`;
}

/** Minutes de Manon : en couleur à partir de 80 % du forfait, comme sur le site. */
function minutesSummary(voice: NonNullable<PlanCard["voice"]>): Summary {
  const text = [
    t.planTeam.minutesOf(voice.used, voice.included),
    voice.topUp > 0 ? t.planTeam.minutesTopUp(voice.topUp) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return voice.ratio >= 0.8 ? { alert: text } : { detail: text };
}

/** Sous le nom : « Entreprise vérifiée », sinon le gérant et le SIRET. */
function Identity({ hub, patron }: { hub: ProfileHub; patron: boolean }) {
  const { business } = hub;
  // Le nom de la personne connectée n'est celui du gérant que pour le patron : un chef ou un
  // ouvrier ne voit jamais son propre nom à cette place (F-267).
  if (!patron) return <Text style={styles.details}>{t.introMember}</Text>;
  if (business.registryVerified) {
    return (
      <View style={styles.verified}>
        <Check size={16} color={colors.success} strokeWidth={2.4} />
        <Text style={styles.verifiedText}>{t.verified}</Text>
      </View>
    );
  }
  const details = [
    hub.name,
    business.siret
      ? t.siret(business.siret.replace(/^(\d{3})(\d{3})(\d{3})(\d{5})$/, "$1 $2 $3 $4"))
      : null,
  ].filter(Boolean);
  return <Text style={styles.details}>{details.join(" · ")}</Text>;
}

/**
 * Les papiers : « Tout est à jour » avec la prochaine échéance, puis ce qui est vérifié. Une pièce
 * qui attend un geste a sa propre ligne, au-dessus.
 */
function Papers({ hub, link }: { hub: ProfileHub; link: (href: Href) => Href | null }) {
  const p = t.papers;
  const { lines, renewal } = hub.business.compliance;
  const href = link("/pro-documents");
  const inOrder = lines.filter(isDocumentInOrder);
  const waiting = lines.filter((doc) => !isDocumentInOrder(doc) && doc.type !== renewal?.type);
  const allGood = inOrder.length === lines.length;
  const next = allGood ? nextDocumentExpiry(lines) : null;
  const names = inOrder
    .filter((doc) => doc.type !== next?.type)
    .map((doc) => p.short[doc.type] ?? doc.type)
    .join(", ");
  return (
    <FoldSection title={p.title}>
      {allGood ? (
        <Row
          icon={FileCheck2}
          title={p.allGood}
          detail={next ? p.next(p.short[next.type] ?? next.type, formatDay(next.dateFin)) : null}
          href={href}
        />
      ) : null}
      {waiting.map((doc) => (
        <Row
          key={doc.type}
          icon={FileClock}
          title={p.names[doc.type] ?? doc.type}
          {...documentSummary(doc)}
          href={href}
        />
      ))}
      {names ? (
        <Row
          icon={FileText}
          title={names.charAt(0).toUpperCase() + names.slice(1)}
          detail={p.verified(inOrder.length)}
          href={href}
        />
      ) : null}
      {hub.statuses.charter ? (
        <Row
          icon={BadgeCheck}
          title={rows.charter}
          {...summary(hub.statuses.charter, null)}
          href={link("/pro-charte")}
        />
      ) : null}
    </FoldSection>
  );
}

/** Pièce qui attend un geste. */
function documentSummary(doc: CompanyDocumentLine): Summary {
  const p = t.papers;
  if (doc.state === "ok" && doc.replacement === "refuse") {
    return { alert: p.replacement.refuse, alertTone: "danger" };
  }
  switch (doc.state) {
    case "renew":
      return { alert: p.expiresIn(doc.daysLeft ?? -1) };
    case "expired":
      return { alert: p.expiresIn(doc.daysLeft ?? -1), alertTone: "danger" };
    case "inReview":
      return { detail: p.inReviewShort };
    case "refused":
      return { alert: p.refused, alertTone: "danger" };
    default:
      return { alert: p.missing };
  }
}

/** Le logo des documents ; sans logo, la plaque émaillée aux initiales, comme sur le site. */
function Logo({ url, name }: { url: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return <EnamelPlate text={companyInitials(name, 3) || "·"} width={82} style={styles.plate} />;
  }
  return (
    <Image
      source={{ uri: url }}
      style={styles.logo}
      resizeMode="contain"
      onError={() => setFailed(true)}
      accessibilityIgnoresInvertColors
    />
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: spacing(4) },
  headText: { flex: 1, minWidth: 0, gap: 4 },
  name: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.8,
    color: colors.foreground,
  },
  details: { fontFamily: font.regular, fontSize: 14, lineHeight: 19, color: colors.label },
  verified: { flexDirection: "row", alignItems: "center", gap: 6 },
  verifiedText: { fontFamily: font.medium, fontSize: 15, color: colors.success },
  plate: { flexShrink: 0 },
  logo: {
    width: 68,
    height: 68,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
