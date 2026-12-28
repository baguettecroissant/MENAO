import { teamCan, type CompanyDocumentLine, type TeamPermission } from "@menao/core";
import { router } from "expo-router";
import {
  BadgeCheck,
  Building2,
  Camera,
  Check,
  Euro,
  FileCheck2,
  FileText,
  ImageIcon,
  MapPin,
  ReceiptEuro,
  ShieldCheck,
  SlidersHorizontal,
  TriangleAlert,
  UserPlus,
  Wrench,
} from "lucide-react-native";
import type { ReactNode } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { ExampleLock } from "@/components/examples";
import { ListGroup } from "@/components/list-kit";
import { ProgressRing } from "@/components/progress-ring";
import { CompanyEInvoice } from "@/components/pro/company-einvoice";
import { CompanyIban } from "@/components/pro/company-iban";
import {
  FicheButton,
  FicheScreen,
  FicheSkeleton,
  FicheTag,
  type FicheTone,
} from "@/components/pro/fiche-kit";
import { LinkLine, enter } from "@/components/pro/profile-hub";
import { fr } from "@/i18n/fr";
import { useExamplesActive } from "@/lib/examples";
import { formatDateNumeric, formatDay } from "@/lib/format";
import { loadPlanCard, type PlanCard } from "@/lib/plan";
import { loadProfileHub, type ProfileHub } from "@/lib/profile-hub";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proCompanyPage;
const rows = fr.proHub.rows;
const alert = fr.proLiveHome;
const { colors, font, radius, spacing } = theme;

/**
 * « Mon entreprise » dans l'appli (lot 105, ADR 0449), comme sur le site (lot 104, ADR 0447) :
 * l'entreprise, pas la personne (logo, nom, forme, ville, SIRET, badges), une seule alerte
 * d'échéance, puis les rubriques du site rangé (lot 5, F-332), chaque réglage à un seul endroit :
 * Identité, Mon activité, Être payé, Dossier et conformité, Mon équipe, Ma formule. Chaque carte
 * selon la place dans l'équipe (ADR 0241). Ma formule : ni prix ni achat (CLAUDE.md règle 10).
 */
export function CompanyPageScreen() {
  const [hub, reload] = useFocusData(loadProfileHub);
  const [plan, reloadPlan] = useFocusData(loadPlanCard, undefined, "entreprise:formule");
  const example = useExamplesActive();
  if (hub === undefined) return <FicheSkeleton title={t.title} />;
  return (
    <FicheScreen title={t.title} onRefresh={() => Promise.all([reload(), reloadPlan()])}>
      {hub === null ? (
        <Notice tone="error">{t.loadError}</Notice>
      ) : (
        <CompanyContent hub={hub} plan={plan ?? null} example={example} />
      )}
    </FicheScreen>
  );
}

function CompanyContent({
  hub,
  plan,
  example,
}: {
  hub: ProfileHub;
  plan: PlanCard | null;
  example: boolean;
}) {
  const can = (permission: TeamPermission) => teamCan(hub.teamPosition ?? "patron", permission);
  const { business } = hub;
  const { renewal } = business.compliance;
  // Le nom de la personne connectée n'est celui du gérant que pour le patron : un chef ou un
  // ouvrier ne voit jamais son propre nom à cette place (F-267).
  const patron = (hub.teamPosition ?? "patron") === "patron";
  const owner = patron ? hub.name : null;
  const details = [owner, business.legalForm, hub.city].filter(Boolean).join(" · ");
  const shownPlan = can("subscription") ? plan : null;
  return (
    <>
      <Animated.View entering={enter(0)} style={styles.head}>
        <View style={styles.headRow}>
          <View style={styles.logo}>
            {hub.logoUrl ? (
              <Image
                source={{ uri: hub.logoUrl }}
                style={styles.logoImage}
                resizeMode="contain"
                accessibilityIgnoresInvertColors
              />
            ) : (
              <Text style={styles.logoText}>{business.name.slice(0, 3).toUpperCase()}</Text>
            )}
          </View>
          <View style={styles.headText}>
            <Text role="heading" aria-level={1} style={styles.name} numberOfLines={2}>
              {business.name}
            </Text>
            {details ? <Text style={styles.details}>{details}</Text> : null}
            {business.siret ? (
              <Text style={styles.siret}>
                {t.siret(business.siret.replace(/^(\d{3})(\d{3})(\d{3})(\d{5})$/, "$1 $2 $3 $4"))}
              </Text>
            ) : null}
          </View>
        </View>
        <View style={styles.tags}>
          {business.registryVerified ? <FicheTag text={t.verified} tone="success" dot /> : null}
          {business.compliance.insured ? <FicheTag text={t.insured} tone="success" dot /> : null}
          {shownPlan ? <FicheTag text={t.planBadge(shownPlan.name)} tone="primary" /> : null}
        </View>
      </Animated.View>

      {can("dossier") && renewal ? (
        <Animated.View entering={enter(1)} style={styles.alert}>
          <View style={styles.alertHead}>
            <TriangleAlert size={20} color={colors.warning} />
            <View style={styles.headText}>
              <Text style={styles.alertTitle}>
                {alert.documentAlert(
                  alert.documentNames[renewal.type] ?? renewal.type,
                  renewal.daysLeft,
                )}
              </Text>
              <Text style={styles.alertText}>
                {alert.documentAlertText(formatDay(renewal.dateFin), renewal.daysLeft < 0)}
              </Text>
            </View>
          </View>
          <ExampleLock locked={example}>
            <FicheButton
              label={t.takePhoto}
              icon={Camera}
              onPress={() => router.push("/pro-documents")}
            />
          </ExampleLock>
        </Animated.View>
      ) : null}

      {/* Facture électronique (lot 120, ADR 0504) : responsable seulement, jamais sur l'exemple. */}
      {patron && !example ? (
        <Animated.View entering={enter(2)}>
          <CompanyEInvoice />
        </Animated.View>
      ) : null}

      {can("storefront") || patron ? (
        <Animated.View entering={enter(2)}>
          <Card title={t.identity.title}>
            <ExampleLock locked={example}>
              <ListGroup>
                {can("storefront") ? (
                  <LinkLine
                    icon={Building2}
                    tone="primary"
                    label={rows.company}
                    status={hub.statuses.company}
                    href="/pro-entreprise"
                  />
                ) : null}
                {can("storefront") ? (
                  <LinkLine
                    icon={ImageIcon}
                    tone="primary"
                    label={t.identity.logo}
                    status={hub.statuses.logo}
                    href="/pro-logo"
                  />
                ) : null}
                {/* « Ma TVA » (lot 118, ADR 0502) : le responsable seul l'enregistre. */}
                {patron ? (
                  <LinkLine
                    icon={ReceiptEuro}
                    tone="primary"
                    label={fr.proCompany.vat}
                    detail={fr.proCompany.vatHint}
                    href="/pro-tva"
                  />
                ) : null}
              </ListGroup>
            </ExampleLock>
          </Card>
        </Animated.View>
      ) : null}

      {can("storefront") ? (
        <Animated.View entering={enter(3)}>
          <Card title={t.activity.title} hint={t.activity.hint}>
            <ExampleLock locked={example}>
              <ListGroup>
                <LinkLine
                  icon={Wrench}
                  tone="warning"
                  label={rows.trades}
                  status={hub.statuses.trades}
                  href="/pro-metiers"
                />
                <LinkLine
                  icon={MapPin}
                  tone="success"
                  label={rows.zone}
                  status={hub.statuses.zone}
                  href="/pro-zone"
                />
              </ListGroup>
            </ExampleLock>
          </Card>
        </Animated.View>
      ) : null}

      {can("subscription") || can("money") || can("accounting") || patron ? (
        <Animated.View entering={enter(4)}>
          <Card title={t.money.title} hint={t.money.hint}>
            <ListGroup>
              {can("subscription") ? (
                <ExampleLock locked={example}>
                  <LinkLine
                    icon={Euro}
                    tone="success"
                    label={t.money.online}
                    detail={t.money.onlineHint}
                    status={hub.statuses.payments}
                    href="/pro-paiements"
                  />
                </ExampleLock>
              ) : null}
              {/* Lot 116 (ADR 0499) : prix, conditions, échéancier et document des devis. */}
              {can("money") ? (
                <ExampleLock locked={example}>
                  <LinkLine
                    icon={SlidersHorizontal}
                    tone="primary"
                    label={t.money.quoteSettings}
                    href={{ pathname: "/pro-reglages-devis", params: { depuis: "entreprise" } }}
                  />
                </ExampleLock>
              ) : null}
              {can("accounting") ? (
                <ExampleLock locked={example}>
                  <LinkLine
                    icon={FileText}
                    tone="primary"
                    label={fr.proAccountant.title}
                    href="/pro-comptable"
                  />
                </ExampleLock>
              ) : null}
            </ListGroup>
            {patron ? <CompanyIban example={example} /> : null}
          </Card>
        </Animated.View>
      ) : null}

      {can("dossier") ? (
        <Animated.View entering={enter(5)}>
          <Card title={t.compliance.title} hint={t.compliance.hint}>
            <ExampleLock locked={example}>
              <ListGroup>
                {business.compliance.lines.map((line) => {
                  const ok = line.state === "ok" || line.state === "registry";
                  return (
                    <LinkLine
                      key={line.type}
                      icon={ok ? ShieldCheck : FileCheck2}
                      tone={ok ? "success" : line.state === "inReview" ? "primary" : "warning"}
                      label={t.compliance.names[line.type] ?? line.type}
                      status={documentStatus(line)}
                      href="/pro-documents"
                    />
                  );
                })}
                <LinkLine
                  icon={BadgeCheck}
                  tone="primary"
                  label={rows.charter}
                  status={hub.statuses.charter}
                  href="/pro-charte"
                />
              </ListGroup>
            </ExampleLock>
          </Card>
        </Animated.View>
      ) : null}

      {can("team") && hub.team ? (
        <Animated.View entering={enter(6)}>
          <Card
            title={t.team.title}
            right={<FicheTag text={t.team.seats(hub.team.used, hub.team.seats)} tone="neutral" />}
          >
            <View style={styles.member}>
              <View style={styles.memberAvatar}>
                <Text style={styles.memberInitials}>{hub.initials}</Text>
              </View>
              <View style={styles.headText}>
                <Text style={styles.memberName}>{t.team.you(hub.name)}</Text>
                <Text style={styles.details}>{t.team.patron}</Text>
              </View>
            </View>
            <Text style={styles.details}>{t.team.note}</Text>
            <ExampleLock locked={example}>
              <FicheButton
                label={t.team.invite}
                icon={UserPlus}
                variant="secondary"
                onPress={() => router.push("/pro-equipe")}
              />
            </ExampleLock>
          </Card>
        </Animated.View>
      ) : null}

      {shownPlan ? (
        <Animated.View entering={enter(7)}>
          <PlanSummary plan={shownPlan} />
        </Animated.View>
      ) : null}
    </>
  );
}

/** État d'un document : date de fin en vert, échéance en orange, expiré ou refusé en rouge. */
function documentStatus(line: CompanyDocumentLine): { text: string; tone: FicheTone } {
  const c = t.compliance;
  switch (line.state) {
    case "ok":
      return line.dateFin
        ? { text: c.until(formatDateNumeric(line.dateFin)), tone: "success" }
        : { text: c.verified, tone: "success" };
    case "renew":
      return { text: c.expiresIn(line.daysLeft ?? 0), tone: "warning" };
    case "expired":
      return { text: c.expiresIn(-1), tone: "danger" };
    case "inReview":
      return { text: c.inReview, tone: "primary" };
    case "refused":
      return { text: c.refused, tone: "danger" };
    case "registry":
      return { text: c.registry, tone: "success" };
    default:
      return { text: c.missing, tone: "warning" };
  }
}

/** Ma formule : le nom, l'essai ou l'engagement, les minutes de voix, trois avantages. */
function PlanSummary({ plan }: { plan: PlanCard }) {
  const p = t.plan;
  return (
    <Card title={p.title}>
      <View style={styles.planHead}>
        {plan.voice ? (
          <View
            accessible
            aria-label={p.voiceLabel(plan.voice.used, plan.voice.included)}
            style={styles.ring}
          >
            <ProgressRing percent={Math.round(plan.voice.ratio * 100)} size={64} stroke={7} />
          </View>
        ) : null}
        <View style={styles.headText}>
          <Text style={styles.planName}>{plan.name}</Text>
          {plan.state ? <Text style={styles.details}>{plan.state}</Text> : null}
          {plan.voice ? (
            <Text style={styles.details}>
              {p.voice(plan.voice.used, plan.voice.included)} · {p.voiceHint}
            </Text>
          ) : null}
          {plan.voice && plan.voice.topUp > 0 ? (
            <Text style={styles.details}>{p.topUp(plan.voice.topUp)}</Text>
          ) : null}
        </View>
      </View>
      {plan.perks.map((perk) => (
        <View key={perk} style={styles.perk}>
          <Check size={16} color={colors.success} />
          <Text style={styles.perkText}>{perk}</Text>
        </View>
      ))}
      <FicheButton label={p.see} variant="secondary" onPress={() => router.push("/pro-formule")} />
    </Card>
  );
}

/** Carte blanche titrée de la page, comme les cartes du site. */
function Card({
  title,
  hint,
  right,
  children,
}: {
  title: string;
  hint?: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={styles.headText}>
          <Text role="heading" style={styles.cardTitle}>
            {title}
          </Text>
          {hint ? <Text style={styles.details}>{hint}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    gap: spacing(3),
    padding: spacing(4),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  headRow: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  headText: { flex: 1, minWidth: 0, gap: 2 },
  logo: {
    width: 60,
    height: 60,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  logoImage: { width: 60, height: 60, backgroundColor: colors.surface },
  logoText: { fontFamily: font.display, fontSize: 17, color: colors["primary-foreground"] },
  name: { fontFamily: font.display, fontSize: 22, color: colors.foreground },
  details: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: colors.label },
  siret: { fontFamily: font.regular, fontSize: 12.5, color: colors["muted-foreground"] },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing(1.5) },
  alert: {
    gap: spacing(3),
    padding: spacing(4),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.warning,
    backgroundColor: colors["warning-soft"],
  },
  alertHead: { flexDirection: "row", gap: spacing(2.5), alignItems: "flex-start" },
  alertTitle: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  alertText: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: colors.label },
  card: {
    gap: spacing(3),
    padding: spacing(4),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardHead: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  cardTitle: { fontFamily: font.display, fontSize: 17, color: colors.foreground },
  member: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  memberAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors["primary-soft"],
    alignItems: "center",
    justifyContent: "center",
  },
  memberInitials: { fontFamily: font.display, fontSize: 14, color: colors.foreground },
  memberName: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  planHead: { flexDirection: "row", alignItems: "center", gap: spacing(3.5) },
  ring: { width: 64, height: 64 },
  planName: { fontFamily: font.display, fontSize: 24, color: colors.foreground },
  perk: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  perkText: { flex: 1, fontFamily: font.regular, fontSize: 14, color: colors.foreground },
});
