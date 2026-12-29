import {
  CLIENT_RATING_CRITERIA,
  RESPONSE_URGENT_HOURS,
  isExampleId,
  shortTitle,
  timeLeft,
} from "@menao/core";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import {
  CalendarDays,
  Flag,
  Gauge,
  House,
  MapPin,
  Ruler,
  Sparkles,
  Star,
  Users,
  Wallet,
} from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ExampleLock } from "@/components/examples";
import {
  FicheButton,
  FicheLink,
  FicheScreen,
  FicheSkeleton,
  FicheTag,
} from "@/components/pro/fiche-kit";
import { Fold, FoldGroup, FoldRow } from "@/components/pro/fold";
import { PartnerRecommendations } from "@/components/pro/partner-recommendations";
import { ProposeSlotsSheet } from "@/components/pro/request-live";
import { RequestReportState } from "@/components/pro/request-report-state";
import {
  RequestBrief,
  RequestCallback,
  RequestContact,
  RequestContactLocked,
  RequestDetails,
  RequestSize,
  RequestWords,
  requestHomeLine,
  requestWhat,
  requestWhen,
} from "@/components/pro/request-sheet";
import {
  DeadlineBanner,
  SheetCard,
  SheetDetails,
  SheetFacts,
  SheetNotice,
  SheetTop,
} from "@/components/pro/sheet-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { formatAgo, formatDayMonthShort, formatTime } from "@/lib/format";
import { loadAppointmentAgenda } from "@/lib/pro-agenda";
import { loadOpportunity, loadProposedSlots, opportunityScreenKey } from "@/lib/pro-requests";
import { readScreenPreview } from "@/lib/screen-cache";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proRequests;
const live = fr.proLiveRequests;
const ap = fr.proAppointment;
const { colors, font, spacing } = theme;

const loadAgenda = () => loadAppointmentAgenda();

/** Action discrète, en mots, sous le bouton de la barre du bas. */
function QuietAction({
  label,
  onPress,
  muted = false,
}: {
  label: string;
  onPress: () => void;
  muted?: boolean;
}) {
  return (
    <Pressable
      role="button"
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.quiet, pressed && styles.pressed]}
    >
      <Text style={[styles.quietText, muted && styles.quietMuted]}>{label}</Text>
    </Pressable>
  );
}

/**
 * Fiche d'une demande (F-17), la même que sur le site au téléphone (F-455, ADR 0616) : quatre
 * repères, les mots du client, et la décision en bas de l'écran (un seul bouton plein). Le reste
 * tient en lignes qui s'ouvrent : résumé de MENAO, logement, taille estimée (F-334), notes des
 * artisans (F-23), partenaires (ADR 0174), autre métier. Une fois le rendez-vous fixé, la demande
 * s'ouvre sur la fiche du chantier (F-18).
 */
function OpportunityScreen() {
  // Distance et métier transmis par la liste.
  // « Accepter » dans la notification (F-381) : la feuille des créneaux s'ouvre toute seule.
  const { id, km, metier, accepter } = useLocalSearchParams<{
    id: string;
    km?: string;
    metier?: string;
    accepter?: string;
  }>();
  const load = useCallback(() => loadOpportunity(id), [id]);
  const [opportunity] = useFocusData(load, undefined, opportunityScreenKey(id));
  // Créneaux libres : le bouton dit combien il en propose ; et ceux déjà proposés (ADR 0222).
  const [agenda] = useFocusData(loadAgenda);
  const [proposed] = useFocusData(useCallback(() => loadProposedSlots(id), [id]));
  const [proposing, setProposing] = useState(false);
  useEffect(() => {
    if (accepter !== "1") return;
    // Écran bien arrivé : l'iPhone perd une feuille ouverte pendant la transition.
    const timer = setTimeout(() => setProposing(true), 700);
    return () => clearTimeout(timer);
  }, [accepter]);

  if (opportunity === undefined) {
    return <FicheSkeleton preview={readScreenPreview(opportunityScreenKey(id))} />;
  }
  if (opportunity === null) {
    return (
      <FicheScreen title={t.detailTitle}>
        <Notice tone="error">{t.notFound}</Notice>
      </FicheScreen>
    );
  }
  const { detail: r, photoUrls, reputation, partners, size } = opportunity;
  if (r.chantier_id) return <Redirect href={`/pro-chantier/${r.chantier_id}`} />;

  const left = r.status === "envoyee" ? timeLeft(new Date(r.expires_at), new Date()) : null;
  const waiting = left !== null;
  const accepted = r.status === "acceptee";
  // En attente de réponse, ou acceptée sans rendez-vous (ADR 0016) : on peut encore agir.
  const open = waiting || accepted;
  // Exemple (ADR 0184) : mêmes blocs, actions inactives.
  const example = isExampleId(id);
  const name = r.client.first_name;
  const client = name ?? "";
  const distance = km !== undefined && km !== "" && Number.isFinite(Number(km)) ? Number(km) : null;
  const brief = r.artisan_brief ?? r.summary;
  // Tant que l'agenda n'est pas lu : trois créneaux, le cas courant.
  const slots = example || agenda === undefined ? 3 : (agenda?.suggestions.length ?? 0);
  const canPropose = slots >= 2;

  const appointment = () =>
    router.push({ pathname: "/opportunite/[id]/rendez-vous", params: { id, client } });
  const refuse = () =>
    router.push({
      pathname: "/opportunite/[id]/refuser",
      // Partenaires à recommander à sa place après le refus (ADR 0174).
      params: { id, partenaires: partners.some((p) => p.sameProject) ? "1" : "" },
    });

  const footer = open ? (
    <ExampleLock locked={example} note>
      <View style={styles.decision}>
        <FicheButton
          label={
            canPropose
              ? proposed
                ? live.proposeOther
                : live.propose(Math.min(3, slots))
              : t.fixAppointment
          }
          tall
          onPress={canPropose ? () => setProposing(true) : appointment}
        />
        {canPropose || waiting ? (
          <View style={styles.quietRow}>
            {canPropose ? <QuietAction label={t.fixAppointment} onPress={appointment} /> : null}
            {waiting ? <QuietAction label={t.refuseShort} onPress={refuse} muted /> : null}
          </View>
        ) : null}
      </View>
    </ExampleLock>
  ) : undefined;

  return (
    <FicheScreen footer={footer}>
      <SheetTop
        photoUrl={photoUrls[0]}
        tradeCode={metier ?? r.trade}
        seed={r.id}
        chips={
          r.urgence || !waiting ? (
            <>
              {r.urgence ? <FicheTag text={t.urgent} tone="danger" dot /> : null}
              {waiting ? null : (
                <FicheTag text={t.status[r.status]} tone={accepted ? "success" : "neutral"} dot />
              )}
            </>
          ) : undefined
        }
        title={(r.summary && shortTitle(r.summary)) || r.trade || t.detailTitle}
        meta={[name, live.receivedAgo(formatAgo(r.created_at))].filter(Boolean).join(" · ")}
      />
      {left ? (
        <DeadlineBanner
          hours={Math.max(left.hours, left.minutes ? 1 : 0)}
          urgent={left.hours < RESPONSE_URGENT_HOURS}
        />
      ) : null}
      {proposed && proposed.length > 0 ? (
        <SheetNotice>
          {`${ap.proposedTitle} : ${proposed
            .map((iso) => `${formatDayMonthShort(iso)} ${formatTime(iso)}`)
            .join(", ")}. ${ap.proposedWaiting}`}
        </SheetNotice>
      ) : null}
      <SheetFacts
        facts={[
          {
            icon: MapPin,
            label: live.facts.where,
            value:
              (r.ville_nom && distance
                ? live.whereNear(r.ville_nom, Math.round(distance))
                : r.ville_nom || r.code_postal) || live.unknown,
          },
          {
            icon: Wallet,
            label: live.facts.budget,
            value: r.budget ? fr.budgets[r.budget] : live.unknown,
          },
          { icon: CalendarDays, label: live.facts.when, value: requestWhen(r) },
          {
            icon: Ruler,
            label: live.facts.what,
            value: requestWhat(r) ?? r.trade ?? live.unknown,
          },
        ]}
      />
      {r.hors_zone ? <SheetNotice>{t.outsideZone}</SheetNotice> : null}
      {r.autres_metiers.length > 0 ? (
        // Chantier à plusieurs métiers (ADR 0167) : phrase complète, bien visible.
        <SheetNotice>{t.otherTrades(r.autres_metiers.join(", "))}</SheetNotice>
      ) : null}
      <SheetCard>
        <Text role="heading" style={styles.writes}>
          {live.writes(name)}
        </Text>
        <RequestWords detail={r} photoUrls={photoUrls} />
        {accepted ? null : <RequestCallback detail={r} />}
      </SheetCard>
      {accepted ? (
        <SheetCard>
          <RequestContact detail={r} />
        </SheetCard>
      ) : null}
      <FoldGroup>
        {brief ? (
          <Fold key="resume" icon={Sparkles} title={live.briefTitle} detail={brief} brief>
            <RequestBrief text={brief} />
          </Fold>
        ) : null}
        <Fold
          key="logement"
          icon={House}
          title={live.homeTitle}
          detail={requestHomeLine(r) ?? live.homeEmpty}
          brief
        >
          <RequestDetails detail={r} />
        </Fold>
        {size ? (
          <Fold key="taille" icon={Gauge} title={live.sizeTitle} detail={size.headline} brief>
            <RequestSize size={size} budget={r.budget} />
          </Fold>
        ) : null}
        {reputation ? (
          <Fold
            key="client"
            icon={Star}
            title={fr.proClientRating.reputationTitle}
            detail={fr.proClientRating.reputation(reputation.ratings)}
          >
            <SheetDetails
              items={CLIENT_RATING_CRITERIA.map((criterion) => [
                fr.proClientRating.criteria[criterion],
                fr.clientReview.percent(reputation[criterion]),
              ])}
            />
          </Fold>
        ) : null}
        {partners.length > 0 ? (
          <Fold
            key="partenaires"
            icon={Users}
            title={fr.proPartners.title}
            detail={fr.proPartners.lead}
            brief
          >
            <PartnerRecommendations
              requestId={r.id}
              clientFirstName={r.client.first_name}
              options={partners}
            />
          </Fold>
        ) : null}
        {open ? (
          <ExampleLock key="metier" locked={example}>
            <FoldRow
              icon={Users}
              title={fr.proExpertise.open}
              detail={live.expertiseShort}
              href={`/opportunite/${id}/expertise`}
            />
          </ExampleLock>
        ) : null}
      </FoldGroup>
      {open && !accepted ? <RequestContactLocked /> : null}
      <View style={styles.report}>
        {r.signalement ? (
          <RequestReportState report={r.signalement} />
        ) : (
          <ExampleLock locked={example}>
            <FicheLink
              icon={Flag}
              label={fr.proRequestReport.open}
              onPress={() => router.push(`/opportunite/${id}/signaler`)}
            />
          </ExampleLock>
        )}
      </View>
      <ProposeSlotsSheet
        visible={proposing && open}
        requestId={r.id}
        client={r.client.first_name}
        phone={accepted ? r.client.phone : null}
        onClose={() => setProposing(false)}
        onDone={() => {
          setProposing(false);
          router.back();
        }}
        onFixDate={() => {
          setProposing(false);
          appointment();
        }}
      />
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  decision: { gap: spacing(1.5) },
  quietRow: { flexDirection: "row", justifyContent: "center", gap: spacing(8) },
  quiet: { minHeight: 40, justifyContent: "center" },
  quietText: { fontFamily: font.semibold, fontSize: 16, color: colors.ink },
  quietMuted: { color: colors["muted-foreground"] },
  writes: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  report: { alignItems: "center" },
});

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("requests", OpportunityScreen);
