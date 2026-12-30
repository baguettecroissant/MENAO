import { matchClients, type CarnetClient } from "@menao/validation";
import { router, type Href } from "expo-router";
import {
  Archive,
  ArchiveRestore,
  Building2,
  HardHat,
  Mail,
  Pencil,
  Phone,
  Plus,
  StickyNote,
} from "lucide-react-native";
import { useMemo, useState, type ReactNode } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { BottomSheet, SHEET_CLOSED_MS } from "@/components/bottom-sheet";
import { ListGroup, ListRow, ListSearch } from "@/components/list-kit";
import { ClientSheet } from "@/components/pro/client-form";
import { FicheButton, FicheLink } from "@/components/pro/fiche-kit";
import { SectionHead } from "@/components/pro/money-kit";
import { MoneyHeader } from "@/components/pro/money-switcher";
import { FiltersSkeleton, ListRowsSkeleton } from "@/components/skeletons";
import { fr } from "@/i18n/fr";
import { formatCents, formatDay, formatPhone } from "@/lib/format";
import { archiveClient, carnetKey, loadCarnet } from "@/lib/pro-clients";
import { useFocusData } from "@/lib/use-focus-data";
import { LinkText, Notice, Screen, toast, useReveal } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proClients;
const { colors, font, spacing } = theme;

/** « Particulier · Nice · 2 chantiers ». */
const clientLine = (c: CarnetClient) =>
  [t.kinds[c.kind], c.ville_nom, t.summary(c.chantiers)].filter(Boolean).join(" · ");

/** Immeuble pour une entreprise, initiale pour un particulier, comme sur le site. */
export function ClientAvatar({ client: c }: { client: CarnetClient }) {
  const pro = c.kind === "pro";
  return (
    <View aria-hidden style={[styles.avatar, !pro && styles.person]}>
      {pro ? (
        <Building2 size={20} color={colors.label} />
      ) : (
        <Text style={styles.initial}>{c.display_name.slice(0, 1).toUpperCase()}</Text>
      )}
    </View>
  );
}

/** Une ligne du carnet, avec son bouton d'appel quand le numéro est connu (ADR 0616). */
export function ClientRow({
  client: c,
  menao,
  onPress,
}: {
  client: CarnetClient;
  /** « Client MENAO » n'apprend rien si tous le sont : dit seulement dans un carnet mélangé. */
  menao: boolean;
  onPress: () => void;
}) {
  return (
    <View style={[styles.row, c.archived && styles.archived]}>
      <View style={styles.main}>
        <ListRow
          label={c.display_name}
          title={c.display_name}
          detail={clientLine(c)}
          leading={<ClientAvatar client={c} />}
          status={
            menao && c.origin === "menao" ? { text: t.chipMenao, tone: "primary" } : undefined
          }
          statusBelow
          arrow={!c.phone}
          onPress={onPress}
        />
      </View>
      {c.phone ? (
        <Pressable
          role="link"
          aria-label={t.call(c.display_name)}
          hitSlop={4}
          onPress={() => void Linking.openURL(`tel:${c.phone}`)}
          style={({ pressed }) => [styles.call, pressed && styles.pressed]}
        >
          <Phone size={20} color={colors["primary-strong"]} />
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Onglet « Clients » d'Argent (F-455, comme F-454 sur le site, ADR 0616) : le carnet, avec
 * recherche et appel d'un toucher ; un client s'ouvre dans une feuille (devis signés, chantiers,
 * coordonnées, nouveau devis, modifier, ranger). Les clients rangés se montrent à la demande.
 */
export function ClientsMoneyScreen({ switcher }: { switcher: ReactNode }) {
  const [carnet, reload] = useFocusData(loadCarnet, undefined, carnetKey);
  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [adding, setAdding] = useState(false);
  const [opened, setOpened] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const reveal = useReveal(carnet !== undefined);
  const clients = useMemo(() => carnet?.clients ?? [], [carnet]);
  const shown = useMemo(
    () => matchClients(clients, query, { archived: showArchived }),
    [clients, query, showArchived],
  );
  const header = <MoneyHeader switcher={switcher} />;

  if (carnet === undefined) {
    return (
      <Screen>
        {header}
        <FiltersSkeleton />
        <ListRowsSkeleton rows={4} />
      </Screen>
    );
  }
  if (carnet === null) {
    return (
      <Screen onRefresh={reload}>
        {header}
        <Notice tone="error">{fr.errors.generic}</Notice>
      </Screen>
    );
  }
  const mixed = clients.some((c) => c.origin !== "menao");
  const archivedCount = clients.filter((c) => c.archived).length;
  const find = (id: string | null) => clients.find((c) => c.client_id === id) ?? null;
  return (
    <Screen onRefresh={reload}>
      {header}
      <Animated.View entering={reveal} style={styles.revealed}>
        <SectionHead title={fr.proLiveMoney.clients}>
          <FicheButton
            label={t.newClient}
            icon={Plus}
            variant="secondary"
            onPress={() => setAdding(true)}
          />
        </SectionHead>
        <ListSearch value={query} onChangeText={setQuery} placeholder={t.search} />
        {shown.length === 0 ? (
          <Text style={styles.empty}>{clients.length === 0 ? t.empty : t.noMatch}</Text>
        ) : (
          <ListGroup>
            {shown.map((c) => (
              <ClientRow
                key={`${c.origin}-${c.client_id}`}
                client={c}
                menao={mixed}
                onPress={() => setOpened(c.client_id)}
              />
            ))}
          </ListGroup>
        )}
        {archivedCount > 0 ? (
          <LinkText
            label={showArchived ? t.hideArchived : t.showArchived(archivedCount)}
            onPress={() => setShowArchived((v) => !v)}
          />
        ) : null}
      </Animated.View>
      <ClientFicheSheet
        client={find(opened)}
        onClose={() => setOpened(null)}
        onEdit={(id) => {
          setOpened(null);
          setTimeout(() => setEditing(id), SHEET_CLOSED_MS);
        }}
        onChanged={() => {
          setOpened(null);
          void reload();
        }}
      />
      <ClientSheet
        visible={adding || editing !== null}
        onClose={() => {
          setAdding(false);
          setEditing(null);
        }}
        client={find(editing)}
        clientsPro={carnet.clientsPro}
        onSaved={() => {
          setAdding(false);
          setEditing(null);
          void reload();
        }}
      />
    </Screen>
  );
}

/** La fiche d'un client, dans une feuille : ce qu'il a signé, comment le joindre, quoi faire. */
function ClientFicheSheet({
  client,
  onClose,
  onEdit,
  onChanged,
}: {
  client: CarnetClient | null;
  onClose: () => void;
  onEdit: (id: string) => void;
  onChanged: () => void;
}) {
  // Gardé le temps que la feuille redescende.
  const [last, setLast] = useState(client);
  if (client && client !== last) setLast(client);
  const c = client ?? last;
  const [busy, setBusy] = useState(false);
  if (!c) return null;
  const mine = c.origin === "client";
  const address = [c.adresse, [c.code_postal, c.ville_nom].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");
  const go = (href: Href) => {
    onClose();
    setTimeout(() => router.push(href), SHEET_CLOSED_MS);
  };
  async function archive(id: string, archived: boolean) {
    setBusy(true);
    const failed = await archiveClient(id, archived);
    setBusy(false);
    if (failed) toast.error(failed);
    else onChanged();
  }
  return (
    <BottomSheet
      visible={client !== null}
      onClose={onClose}
      title={c.display_name}
      closeLabel={fr.proLists.close}
    >
      <View style={styles.fiche}>
        <Text style={styles.muted}>
          {[
            t.kinds[c.kind],
            c.siren && `${t.form.siren} ${c.siren.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3")}`,
            !mine && t.chipMenao,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
        <View style={styles.tiles}>
          <View style={styles.tile}>
            <Text style={styles.tileLabel}>{t.signedTotal}</Text>
            {c.signed_ttc_cents > 0 ? (
              <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
                {formatCents(c.signed_ttc_cents)}
              </Text>
            ) : (
              <Text style={styles.muted}>{t.nothingSigned}</Text>
            )}
          </View>
          <View style={styles.tile}>
            <Text style={styles.tileLabel}>{t.chantiersLabel}</Text>
            <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
              {t.summary(c.chantiers)}
            </Text>
          </View>
        </View>
        {c.last_activity_at ? (
          <Text style={styles.muted}>{t.lastActivity(formatDay(c.last_activity_at))}</Text>
        ) : null}
        {c.phone || c.email || address ? (
          <View style={styles.contact}>
            {c.phone ? (
              <ContactLine
                icon={<Phone size={18} color={colors["primary-strong"]} />}
                text={formatPhone(c.phone)}
                onPress={() => void Linking.openURL(`tel:${c.phone}`)}
              />
            ) : null}
            {c.email ? (
              <ContactLine
                icon={<Mail size={18} color={colors["primary-strong"]} />}
                text={c.email}
                onPress={() => void Linking.openURL(`mailto:${c.email}`)}
              />
            ) : null}
            {address ? <Text style={styles.address}>{address}</Text> : null}
          </View>
        ) : null}
        {c.notes ? <Text style={styles.notes}>{c.notes}</Text> : null}
        {mine ? (
          <>
            {c.archived ? null : (
              <FicheButton
                label={t.newQuote}
                icon={Plus}
                tall
                onPress={() => go({ pathname: "/pro-clients", params: { client: c.client_id } })}
              />
            )}
            {c.last_chantier_id ? (
              <FicheButton
                label={t.openChantier}
                icon={HardHat}
                variant="secondary"
                tall
                onPress={() => go(`/pro-chantier/${c.last_chantier_id}`)}
              />
            ) : null}
            <View style={styles.links}>
              <FicheLink
                icon={StickyNote}
                label={fr.proNotes.title}
                onPress={() =>
                  go({
                    pathname: "/pro-notes",
                    params: { client: c.client_id, titre: c.display_name },
                  })
                }
              />
              <FicheLink icon={Pencil} label={t.edit} onPress={() => onEdit(c.client_id)} />
              <FicheLink
                icon={c.archived ? ArchiveRestore : Archive}
                label={c.archived ? t.unarchive : t.archive}
                onPress={() => {
                  if (!busy) void archive(c.client_id, !c.archived);
                }}
              />
            </View>
          </>
        ) : (
          <>
            <Text style={styles.muted}>{t.menaoHint}</Text>
            {c.last_chantier_id ? (
              <FicheButton
                label={t.openChantier}
                icon={HardHat}
                tall
                onPress={() => go(`/pro-chantier/${c.last_chantier_id}`)}
              />
            ) : null}
          </>
        )}
      </View>
    </BottomSheet>
  );
}

function ContactLine({
  icon,
  text,
  onPress,
}: {
  icon: ReactNode;
  text: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="link"
      onPress={onPress}
      style={({ pressed }) => [styles.contactLine, pressed && styles.pressed]}
    >
      {icon}
      <Text style={styles.contactText}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  revealed: { gap: spacing(4) },
  row: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface },
  main: { flex: 1, minWidth: 0 },
  archived: { opacity: 0.6 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  person: { borderRadius: 21 },
  initial: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  call: {
    width: 44,
    height: 44,
    marginRight: spacing(4),
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["primary-soft"],
  },
  pressed: { opacity: 0.7 },
  empty: {
    paddingVertical: spacing(6),
    textAlign: "center",
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  fiche: { gap: spacing(3.5) },
  muted: {
    fontFamily: font.regular,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  tiles: { flexDirection: "row", gap: spacing(2.5) },
  tile: {
    flex: 1,
    gap: 3,
    borderRadius: 16,
    padding: spacing(3.5),
    backgroundColor: colors.background,
  },
  tileLabel: { fontFamily: font.semibold, fontSize: 13, color: colors["muted-foreground"] },
  tileValue: {
    fontFamily: font.display,
    fontSize: 20,
    letterSpacing: -0.4,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  contact: { gap: spacing(1) },
  contactLine: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing(2.5) },
  contactText: { flexShrink: 1, fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  address: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  notes: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(3.5),
    fontFamily: font.regular,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.foreground,
  },
  links: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: spacing(5),
    rowGap: spacing(2),
    paddingTop: spacing(1),
  },
});
