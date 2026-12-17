import {
  expenseInboxCounts,
  expensePieceAlert,
  expensePieceChantier,
  expensePieceSourceLabel,
  expensePieceTitle,
  expensePieceTtcCents,
  shortChantierTitle,
  type ExpensePieceSource,
} from "@menao/core";
import { router } from "expo-router";
import { Check, Files, Mail, Trash2, User, X, Zap, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ListGroup, ListRow, Swipe, type ListTone } from "@/components/list-kit";
import { fr } from "@/i18n/fr";
import {
  dismissExpensePiece,
  validateAllExpensePieces,
  validateExpensePiece,
  type ExpenseInbox,
} from "@/lib/expense-inbox";
import { formatCentsMinus, formatDayMonthAbbr } from "@/lib/format";
import { toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proExpenses;
const b = t.inbox;
const { colors, font, spacing } = theme;

/** Icône de la source, comme sur le site : e-mail, dépôt groupé, membre de l'équipe. */
const SOURCE_ICONS: Record<ExpensePieceSource, { icon: LucideIcon; tone: ListTone }> = {
  email: { icon: Mail, tone: "primary" },
  depot_groupe: { icon: Files, tone: "primary" },
  ticket: { icon: User, tone: "success" },
  facture_electronique: { icon: Zap, tone: "primary" },
};

/**
 * « À vérifier » (lot 115 C, F-302, ADR 0495), comme sur le site : les pièces arrivées sans saisie
 * (dépôt groupé, ticket d'un membre de l'équipe), avec leur source, le chantier proposé, le montant
 * lu et l'alerte de doublon. Toucher une ligne l'ouvre pour la corriger ; la glisser la valide ou
 * l'écarte ; « Tout valider » ne prend que les pièces sans alerte (@menao/core). Rien ici ne
 * compte dans les dépenses avant la validation.
 */
export function ExpenseInboxCard({
  inbox,
  onChanged,
}: {
  inbox: ExpenseInbox;
  onChanged: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false);
  const { pieces, recorded, chantiers } = inbox;
  if (pieces.length === 0) return null;
  const counts = expenseInboxCounts(pieces, recorded);

  async function run(action: () => Promise<string | null>) {
    if (busy) return;
    setBusy(true);
    const message = await action();
    await onChanged();
    setBusy(false);
    if (message) toast.success(message);
    else toast.error(b.actionFailed);
  }

  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <View style={styles.title}>
          <Text role="heading" style={styles.titleText}>
            {b.title}
          </Text>
          <View style={styles.count}>
            <Text style={styles.countText}>{counts.pending}</Text>
          </View>
        </View>
        {counts.validatable > 0 ? (
          <Pressable
            role="button"
            hitSlop={8}
            disabled={busy}
            onPress={() =>
              void run(async () => {
                const validated = await validateAllExpensePieces();
                return validated > 0 ? b.validated(validated) : null;
              })
            }
          >
            <Text style={[styles.all, busy && styles.dimmed]}>
              {b.validateAll(counts.validatable)}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <ListGroup>
        {pieces.map((piece) => {
          const alert = expensePieceAlert(piece, recorded, pieces);
          const place = expensePieceChantier(piece, chantiers);
          const chantier = chantiers.find((option) => option.id === place.chantierId);
          const name = piece.supplier_name?.trim() || expensePieceTitle(piece) || b.unread;
          const ttc = expensePieceTtcCents(piece);
          const warning =
            alert.duplicate?.of === "depense"
              ? b.duplicateRecorded(formatDayMonthAbbr(alert.duplicate.recordedOn))
              : alert.duplicate
                ? b.duplicatePending
                : alert.incomplete
                  ? b.incomplete
                  : null;
          const source = SOURCE_ICONS[piece.source];
          // Facture électronique (lot 119) : elle ne s'écarte pas, elle se refuse depuis la pièce
          // ouverte ; sa source est dite par la pastille, à côté du fournisseur.
          const received = piece.source === "facture_electronique";
          const open = () =>
            router.push({ pathname: "/pro-depense/nouvelle", params: { piece: piece.id } });
          return (
            <Swipe
              key={piece.id}
              actions={[
                ...(alert.incomplete
                  ? []
                  : [
                      {
                        label: b.validate,
                        icon: Check,
                        tone: "success" as const,
                        onPress: () =>
                          void run(async () =>
                            (await validateExpensePiece(piece.id, place.chantierId))
                              ? b.validated(1)
                              : null,
                          ),
                      },
                    ]),
                received
                  ? {
                      label: t.received.refuse,
                      icon: X,
                      tone: "danger" as const,
                      onPress: () =>
                        router.push({
                          pathname: "/pro-depense/nouvelle",
                          params: { piece: piece.id, refuser: "1" },
                        }),
                    }
                  : {
                      label: b.dismiss,
                      icon: Trash2,
                      tone: "danger" as const,
                      onPress: () =>
                        void run(async () =>
                          (await dismissExpensePiece(piece.id)) ? b.dismissed : null,
                        ),
                    },
              ]}
            >
              <ListRow
                label={b.open(name)}
                onPress={open}
                title={name}
                badge={received ? <ReceivedBadge /> : undefined}
                detail={
                  <>
                    {[
                      piece.kind
                        ? [t.kinds[piece.kind], piece.reference].filter(Boolean).join(" ")
                        : null,
                      piece.issued_on ? formatDayMonthAbbr(piece.issued_on) : null,
                      received ? null : expensePieceSourceLabel(piece, b.sources),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    {"\n"}
                    {chantier ? (
                      shortChantierTitle(chantier.title)
                    ) : (
                      <Text style={{ color: colors.warning }}>{t.toClassify}</Text>
                    )}
                  </>
                }
                icon={source}
                value={ttc === null ? "—" : formatCentsMinus(ttc)}
                status={warning ? { text: warning, tone: "warning" } : undefined}
                statusBelow
                disabled={busy}
              />
            </Swipe>
          );
        })}
      </ListGroup>
    </View>
  );
}

/** Pastille bleue « Facture électronique » à côté du fournisseur (maquette P119Reception). */
function ReceivedBadge() {
  return (
    <View style={styles.badge}>
      <Zap size={11} color={colors["primary-strong"]} />
      <Text style={styles.badgeText}>{b.sources.facture_electronique}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colors["primary-soft"],
  },
  badgeText: { fontFamily: font.bold, fontSize: 11, color: colors["primary-strong"] },
  block: { gap: spacing(2.5) },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { flexDirection: "row", alignItems: "center", gap: spacing(2.5) },
  titleText: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  count: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "#ffedd5",
  },
  countText: { fontFamily: font.bold, fontSize: 12.5, color: "#ea580c" },
  all: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  dimmed: { opacity: 0.5 },
});
