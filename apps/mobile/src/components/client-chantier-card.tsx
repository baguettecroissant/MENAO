import {
  shortTitle,
  clientChantierGauge,
  tradeDomain,
  upcomingIntervention,
  type ChantierStatus,
  type ClientTodo,
} from "@menao/core";
import { router } from "expo-router";
import {
  CalendarDays,
  ClipboardCheck,
  CreditCard,
  FileClock,
  FilePen,
  MessageCircle,
  ShieldCheck,
  Star,
  type LucideIcon,
} from "lucide-react-native";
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
import { formatCents, formatDayMonthShort, formatTime, keepTogether } from "@/lib/format";
import { tradeCover } from "@/lib/trade-cover";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.clientSpace;
const { colors, font, radius, spacing } = theme;

export type HomeTodo = ClientTodo<{ c: ClientChantier }>;

/** Icône de chaque chose à faire : carte jaune de l'accueil et ligne du bas de la carte. */
export const TODO_ICONS: Record<HomeTodo["kind"], LucideIcon> = {
  signer_devis: FilePen,
  devis_expire: FileClock,
  signer_avenant: FilePen,
  payer_acompte: CreditCard,
  payer_demarrage: CreditCard,
  valider_reception: ClipboardCheck,
  confirmer_levee: ShieldCheck,
  payer_solde: CreditCard,
  donner_avis: Star,
};

/** Montant de la chose à faire : total TTC du devis à signer, acompte ou solde à payer. */
export function todoAmount(todo: HomeTodo): number | null {
  if (
    todo.kind === "payer_acompte" ||
    todo.kind === "payer_demarrage" ||
    todo.kind === "payer_solde" ||
    todo.kind === "signer_avenant"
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
    case "devis_expire":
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

/**
 * Lignes du bas de la carte : la chose à faire (avec son icône), puis le prochain passage (même
 * chantier commencé), sinon la date de démarrage.
 */
function bottomLines(
  c: ClientChantier,
  todo: HomeTodo | null,
  workSlots: readonly { startsAt: string }[],
) {
  const status = c.status as ChantierStatus;
  const lines: { icon: LucideIcon; lead: string; strong: string | null }[] = [];
  if (todo) {
    const amount = todoAmount(todo);
    lines.push({
      icon: TODO_ICONS[todo.kind],
      lead: t.todo[todo.kind](c.artisan_name),
      strong: amount !== null ? formatCents(amount) : null,
    });
  }
  // Jours de travaux posés par l'artisan compris (F-268).
  const next = upcomingIntervention(
    { status, appointmentAt: c.appointment_at, startAt: c.start_at },
    new Date(),
    workSlots,
  );
  if (next) {
    lines.push({
      icon: CalendarDays,
      lead: t.next[next.kind],
      strong: t.when(formatDayMonthShort(next.startsAt), formatTime(next.startsAt)),
    });
  } else if (status === "en_cours" && c.start_at) {
    lines.push({
      icon: CalendarDays,
      lead: fr.home.dashboard.cardDate.started(formatDayMonthShort(c.start_at)),
      strong: null,
    });
  }
  return lines;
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
  workSlots = [],
  wide = false,
}: {
  c: ClientChantier;
  photoUrl: string | null;
  tradeCode: string | null;
  todo: HomeTodo | null;
  /** Jours de travaux à venir (« Prochaine intervention », F-268). */
  workSlots?: readonly { startsAt: string }[];
  /** La scène plutôt que le geste de près : pas deux fois la même photo à la suite (F-461). */
  wide?: boolean;
}) {
  const tag = tagOf(c);
  const step = clientChantierGauge(c.status as ChantierStatus);
  const lines = bottomLines(c, todo, workSlots);
  const covers = tradeCover(tradeCode ?? c.trade_label);
  const cover = photoUrl ? { uri: photoUrl } : wide ? covers?.wide : covers?.card;
  const domain = tradeDomain(tradeCode) ?? c.trade_label;
  return (
    <Tappable
      role="link"
      aria-label={[
        c.title,
        domain,
        tag.text,
        c.artisan_name,
        ...lines.map((line) => [line.lead, line.strong].filter(Boolean).join(" ")),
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
            <Image source={cover} style={styles.photoImage} resizeMode="cover" alt="" />
          ) : (
            <ChantierCover url={null} trade={c.trade_label} seed={c.chantier_id} height="100%" />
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
          {keepTogether(shortTitle(c.title))}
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
        {lines.length > 0 ? (
          <View style={styles.lines}>
            {lines.map(({ icon: Icon, lead, strong }) => (
              <View key={lead} style={styles.next}>
                <Icon size={17} color={colors["primary-strong"]} />
                {/* Le montant ou la date garde sa place : un long libellé se coupe avant lui
                    (F-268, P2-39). */}
                <Text style={styles.nextText} numberOfLines={2}>
                  {lead}
                </Text>
                {strong ? (
                  <Text style={[styles.nextText, styles.nextStrong]} numberOfLines={1}>
                    {strong}
                  </Text>
                ) : null}
              </View>
            ))}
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
  lines: { gap: spacing(2) },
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
  nextStrong: { flex: 0, flexShrink: 0, fontFamily: font.bold },
});
