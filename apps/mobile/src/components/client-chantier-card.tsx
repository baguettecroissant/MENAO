import {
  clientChantierGauge,
  nextIntervention,
  tradeDomain,
  type ChantierStatus,
  type ClientTodo,
} from "@menao/core";
import { router } from "expo-router";
import { CalendarDays, MessageCircle } from "lucide-react-native";
import { Image, StyleSheet, Text, View } from "react-native";
import { tagOf } from "@/components/chantier/chantier-card";
import { ChantierCover, StatusPill } from "@/components/chantier/parts";
import {
  ArtisanAvatar,
  ClientGauge,
  LinearFill,
  RoundButton,
  TradePill,
} from "@/components/client-space-kit";
import { fr } from "@/i18n/fr";
import { artisanAvatar, type ClientChantier } from "@/lib/chantiers";
import { tradePhotoUrl } from "@/lib/client-space";
import { formatCents, formatDayMonthShort, formatTime } from "@/lib/format";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.clientSpace;
const { colors, font, radius, spacing } = theme;

export type HomeTodo = ClientTodo<{ c: ClientChantier }>;

/** Montant de la chose à faire : total TTC du devis à signer, acompte ou solde à payer. */
export function todoAmount(todo: HomeTodo): number | null {
  if (
    todo.kind === "payer_acompte" ||
    todo.kind === "payer_demarrage" ||
    todo.kind === "payer_solde"
  )
    return todo.amountCents;
  if (todo.kind === "signer_devis") return todo.row.c.quote_total_ttc_cents ?? null;
  return null;
}

/** Même écran que depuis la vue du chantier : devis, paiement, avis, ou le chantier lui-même. */
export function openTodo(todo: HomeTodo) {
  const id = todo.row.c.chantier_id;
  switch (todo.kind) {
    case "signer_devis":
      return router.push(`/devis/${todo.quoteId}`);
    case "payer_acompte":
      return router.push(`/devis/${todo.quoteId}/acompte`);
    case "payer_solde":
      return router.push(`/chantier/${id}/solde`);
    case "payer_demarrage":
      return router.push(`/chantier/${id}/demarrage`);
    case "donner_avis":
      return router.push(`/chantier/${id}/avis`);
    default:
      // Réception (avec ou sans réserves) et levée des réserves : depuis la vue du chantier.
      return router.push(`/chantier/${id}`);
  }
}

/** Ligne du bas de la carte : prochain passage, sinon la chose à faire, sinon le démarrage. */
function bottomLine(c: ClientChantier, todo: HomeTodo | null) {
  const status = c.status as ChantierStatus;
  const next = nextIntervention({ status, appointmentAt: c.appointment_at, startAt: c.start_at });
  if (next) {
    return {
      lead: t.next[next.kind],
      strong: t.when(formatDayMonthShort(next.startsAt), formatTime(next.startsAt)),
    };
  }
  if (todo) {
    const amount = todoAmount(todo);
    return {
      lead: t.todo[todo.kind](c.artisan_name),
      strong: amount !== null ? formatCents(amount) : null,
    };
  }
  if (status === "en_cours" && c.start_at) {
    return {
      lead: fr.home.dashboard.cardDate.started(formatDayMonthShort(c.start_at)),
      strong: null,
    };
  }
  return null;
}

/**
 * Carte d'un chantier de l'accueil (F-237, maquette du lot 96) : photo en grand, titre en blanc
 * sur dégradé sombre, pastille du métier et état, artisan vérifié et bouton « Écrire », jauge
 * Devis / Signé / Travaux / Réception, puis le prochain passage.
 */
export function ClientChantierCard({
  c,
  photoUrl,
  tradeCode,
  todo,
}: {
  c: ClientChantier;
  photoUrl: string | null;
  tradeCode: string | null;
  todo: HomeTodo | null;
}) {
  const tag = tagOf(c);
  const step = clientChantierGauge(c.status as ChantierStatus);
  const line = bottomLine(c, todo);
  const cover = photoUrl ?? tradePhotoUrl(tradeCode);
  const domain = tradeDomain(tradeCode) ?? c.trade_label;
  return (
    <Tappable
      role="link"
      aria-label={[
        c.title,
        domain,
        tag.text,
        c.artisan_name,
        line ? [line.lead, line.strong].filter(Boolean).join(" ") : null,
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={() => router.push({ pathname: "/chantier/[id]", params: { id: c.chantier_id } })}
      scaleTo={0.985}
      style={styles.card}
    >
      <View style={styles.photo}>
        <View style={StyleSheet.absoluteFill}>
          {cover ? (
            <Image source={{ uri: cover }} style={styles.photoImage} resizeMode="cover" alt="" />
          ) : (
            <ChantierCover url={null} trade={c.trade_label} height="100%" />
          )}
        </View>
        <LinearFill
          stops={[
            [0.45, "#0a0f28", 0],
            [1, "#0a0f28", 0.55],
          ]}
        />
        <View style={styles.photoTop}>
          <TradePill code={tradeCode} label={c.trade_label} />
          <View style={styles.status}>
            <StatusPill {...tag} />
          </View>
        </View>
        <Text style={styles.title} numberOfLines={2}>
          {c.title}
        </Text>
      </View>
      <View style={styles.body}>
        <View style={styles.artisan}>
          <ArtisanAvatar name={c.artisan_name} url={artisanAvatar(c.artisan_avatar_path)} />
          <View style={styles.flex}>
            <Text style={styles.name} numberOfLines={1}>
              {c.artisan_name}
            </Text>
            <Text style={styles.meta}>{t.verified}</Text>
          </View>
          <RoundButton
            icon={MessageCircle}
            label={t.write(c.artisan_name)}
            onPress={() => router.push(`/conversation/${c.chantier_id}`)}
          />
        </View>
        {step !== null ? <ClientGauge step={step} /> : null}
        {line ? (
          <View style={styles.next}>
            <CalendarDays size={17} color={colors["primary-strong"]} />
            <Text style={styles.nextText} numberOfLines={2}>
              {line.lead}
              {line.strong ? (
                <>
                  {" · "}
                  <Text style={styles.nextStrong}>{line.strong}</Text>
                </>
              ) : null}
            </Text>
          </View>
        ) : null}
      </View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: "hidden",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  photo: { height: 150, justifyContent: "flex-end", backgroundColor: colors.border },
  photoImage: { width: "100%", height: "100%" },
  photoTop: {
    position: "absolute",
    top: spacing(3),
    left: spacing(3),
    right: spacing(3),
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing(2),
  },
  status: { borderRadius: radius.pill, boxShadow: "0 1px 4px rgba(0, 0, 0, 0.15)" },
  title: {
    paddingHorizontal: spacing(4),
    paddingBottom: spacing(3),
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 25,
    letterSpacing: -0.4,
    color: colors["primary-foreground"],
  },
  body: {
    gap: spacing(3.5),
    paddingHorizontal: spacing(4.5),
    paddingTop: spacing(4),
    paddingBottom: spacing(4.5),
  },
  artisan: { flexDirection: "row", alignItems: "center", gap: spacing(2.5) },
  flex: { flex: 1, minWidth: 0 },
  name: { fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  meta: { fontFamily: font.regular, fontSize: 12.5, color: colors["muted-foreground"] },
  next: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2.5),
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  nextText: { flex: 1, fontFamily: font.regular, fontSize: 13.5, color: colors.foreground },
  nextStrong: { fontFamily: font.bold },
});
