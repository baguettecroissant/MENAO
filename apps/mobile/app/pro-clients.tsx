import { matchClients, type CarnetClient, type ClientKind } from "@menao/validation";
import { router, useLocalSearchParams } from "expo-router";
import {
  Archive,
  Building2,
  ChevronLeft,
  HardHat,
  Pencil,
  UserRound,
  UserRoundPlus,
} from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ListGroup, ListRow, ListSearch } from "@/components/list-kit";
import { ClientSheet, type SavedClient } from "@/components/pro/client-form";
import {
  FicheButton,
  FicheCard,
  FicheLink,
  FicheScreen,
  FicheSkeleton,
} from "@/components/pro/fiche-kit";
import { FoldGroup, FoldRow } from "@/components/pro/fold";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { archiveClient, createClientChantier, loadCarnet, type Carnet } from "@/lib/pro-clients";
import { useFocusData } from "@/lib/use-focus-data";
import { Checkbox, Notice, TextField, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proClients;
const { colors, font, spacing } = theme;

type Step = { kind: "list" } | { kind: "chantier"; client: SavedClient };

const saved = (c: CarnetClient): SavedClient => ({
  id: c.client_id,
  name: c.display_name,
  kind: c.kind,
  city: c.ville_nom,
});

/**
 * « Mes clients » et « Nouveau devis » dans l'appli (F-285, ADR 0480) : le carnet, un nouveau
 * client (particulier ou entreprise), puis le chantier ; l'éditeur de devis s'ouvre ensuite.
 */
function ClientsScreen() {
  const [carnet, reload] = useFocusData(useCallback(() => loadCarnet(), []));
  const [picked, setStep] = useState<Step | null>(null);
  /** Nouveau client en cours de saisie, avec le nom déjà tapé dans la recherche. */
  const { ajouter, client: chosen } = useLocalSearchParams<{ ajouter?: string; client?: string }>();
  const [adding, setAdding] = useState<{ kind: ClientKind; typed: string } | null>(
    // « Nouveau client » du bouton « + » : la feuille de saisie est déjà ouverte.
    ajouter ? { kind: "particulier", typed: "" } : null,
  );

  // « Nouveau client » du bouton « + » ouvre le carnet ; sinon, on commence un devis.
  const bar = ajouter ? t.title : t.newQuote;
  if (carnet === undefined) return <FicheSkeleton title={bar} />;
  if (carnet === null) {
    return (
      <FicheScreen title={bar} onRefresh={reload}>
        <Notice tone="error">{fr.errors.generic}</Notice>
      </FicheScreen>
    );
  }
  // « Nouveau devis » depuis la fiche d'un client (F-455) : son chantier, sans repasser par la liste.
  const direct = carnet.clients.find((c) => c.client_id === chosen && c.origin === "client");
  const step: Step =
    picked ?? (direct ? { kind: "chantier", client: saved(direct) } : { kind: "list" });
  if (step.kind === "chantier") {
    return (
      <ChantierStep
        saved={step.client}
        client={carnet.clients.find((c) => c.client_id === step.client.id) ?? null}
        clientsPro={carnet.clientsPro}
        onEdited={() => void reload()}
        onBack={() => setStep({ kind: "list" })}
        onArchived={() => {
          void reload();
          setStep({ kind: "list" });
        }}
      />
    );
  }
  return (
    <>
      <ClientList
        title={bar}
        forQuote={!ajouter}
        carnet={carnet}
        onRefresh={reload}
        onPick={(c) =>
          c.origin === "client"
            ? setStep({ kind: "chantier", client: saved(c) })
            : c.last_chantier_id
              ? router.push(`/pro-chantier/${c.last_chantier_id}`)
              : undefined
        }
        onNew={(kind, typed) => setAdding({ kind, typed })}
      />
      <ClientSheet
        visible={adding !== null}
        onClose={() => setAdding(null)}
        kind={adding?.kind}
        typed={adding?.typed}
        clientsPro={carnet.clientsPro}
        onSaved={(client) => {
          setAdding(null);
          void reload();
          setStep({ kind: "chantier", client });
        }}
      />
    </>
  );
}

function ClientList({
  carnet,
  onRefresh,
  onPick,
  onNew,
  title,
  forQuote,
}: {
  title: string;
  /** « Pour qui ? » : la liste sert à commencer un devis, pas à ranger son carnet. */
  forQuote: boolean;
  carnet: Carnet;
  onRefresh: () => Promise<unknown>;
  onPick: (c: CarnetClient) => void;
  onNew: (kind: ClientKind, typed: string) => void;
}) {
  const [query, setQuery] = useState("");
  // « Client MENAO » n'apprend rien si tous le sont : dit seulement dans un carnet mélangé.
  const mixed = carnet.clients.some((c) => c.origin !== "menao");
  const shown = useMemo(() => matchClients(carnet.clients, query), [carnet.clients, query]);
  // Nom cherché en vain : c'est celui du client à créer.
  const typed = shown.length === 0 ? query : "";
  return (
    <FicheScreen title={title} onRefresh={onRefresh}>
      {forQuote ? (
        <Text role="heading" style={styles.title}>
          {t.forWho}
        </Text>
      ) : null}
      <ListSearch value={query} onChangeText={setQuery} placeholder={t.search} />
      <FoldGroup>
        <FoldRow
          icon={UserRoundPlus}
          title={t.newParticulier}
          onPress={() => onNew("particulier", typed)}
        />
        <FoldRow icon={Building2} title={t.newPro} onPress={() => onNew("pro", typed)} />
      </FoldGroup>
      {shown.length === 0 ? (
        <Text style={styles.muted}>{carnet.clients.length === 0 ? t.empty : t.noMatch}</Text>
      ) : (
        <ListGroup>
          {shown.map((c) => (
            <ListRow
              key={`${c.origin}-${c.client_id}`}
              label={c.display_name}
              title={c.display_name}
              detail={[t.kinds[c.kind], c.ville_nom, t.summary(c.chantiers)]
                .filter(Boolean)
                .join(" · ")}
              icon={{ icon: c.kind === "pro" ? Building2 : UserRound, tone: "primary" }}
              status={
                mixed && c.origin === "menao" ? { text: t.chipMenao, tone: "neutral" } : undefined
              }
              onPress={() => onPick(c)}
            />
          ))}
        </ListGroup>
      )}
    </FicheScreen>
  );
}

function ChantierStep({
  saved,
  client,
  clientsPro,
  onEdited,
  onBack,
  onArchived,
}: {
  /** Client choisi ou tout juste créé, connu avant la relecture du carnet. */
  saved: SavedClient;
  client: CarnetClient | null;
  clientsPro: boolean;
  onEdited: () => void;
  onBack: () => void;
  onArchived: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [other, setOther] = useState(false);
  const [address, setAddress] = useState({ adresse: "", codePostal: "", villeNom: "" });
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    const r = await createClientChantier(saved.id, { title, ...(other ? address : {}) });
    setBusy(false);
    if (r.ok) router.replace(`/pro-chantier/${r.chantierId}/devis`);
    else {
      setErrors(r.fieldErrors ?? {});
      if (r.error) toast.error(r.error);
    }
  }

  return (
    <FicheScreen
      title={t.newQuote}
      footer={<FicheButton label={t.create} tall loading={busy} onPress={() => void create()} />}
    >
      <FicheCard>
        <Text style={styles.name}>{client?.display_name ?? saved.name}</Text>
        <Text style={styles.muted}>
          {[
            t.kinds[saved.kind],
            client?.ville_nom ?? saved.city,
            client && t.summary(client.chantiers),
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </FicheCard>
      <TextField
        label={t.chantierTitle}
        placeholder={t.chantierPlaceholder}
        value={title}
        onChangeText={setTitle}
        error={errors.title?.[0]}
        autoFocus
      />
      <Checkbox label={t.otherAddress} checked={other} onChange={setOther} />
      {other ? (
        <>
          <TextField
            label={t.form.address}
            value={address.adresse}
            onChangeText={(v) => setAddress((a) => ({ ...a, adresse: v }))}
            error={errors.adresse?.[0]}
          />
          <TextField
            label={t.form.postcode}
            keyboardType="number-pad"
            value={address.codePostal}
            onChangeText={(v) => setAddress((a) => ({ ...a, codePostal: v }))}
            error={errors.codePostal?.[0]}
          />
          <TextField
            label={t.form.city}
            value={address.villeNom}
            onChangeText={(v) => setAddress((a) => ({ ...a, villeNom: v }))}
            error={errors.villeNom?.[0]}
          />
        </>
      ) : null}
      <View style={styles.links}>
        <FicheLink icon={ChevronLeft} label={fr.nav.back} onPress={onBack} />
        {client?.last_chantier_id ? (
          <FicheLink
            icon={HardHat}
            label={t.openChantier}
            onPress={() => router.push(`/pro-chantier/${client.last_chantier_id}`)}
          />
        ) : null}
        {client ? (
          <FicheLink icon={Pencil} label={t.form.editTitle} onPress={() => setEditing(true)} />
        ) : null}
        {client ? (
          <FicheLink
            icon={Archive}
            label={t.archive}
            tone="danger"
            onPress={() =>
              void archiveClient(client.client_id, true).then((error) =>
                error ? toast.error(error) : onArchived(),
              )
            }
          />
        ) : null}
      </View>
      <ClientSheet
        visible={editing}
        onClose={() => setEditing(false)}
        client={client}
        clientsPro={clientsPro}
        onSaved={() => {
          setEditing(false);
          onEdited();
        }}
      />
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 33,
    letterSpacing: -0.9,
    color: colors.foreground,
  },
  links: { gap: spacing(2) },
  name: { fontFamily: font.semibold, fontSize: 17, color: colors.foreground },
  muted: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
});

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("money", ClientsScreen);
