import { alternateCovers, isChantierFinished, type ChantierStatus } from "@menao/core";
import { router } from "expo-router";
import { FileText, HardHat } from "lucide-react-native";
import { useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FinishedChantierCard } from "@/components/chantier/chantier-card";
import { RequestGroup } from "@/components/chantier/request-group";
import { ClientChantierCard } from "@/components/client-chantier-card";
import { GroupTitle } from "@/components/list-kit";
import { CardHeading, FicheCard, FicheTag } from "@/components/pro/fiche-kit";
import { TabHeader } from "@/components/tab-header";
import { fr } from "@/i18n/fr";
import { SlotProposals } from "@/components/slot-proposals";
import { deleteDraft, projectTitles, type Draft } from "@/lib/chantiers";
import { loadClientHome, type ClientHome } from "@/lib/client-home";
import { formatDateNumeric } from "@/lib/format";
import { useFocusData } from "@/lib/use-focus-data";
import { Body, LinkText, Notice, ScreenSkeleton, toast } from "@/ui";
import { theme } from "@/ui/theme";
import { EmptyState } from "@/components/empty-state";
import { BlueWash } from "@/components/client-space-kit";

const t = fr.myChantiers;
const { colors, font, radius, spacing } = theme;
/** Recherches montrées d'emblée ; les suivantes au toucher. */
const SHOWN_DRAFTS = 10;

/**
 * « Mes chantiers » (F-12), d'après la maquette « Mes chantiers - Mobile » et comme sur le site :
 * sur une seule page, chantiers en cours (avancement, action attendue, prochaine intervention),
 * demandes en attente, recherches non envoyées, puis chantiers terminés. Refonte « Nette »
 * (lot 11) : titres de groupe avec leur nombre, cartes blanches bordées, pastilles d'état.
 */
export function MyChantiersScreen() {
  // Mêmes données que l'accueil (F-239) : choses à faire, avis à donner, métiers, créneaux.
  // Relues au retour sur l'onglet et à chaque changement poussé par la base (F-268, P2-42 :
  // l'onglet restait figé jusqu'à un changement d'onglet), comme l'accueil (ADR 0459).
  const [home, reload] = useFocusData<ClientHome | null>(loadClientHome);
  const [refreshing, setRefreshing] = useState(false);
  const [allDrafts, setAllDrafts] = useState(false);

  if (home === undefined) return <ScreenSkeleton />;
  const data = home?.mine ?? null;
  const proposals = home?.proposals ?? [];
  const todoByChantier = new Map((home?.todos ?? []).map((todo) => [todo.row.c.chantier_id, todo]));
  const chantiers = data?.chantiers ?? [];
  const drafts = data?.drafts ?? [];
  const shownDrafts = allDrafts ? drafts : drafts.slice(0, SHOWN_DRAFTS);
  const requests = data?.requests ?? [];
  const active = chantiers.filter((c) => !isChantierFinished(c.status as ChantierStatus));
  const finished = chantiers.filter((c) => isChantierFinished(c.status as ChantierStatus));
  const pendingProjects = [
    ...new Set(requests.filter((r) => !r.chantier_id).map((r) => r.project_id)),
  ];
  // Devis encore valables à signer, et paiement attendu : tirés des choses à faire (F-491).
  const kinds = (home?.todos ?? []).map((todo) => todo.kind);
  const toSign = kinds.filter((kind) => kind === "signer_devis").length;
  const toPay = kinds.some((kind) => kind.startsWith("payer_"));
  const photoOf = (path: string | null) => (path ? (data?.photoByPath.get(path) ?? null) : null);
  const wide = alternateCovers(
    active.map((c) => ({
      id: c.chantier_id,
      trade: home?.tradeCodes[c.project_id] ?? c.trade_label,
      hasPhoto: photoOf(c.photo_path) !== null,
    })),
  );
  const now = new Date();
  const empty = chantiers.length === 0 && requests.length === 0;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <BlueWash />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            onRefresh={async () => {
              setRefreshing(true);
              await reload();
              setRefreshing(false);
            }}
          />
        }
      >
        <TabHeader title={t.title} subtitle={t.subtitle}>
          {(active.length > 0 || toSign > 0) && (
            <View style={styles.counts}>
              <View style={styles.count}>
                <HardHat size={14} color={colors["primary-strong"]} />
                <Text style={styles.countText}>{t.countActive(active.length)}</Text>
              </View>
              {toSign > 0 && (
                <View style={styles.count}>
                  <FileText size={14} color={colors["primary-strong"]} />
                  <Text style={styles.countText}>{t.countToSign(toSign)}</Text>
                </View>
              )}
              {toPay && <FicheTag text={fr.chantier.action.payTitle} tone="primary" />}
            </View>
          )}
        </TabHeader>

        {data === null && <Notice tone="error">{t.error}</Notice>}

        <SlotProposals proposals={proposals} projectTitle={projectTitles(requests)} />

        {empty && data !== null ? (
          <EmptyState illustration="demandes" title={t.empty}>
            {t.emptyHint}
          </EmptyState>
        ) : (
          // Maquette « Mes chantiers - Mobile » : en cours, demandes, puis terminés, sur une page.
          <>
            <GroupTitle title={t.inProgress} count={active.length} />
            {active.length === 0 ? (
              <EmptyState illustration="chantiers">{t.noActive}</EmptyState>
            ) : (
              active.map((c) => (
                <ClientChantierCard
                  key={c.chantier_id}
                  c={c}
                  photoUrl={photoOf(c.photo_path)}
                  tradeCode={home?.tradeCodes[c.project_id] ?? null}
                  todo={todoByChantier.get(c.chantier_id) ?? null}
                  workSlots={data?.workSlots.get(c.chantier_id)}
                  wide={wide.has(c.chantier_id)}
                />
              ))
            )}
            {pendingProjects.length > 0 && (
              <GroupTitle title={t.pending} count={pendingProjects.length} />
            )}
            {pendingProjects.map((projectId) => (
              <RequestGroup
                key={projectId}
                items={requests.filter((r) => r.project_id === projectId)}
                photoUrl={data?.photoByProject.get(projectId) ?? null}
                now={now}
                cancelledByClient={data?.cancelledByClient ?? new Set()}
                slotsWaiting={new Set(proposals.map((p) => p.requestId))}
                chantier={data?.chantierOf.get(projectId) ?? null}
              />
            ))}
          </>
        )}

        {drafts.length > 0 && (
          <FicheCard padding={4} gap={3}>
            <CardHeading title={t.drafts.title} size={17} />
            <Body muted>{t.drafts.intro}</Body>
            {shownDrafts.map((d) => (
              <DraftRow key={d.id} draft={d} onDeleted={reload} />
            ))}
            {drafts.length > shownDrafts.length && (
              <LinkText
                label={t.drafts.more(drafts.length - shownDrafts.length)}
                onPress={() => setAllDrafts(true)}
              />
            )}
          </FicheCard>
        )}

        {finished.length > 0 ? (
          <>
            <GroupTitle title={t.finished} count={finished.length} />
            {finished.map((c) => (
              <FinishedChantierCard
                key={c.chantier_id}
                c={c}
                photoUrl={photoOf(c.photo_path)}
                reviewPending={todoByChantier.get(c.chantier_id)?.kind === "donner_avis"}
              />
            ))}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Recherche non envoyée : reprise, ou supprimée après confirmation (F-491). */
function DraftRow({ draft, onDeleted }: { draft: Draft; onDeleted: () => unknown }) {
  const [pending, setPending] = useState(false);
  const title = draft.title ?? t.drafts.untitled;

  async function remove() {
    setPending(true);
    const failed = await deleteDraft(draft.id).catch(() => t.drafts.deleteFailed);
    if (failed) {
      setPending(false);
      return toast.error(failed);
    }
    toast.success(t.drafts.deleted);
    await onDeleted();
  }

  return (
    <View style={styles.draft}>
      <View style={styles.flex}>
        <Text style={styles.draftTitle} numberOfLines={2}>
          {title}
        </Text>
        <Text style={styles.meta}>
          {[draft.city, t.drafts.started(formatDateNumeric(draft.createdAt))]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </View>
      <Pressable
        role="button"
        aria-label={t.drafts.deleteLabel(title)}
        aria-disabled={pending}
        disabled={pending}
        hitSlop={12}
        onPress={() =>
          Alert.alert(t.drafts.deleteTitle, t.drafts.deleteText(title), [
            { text: t.drafts.deleteCancel, style: "cancel" },
            { text: t.drafts.delete, style: "destructive", onPress: () => void remove() },
          ])
        }
      >
        <Text style={styles.draftDelete}>{pending ? t.drafts.deleting : t.drafts.delete}</Text>
      </Pressable>
      {pending ? null : (
        <LinkText
          label={t.drafts.resume}
          onPress={() => router.push({ pathname: "/projet/[id]", params: { id: draft.id } })}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing(5), gap: spacing(4), paddingBottom: spacing(10) },
  counts: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  // Puces blanches bordées de la maquette (« 1 chantier en cours », « 1 document à signer »).
  count: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors["primary-soft"],
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1.5),
  },
  countText: { fontFamily: font.semibold, fontSize: 12, color: colors["primary-strong"] },
  draft: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing(3),
  },
  draftDelete: { fontFamily: font.semibold, fontSize: 14, color: colors.danger },
  draftTitle: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  meta: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  flex: { flex: 1, gap: 2 },
});
