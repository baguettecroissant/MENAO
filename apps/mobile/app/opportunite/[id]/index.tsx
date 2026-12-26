import { isExampleId, roadMinutes, timeLeft, shortTitle } from "@menao/core";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { CalendarDays, Check, CircleHelp, Flag } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ExampleLock } from "@/components/examples";
import { ClientReputationCard } from "@/components/pro/client-reputation-card";
import {
  FicheButton,
  FicheHead,
  FicheLink,
  FicheScreen,
  FicheSkeleton,
} from "@/components/pro/fiche-kit";
import { PartnerRecommendations } from "@/components/pro/partner-recommendations";
import { RequestBlocks } from "@/components/pro/request-blocks";
import { RequestReportState } from "@/components/pro/request-report-state";
import { RequestSizeCard } from "@/components/pro/request-size-card";
import {
  EssentialCard,
  HeroTag,
  InfoCells,
  ProposeSlotsSheet,
  RequestHero,
} from "@/components/pro/request-live";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { formatDayLabel, formatTime } from "@/lib/format";
import { loadOpportunity, opportunityScreenKey } from "@/lib/pro-requests";
import { readScreenPreview } from "@/lib/screen-cache";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proRequests;
const live = fr.proLiveRequests;
const { spacing } = theme;

/**
 * Fiche d'une demande (F-17), refonte « Nette » (F-92) puis espace « vivant » (lot 101) : photo en
 * grand avec l'anneau du délai de réponse, titre, « L'essentiel » (résumé de l'analyse) en quatre
 * cases (lieu, surface, budget, trajet), ce que dit le client, autres détails, client, réputation
 * (F-23) et partenaires à recommander (ADR 0174) ; « Ce chantier a besoin d'une expertise » et
 * « Signaler cette demande » (lot 117, ADR 0501) en liens discrets, l'état du signalement à la
 * place du second une fois envoyé. « Refuser » et « Accepter » dans la barre du bas :
 * accepter ouvre « Proposez un passage » (créneaux libres de l'agenda, ADR 0222). Une fois le
 * rendez-vous fixé, la demande s'ouvre sur la fiche du chantier (F-18).
 * Taille de chantiers (F-334) : budget du client ou taille estimée par MENAO sous le titre.
 */
function OpportunityScreen() {
  // Distance et métier transmis par la liste (case « Trajet », tuile sans photo).
  // « Accepter » dans la notification (F-381) : la feuille des créneaux s'ouvre toute seule.
  const { id, km, metier, accepter } = useLocalSearchParams<{
    id: string;
    km?: string;
    metier?: string;
    accepter?: string;
  }>();
  const load = useCallback(() => loadOpportunity(id), [id]);
  const [opportunity] = useFocusData(load, undefined, opportunityScreenKey(id));
  const [proposing, setProposing] = useState(false);
  useEffect(() => {
    if (accepter !== "1") return;
    // Écran bien arrivé : l'iPhone perd une feuille ouverte pendant la transition.
    const timer = setTimeout(() => setProposing(true), 700);
    return () => clearTimeout(timer);
  }, [accepter]);

  if (opportunity === undefined) {
    return (
      <FicheSkeleton title={t.detailTitle} preview={readScreenPreview(opportunityScreenKey(id))} />
    );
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
  // En attente de réponse, ou acceptée sans rendez-vous (ADR 0016) : on peut encore agir.
  const open = (r.status === "envoyee" && left !== null) || r.status === "acceptee";
  // Exemple (ADR 0184) : mêmes blocs, actions inactives.
  const example = isExampleId(id);
  const client = r.client.first_name ?? "";
  const meta = [
    r.client.first_name,
    [r.ville_nom, r.code_postal ? `(${r.code_postal})` : null].filter(Boolean).join(" "),
    live.receivedAt(formatDayLabel(r.created_at).toLowerCase(), formatTime(r.created_at)),
  ]
    .filter(Boolean)
    .join(" · ");
  const distance = km !== undefined && km !== "" && Number.isFinite(Number(km)) ? Number(km) : null;
  const cells = [
    ...(r.lieu_type || r.rooms.length > 0
      ? [
          {
            label: live.cells.place,
            value: [r.lieu_type ? fr.lieux[r.lieu_type] : null, r.rooms.join(", ") || null]
              .filter(Boolean)
              .join(" · "),
          },
        ]
      : []),
    ...(r.surface ? [{ label: live.cells.surface, value: fr.surfaces[r.surface] }] : []),
    // Déjà en grand dans la carte de taille quand le client a donné son budget.
    ...(r.budget && size?.kind !== "budget"
      ? [{ label: live.cells.budget, value: fr.budgets[r.budget] }]
      : []),
    ...(distance !== null
      ? [{ label: live.cells.travel, value: live.travel(distance, roadMinutes(distance)) }]
      : []),
  ];
  const essential = r.artisan_brief ?? r.summary;

  const appointment = () =>
    router.push({ pathname: "/opportunite/[id]/rendez-vous", params: { id, client } });
  const propose = () =>
    router.push({ pathname: "/opportunite/[id]/creneaux", params: { id, client } });
  const refuse = () =>
    router.push({
      pathname: "/opportunite/[id]/refuser",
      // Partenaires à recommander à sa place après le refus (ADR 0174).
      params: { id, partenaires: partners.some((p) => p.sameProject) ? "1" : "" },
    });

  return (
    <FicheScreen
      title={t.detailTitle}
      wash
      floatingBack
      footer={
        open ? (
          <ExampleLock locked={example} note>
            {r.status === "envoyee" ? (
              <View style={styles.row}>
                <FicheButton label={t.refuseShort} variant="secondary" tall onPress={refuse} />
                <FicheButton
                  label={live.accept}
                  icon={Check}
                  tall
                  grow
                  onPress={() => setProposing(true)}
                />
              </View>
            ) : (
              <View style={styles.decision}>
                <FicheButton
                  label={t.fixAppointment}
                  icon={CalendarDays}
                  tall
                  onPress={appointment}
                />
                <FicheButton
                  label={fr.proAppointment.propose}
                  variant="secondary"
                  tall
                  onPress={propose}
                />
              </View>
            )}
          </ExampleLock>
        ) : undefined
      }
    >
      <RequestHero
        photoUrls={photoUrls}
        tradeCode={metier ?? r.trade}
        seed={r.id}
        deadline={left ? { createdAt: r.created_at, expiresAt: r.expires_at } : null}
        tags={
          <>
            {r.urgence ? <HeroTag text={t.urgent} danger /> : null}
            {r.status !== "envoyee" ? <HeroTag text={t.status[r.status]} /> : null}
          </>
        }
      />
      <FicheHead
        tags={null}
        title={(r.summary && shortTitle(r.summary)) || r.trade || t.detailTitle}
        meta={meta}
      />
      {size ? <RequestSizeCard view={size} /> : null}
      {essential ? <EssentialCard text={essential} /> : null}
      <InfoCells cells={cells} />
      <RequestBlocks detail={r} photoUrls={photoUrls} variant="opportunite" compact />
      {reputation ? <ClientReputationCard reputation={reputation} /> : null}
      {partners.length > 0 ? (
        <PartnerRecommendations
          requestId={r.id}
          clientFirstName={r.client.first_name}
          options={partners}
        />
      ) : null}
      <View style={styles.links}>
        {open ? (
          <ExampleLock locked={example}>
            <FicheLink
              icon={CircleHelp}
              label={fr.proExpertise.open}
              onPress={() => router.push(`/opportunite/${id}/expertise`)}
            />
          </ExampleLock>
        ) : null}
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
        phone={r.status === "acceptee" ? r.client.phone : null}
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
  decision: { gap: spacing(2.5) },
  row: { flexDirection: "row", gap: spacing(2.5) },
  links: { gap: spacing(2) },
});

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("requests", OpportunityScreen);
