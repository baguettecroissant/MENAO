import type { CarnetClient, ClientKind } from "@menao/validation";
import { router } from "expo-router";
import { Archive, Building2, ChevronLeft, HardHat, UserRound } from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ListGroup, ListRow, ListSearch } from "@/components/list-kit";
import {
  FicheButton,
  FicheCard,
  FicheLink,
  FicheScreen,
  FicheSkeleton,
} from "@/components/pro/fiche-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import {
  archiveClient,
  createClientChantier,
  loadCarnet,
  saveClient,
  type Carnet,
} from "@/lib/pro-clients";
import { useFocusData } from "@/lib/use-focus-data";
import { Checkbox, Chip, Notice, TextField, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proClients;
const { colors, font, spacing } = theme;

type Step =
  | { kind: "list" }
  | { kind: "form"; clientKind: ClientKind }
  | { kind: "chantier"; client: CarnetClient | null; clientId: string };

const fold = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * « Mes clients » et « Nouveau devis » dans l'appli (F-285, ADR 0480) : le carnet, un nouveau
 * client (particulier ou entreprise), puis le chantier ; l'éditeur de devis s'ouvre ensuite.
 */
function ClientsScreen() {
  const [carnet, reload] = useFocusData(useCallback(() => loadCarnet(), []));
  const [step, setStep] = useState<Step>({ kind: "list" });

  if (carnet === undefined) return <FicheSkeleton title={t.title} />;
  if (carnet === null) {
    return (
      <FicheScreen title={t.title} onRefresh={reload}>
        <Notice tone="error">{fr.errors.generic}</Notice>
      </FicheScreen>
    );
  }
  if (step.kind === "form") {
    return (
      <ClientFormStep
        initialKind={step.clientKind}
        clientsPro={carnet.clientsPro}
        onCancel={() => setStep({ kind: "list" })}
        onSaved={(id) => {
          void reload();
          setStep({ kind: "chantier", client: null, clientId: id });
        }}
      />
    );
  }
  if (step.kind === "chantier") {
    return (
      <ChantierStep
        client={step.client}
        clientId={step.clientId}
        onBack={() => setStep({ kind: "list" })}
        onArchived={() => {
          void reload();
          setStep({ kind: "list" });
        }}
      />
    );
  }
  return (
    <ClientList
      carnet={carnet}
      onRefresh={reload}
      onPick={(c) =>
        c.origin === "client"
          ? setStep({ kind: "chantier", client: c, clientId: c.client_id })
          : c.last_chantier_id
            ? router.push(`/pro-chantier/${c.last_chantier_id}`)
            : undefined
      }
      onNew={(clientKind) => setStep({ kind: "form", clientKind })}
    />
  );
}

function ClientList({
  carnet,
  onRefresh,
  onPick,
  onNew,
}: {
  carnet: Carnet;
  onRefresh: () => Promise<unknown>;
  onPick: (c: CarnetClient) => void;
  onNew: (kind: ClientKind) => void;
}) {
  const [query, setQuery] = useState("");
  // « Client MENAO » n'apprend rien si tous le sont : dit seulement dans un carnet mélangé.
  const mixed = carnet.clients.some((c) => c.origin !== "menao");
  const shown = useMemo(() => {
    const q = fold(query.trim());
    return carnet.clients
      .filter((c) => !c.archived)
      .filter(
        (c) =>
          !q ||
          fold(
            [c.display_name, c.company_name, c.ville_nom, c.email].filter(Boolean).join(" "),
          ).includes(q),
      );
  }, [carnet.clients, query]);
  return (
    <FicheScreen title={t.title} onRefresh={onRefresh}>
      <Text style={styles.lead}>{t.forWho}</Text>
      <View style={styles.actions}>
        <FicheButton
          label={t.newParticulier}
          icon={UserRound}
          grow="fit"
          onPress={() => onNew("particulier")}
        />
        <FicheButton
          label={t.newPro}
          icon={Building2}
          variant="secondary"
          grow="fit"
          onPress={() => onNew("pro")}
        />
      </View>
      <ListSearch value={query} onChangeText={setQuery} placeholder={t.search} />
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

type FormValues = {
  firstName: string;
  lastName: string;
  companyName: string;
  siren: string;
  vatNumber: string;
  email: string;
  phone: string;
  adresse: string;
  codePostal: string;
  villeNom: string;
  notes: string;
};

const EMPTY: FormValues = {
  firstName: "",
  lastName: "",
  companyName: "",
  siren: "",
  vatNumber: "",
  email: "",
  phone: "",
  adresse: "",
  codePostal: "",
  villeNom: "",
  notes: "",
};

function ClientFormStep({
  initialKind,
  clientsPro,
  onCancel,
  onSaved,
}: {
  initialKind: ClientKind;
  clientsPro: boolean;
  onCancel: () => void;
  onSaved: (id: string) => void;
}) {
  const f = t.form;
  const [kind, setKind] = useState<ClientKind>(initialKind);
  const [values, setValues] = useState<FormValues>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [busy, setBusy] = useState(false);
  const locked = kind === "pro" && !clientsPro;
  const field = (key: keyof FormValues) => ({
    value: values[key],
    onChangeText: (v: string) => setValues((prev) => ({ ...prev, [key]: v })),
    error: errors[key]?.[0],
  });

  async function save() {
    setBusy(true);
    const r = await saveClient(null, { kind, ...values });
    setBusy(false);
    if (r.ok) {
      toast.success(fr.proClients.form.saved);
      onSaved(r.id);
    } else {
      setErrors(r.fieldErrors ?? {});
      if (r.error) toast.error(r.error);
    }
  }

  return (
    <FicheScreen
      title={t.newClient}
      footer={
        locked ? null : (
          <FicheButton label={f.save} tall loading={busy} onPress={() => void save()} />
        )
      }
    >
      <View style={styles.chips}>
        <Chip
          label={t.kinds.particulier}
          selected={kind === "particulier"}
          onPress={() => setKind("particulier")}
        />
        <Chip label={t.kinds.pro} selected={kind === "pro"} onPress={() => setKind("pro")} />
      </View>
      {locked ? (
        <Notice tone="info">{t.proLockedText}</Notice>
      ) : (
        <FicheCard>
          {kind === "pro" ? (
            <>
              <TextField
                label={f.companyName}
                autoComplete="organization"
                {...field("companyName")}
              />
              <TextField label={f.siren} keyboardType="number-pad" {...field("siren")} />
              <TextField label={f.vat} autoCapitalize="characters" {...field("vatNumber")} />
            </>
          ) : null}
          <TextField label={f.firstName} autoComplete="given-name" {...field("firstName")} />
          <TextField label={f.lastName} autoComplete="family-name" {...field("lastName")} />
          <TextField
            label={f.email}
            hint={f.emailHint}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            {...field("email")}
          />
          <TextField
            label={f.phone}
            keyboardType="phone-pad"
            autoComplete="tel"
            {...field("phone")}
          />
          <TextField label={f.address} autoComplete="street-address" {...field("adresse")} />
          <TextField
            label={f.postcode}
            keyboardType="number-pad"
            autoComplete="postal-code"
            {...field("codePostal")}
          />
          <TextField label={f.city} {...field("villeNom")} />
          <TextField label={f.notes} multiline {...field("notes")} />
        </FicheCard>
      )}
      <FicheLink icon={ChevronLeft} label={fr.nav.back} onPress={onCancel} />
    </FicheScreen>
  );
}

function ChantierStep({
  client,
  clientId,
  onBack,
  onArchived,
}: {
  client: CarnetClient | null;
  clientId: string;
  onBack: () => void;
  onArchived: () => void;
}) {
  const [title, setTitle] = useState("");
  const [other, setOther] = useState(false);
  const [address, setAddress] = useState({ adresse: "", codePostal: "", villeNom: "" });
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    const r = await createClientChantier(clientId, { title, ...(other ? address : {}) });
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
      {client ? (
        <FicheCard>
          <Text style={styles.name}>{client.display_name}</Text>
          <Text style={styles.muted}>
            {[t.kinds[client.kind], client.ville_nom, t.summary(client.chantiers)]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </FicheCard>
      ) : null}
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
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  lead: { fontFamily: font.semibold, fontSize: 15, color: colors.label },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  chips: { flexDirection: "row", gap: spacing(2) },
  links: { gap: spacing(2) },
  name: { fontFamily: font.semibold, fontSize: 17, color: colors.foreground },
  muted: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
});

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("money", ClientsScreen);
