import { clientChantierAction, isChantierFinished, type ChantierStatus } from "@menao/core";
import { router } from "expo-router";
import { MapPin } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { chantierAddress, type ClientChantier } from "@/lib/chantiers";
import { LinkText } from "@/ui";
import { theme } from "@/ui/theme";
import { ChantierCover, StatusPill, chantierTag } from "./parts";

const { colors, font, radius, spacing } = theme;

export const tagOf = (c: ClientChantier) =>
  chantierTag({
    status: c.status as ChantierStatus,
    startAt: c.start_at,
    finishedAt: c.finished_at,
    closedAt: c.closed_at,
    receivedAt: c.received_at,
  });

/** Adresse du chantier, ou à défaut son code postal et sa ville. */
export const addressOf = (c: ClientChantier) => chantierAddress(c);

export const actionOf = (c: ClientChantier, quoteValidUntil: string | null = null) =>
  clientChantierAction({
    status: c.status as ChantierStatus,
    quoteId: c.quote_id,
    quoteStatus: c.quote_status,
    quoteValidUntil,
    depositCents: c.deposit_cents,
    depositStatus: c.deposit_status,
    balanceCents: c.balance_cents,
    balanceStatus: c.balance_status,
    startCents: c.start_payment_cents,
    startStatus: c.start_payment_status,
  });

const open = (c: Pick<ClientChantier, "chantier_id">) =>
  router.push({ pathname: "/chantier/[id]", params: { id: c.chantier_id } });

/**
 * « Redemander un devis » (F-12, ADR 0040, 0198) : nouvelle demande envoyée à l'artisan de ce
 * chantier seul ; le serveur vérifie le chantier commun, le nom ne sert qu'au bandeau.
 */
export const rehire = (c: Pick<ClientChantier, "artisan_id" | "chantier_id" | "artisan_name">) =>
  router.push({
    pathname: "/recherche",
    params: { artisan: c.artisan_id, depuis: c.chantier_id, nom: c.artisan_name },
  });

/**
 * Carte d'un chantier terminé, annulé ou au devis refusé. Chantier clôturé sans avis : « Donner
 * mon avis » d'abord, puis « Redemander un devis ».
 */
export function FinishedChantierCard({
  c,
  photoUrl,
  reviewPending = false,
}: {
  c: ClientChantier;
  photoUrl: string | null;
  reviewPending?: boolean;
}) {
  return (
    <Pressable role="link" onPress={() => open(c)} style={styles.finished}>
      {/* Image sur toute la hauteur de la carte, même quand le lien passe sur deux lignes. */}
      <View style={styles.finishedCover}>
        <View style={StyleSheet.absoluteFill}>
          <ChantierCover
            url={photoUrl}
            trade={c.trade_label}
            seed={c.chantier_id}
            height="100%"
            compact
          />
        </View>
      </View>
      <View style={styles.finishedBody}>
        <Text style={styles.finishedTitle} numberOfLines={2}>
          {c.title}
        </Text>
        {addressOf(c) ? (
          <View style={styles.address}>
            <MapPin size={13} color={colors["muted-foreground"]} />
            <Text style={styles.meta} numberOfLines={2}>
              {addressOf(c)}
            </Text>
          </View>
        ) : (
          <Text style={styles.meta}>{c.artisan_name}</Text>
        )}
        <StatusPill {...tagOf(c)} />
        {reviewPending ? (
          <LinkText
            label={fr.chantier.reviewInvite.cta(c.artisan_name)}
            onPress={() => router.push(`/chantier/${c.chantier_id}/avis`)}
          />
        ) : null}
        {c.status === "cloture" ? (
          <LinkText label={fr.chantier.rehire(c.artisan_name)} onPress={() => rehire(c)} />
        ) : isChantierFinished(c.status as ChantierStatus) ? (
          <LinkText
            label={fr.myRequests.chooseAnother}
            onPress={() =>
              router.push({ pathname: "/projet/[id]/artisans", params: { id: c.project_id } })
            }
          />
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  address: { flexDirection: "row", alignItems: "center", gap: spacing(1.5) },
  meta: {
    flexShrink: 1,
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  finished: {
    flexDirection: "row",
    overflow: "hidden",
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  finishedCover: { width: 96, minHeight: 96 },
  finishedBody: { flex: 1, gap: spacing(1.5), padding: spacing(3) },
  finishedTitle: { fontFamily: font.medium, fontSize: 15, color: colors.foreground },
});
