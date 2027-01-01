import { clientFromSearch } from "@menao/core";
import type { CarnetClient, ClientFormInput, ClientKind } from "@menao/validation";
import { Plus } from "lucide-react-native";
import { useEffect, useRef, useState, type ComponentProps, type RefObject } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type TextInputInstance,
} from "react-native";
import { BottomSheet, SHEET_OPENED_MS } from "@/components/bottom-sheet";
import { FicheButton } from "@/components/pro/fiche-kit";
import { FieldPair, ToolField } from "@/components/pro/tools-kit";
import { Segmented } from "@/components/segmented";
import { fr } from "@/i18n/fr";
import { searchCompanies, type CompanySuggestion } from "@/lib/artisan-signup";
import { haptic } from "@/lib/haptics";
import { saveClient } from "@/lib/pro-clients";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proClients;
const f = t.form;
const { colors, font, radius, spacing } = theme;

const KINDS = ["particulier", "pro"] as const satisfies readonly ClientKind[];
/** Propositions du registre montrées sous le champ. */
const SHOWN = 4;

type Values = Record<keyof Omit<ClientFormInput, "kind">, string>;

const EMPTY: Values = {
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

const fromClient = (c: CarnetClient): Values => ({
  firstName: c.first_name ?? "",
  lastName: c.last_name ?? "",
  companyName: c.company_name ?? "",
  siren: c.siren ?? "",
  vatNumber: c.vat_number ?? "",
  email: c.email ?? "",
  phone: c.phone ?? "",
  adresse: c.adresse ?? "",
  codePostal: c.code_postal ?? "",
  villeNom: c.ville_nom ?? "",
  notes: c.notes ?? "",
});

/** « Suivant » du clavier : le champ d'après, jusqu'au bout sans toucher l'écran. */
const NEXT: Partial<Record<keyof Values, keyof Values>> = {
  companyName: "siren",
  vatNumber: "firstName",
  firstName: "lastName",
  lastName: "phone",
  email: "adresse",
  adresse: "codePostal",
};

/** Client enregistré, de quoi l'afficher sans attendre la relecture du carnet. */
export type SavedClient = { id: string; name: string; kind: ClientKind; city: string | null };

export type ClientPrefill = Partial<Pick<Values, "phone" | "adresse" | "villeNom">>;

/** Saisie d'un client du carnet : ce qui a été tapé dans la recherche n'est pas à retaper. */
function useClientForm({
  client = null,
  kind: initialKind,
  typed = "",
  prefill,
  onSaved,
}: {
  client?: CarnetClient | null;
  kind: ClientKind;
  typed?: string;
  /** Coordonnées déjà connues (appel de la secrétaire, F-509). */
  prefill?: ClientPrefill;
  onSaved: (client: SavedClient) => void;
}) {
  const [kind, setKindState] = useState<ClientKind>(client?.kind ?? initialKind);
  /** Le nom déjà tapé va au bon endroit : la personne, ou l'entreprise. */
  const named = (next: ClientKind) => clientFromSearch(typed, next);
  const [values, setValues] = useState<Values>(() =>
    client ? fromClient(client) : { ...EMPTY, ...named(initialKind), ...prefill },
  );
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [busy, setBusy] = useState(false);

  function change(patch: Partial<Values>) {
    if (Object.keys(errors).length > 0) setErrors({});
    setValues((current) => ({ ...current, ...patch }));
  }

  function setKind(next: ClientKind) {
    setKindState(next);
    setErrors({});
    const before = named(kind);
    // Seulement s'il n'a pas été corrigé entre-temps.
    const untouched =
      values.firstName === before.firstName &&
      values.lastName === before.lastName &&
      values.companyName === before.companyName;
    if (client || !typed || !untouched) return;
    const { firstName, lastName, companyName } = named(next);
    change({ firstName, lastName, companyName });
  }

  async function save() {
    setBusy(true);
    const r = await saveClient(client?.client_id ?? null, { kind, ...values });
    setBusy(false);
    if (!r.ok) {
      haptic.error();
      setErrors(r.fieldErrors ?? {});
      if (r.error) toast.error(r.error);
      return;
    }
    haptic.success();
    const person = [values.firstName, values.lastName].map((v) => v.trim()).filter(Boolean);
    onSaved({
      id: r.id,
      name: (kind === "pro" && values.companyName.trim()) || person.join(" "),
      kind,
      city: values.villeNom.trim() || null,
    });
  }

  return { kind, setKind, values, change, errors, busy, save, isNew: client === null };
}

type ClientFormState = ReturnType<typeof useClientForm>;

/**
 * Champs d'un client du carnet (F-285, F-377) : particulier ou professionnel. Pour un professionnel,
 * le registre des entreprises remplit le nom, le SIREN et l'adresse du siège, comme sur le site.
 */
function ClientFields({ form, clientsPro }: { form: ClientFormState; clientsPro: boolean }) {
  const { kind, setKind, values, change, isNew } = form;
  /** SIREN rempli par le registre : déjà vérifié. */
  const [registered, setRegistered] = useState<string | null>(null);
  const [noted, setNoted] = useState(Boolean(values.notes));
  const inputs = useRef<Inputs>({});

  // Nouvelle fiche : prête à taper, sur le premier champ encore vide.
  const [first] = useState<keyof Values | null>(() =>
    !isNew || kind === "pro" ? null : values.lastName ? "phone" : "firstName",
  );
  useEffect(() => {
    if (!first) return;
    const timer = setTimeout(() => inputs.current[first]?.focus(), SHEET_OPENED_MS);
    return () => clearTimeout(timer);
  }, [first]);

  const locked = kind === "pro" && !clientsPro && isNew;
  const field = { form, inputsRef: inputs };
  return (
    <>
      <Segmented
        label={f.kind}
        options={KINDS.map((value) => ({ value, label: t.kinds[value] }))}
        value={kind}
        onChange={setKind}
      />
      {locked ? (
        <Notice tone="info">{t.proLockedText}</Notice>
      ) : (
        <>
          {kind === "pro" ? (
            <>
              {isNew ? (
                <CompanyLookup
                  typed={values.companyName}
                  onPick={(company) => {
                    setRegistered(company.siren);
                    change({
                      companyName: company.name,
                      siren: company.siren,
                      adresse: street(company),
                      codePostal: company.postcode ?? "",
                      villeNom: company.city ?? "",
                    });
                  }}
                />
              ) : null}
              <ClientField name="companyName" label={f.companyName} {...field} />
              <SirenField fromRegistry={registered === values.siren} {...field} />
              <ClientField
                name="vatNumber"
                label={f.vat}
                autoCapitalize="characters"
                autoCorrect={false}
                {...field}
              />
            </>
          ) : null}
          <FieldPair>
            <ClientField
              name="firstName"
              label={kind === "pro" ? f.contactFirstName : f.firstName}
              style={styles.cell}
              autoCapitalize="words"
              {...field}
            />
            <ClientField
              name="lastName"
              label={kind === "pro" ? f.contactLastName : f.lastName}
              style={styles.cell}
              autoCapitalize="words"
              {...field}
            />
          </FieldPair>
          <ClientField name="phone" label={f.phone} keyboardType="phone-pad" {...field} />
          <ClientField
            name="email"
            label={f.email}
            hint={f.emailHint}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            {...field}
          />
          <ClientField
            name="adresse"
            label={kind === "pro" ? f.billingAddress : f.address}
            {...field}
          />
          <FieldPair>
            <ClientField
              name="codePostal"
              label={f.postcode}
              keyboardType="number-pad"
              maxLength={5}
              style={styles.postcode}
              {...field}
            />
            <ClientField
              name="villeNom"
              label={f.city}
              style={styles.cell}
              autoCapitalize="words"
              {...field}
            />
          </FieldPair>
          {noted ? (
            <ClientField name="notes" label={f.notes} multiline {...field} />
          ) : (
            <Pressable role="button" hitSlop={8} onPress={() => setNoted(true)} style={styles.link}>
              <Plus size={15} color={colors["primary-strong"]} />
              <Text style={styles.linkText}>{f.notes}</Text>
            </Pressable>
          )}
        </>
      )}
    </>
  );
}

type Inputs = Partial<Record<keyof Values, TextInputInstance | null>>;

/** Champ de la fiche : « Suivant » passe au champ d'après. */
function ClientField({
  name,
  form,
  inputsRef,
  ...input
}: { name: keyof Values; form: ClientFormState; inputsRef: RefObject<Inputs> } & Omit<
  ComponentProps<typeof ToolField>,
  "value" | "onChangeText" | "error" | "inputRef"
>) {
  const next = NEXT[name];
  return (
    <ToolField
      {...input}
      value={form.values[name]}
      onChangeText={(value) => form.change({ [name]: value })}
      error={form.errors[name]?.[0]}
      // Le téléphone proposerait les coordonnées de l'artisan, pas celles de son client.
      autoComplete="off"
      inputRef={(node) => {
        inputsRef.current[name] = node;
      }}
      returnKeyType={next ? "next" : undefined}
      submitBehavior={next ? "submit" : undefined}
      onSubmitEditing={next ? () => inputsRef.current[next]?.focus() : undefined}
    />
  );
}

/** Rue seule : le registre rend parfois l'adresse avec le code postal et la ville. */
function street(company: CompanySuggestion): string {
  const full = company.address ?? "";
  const tail = [company.postcode, company.city].filter(Boolean).join(" ");
  return tail && full.toUpperCase().endsWith(tail.toUpperCase())
    ? full.slice(0, -tail.length).trim()
    : full;
}

const spacedSiren = (siren: string) => siren.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");

/** Recherche au registre par nom ou SIREN : un choix remplit la fiche. */
function CompanyLookup({
  typed,
  onPick,
}: {
  /** Nom déjà tapé (recherche d'un client) : la recherche part toute seule. */
  typed: string;
  onPick: (company: CompanySuggestion) => void;
}) {
  const [query, setQuery] = useState(typed);
  /** `results` nul : le registre n'a pas répondu. */
  const [search, setSearch] = useState<{
    query: string;
    results: CompanySuggestion[] | null;
  } | null>(null);
  const [found, setFound] = useState(false);
  const input = useRef<TextInputInstance>(null);
  const q = query.trim();
  const active = q.length >= 3 && !found;

  // Un nom est déjà cherché : ses résultats se voient mieux sans le clavier.
  const [focusing] = useState(!typed);
  useEffect(() => {
    if (!focusing) return;
    const timer = setTimeout(() => input.current?.focus(), SHEET_OPENED_MS);
    return () => clearTimeout(timer);
  }, [focusing]);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchCompanies(q, controller.signal)
        // Entreprises en activité d'abord ; une société fermée se voit, sans pouvoir être choisie.
        .then((results) =>
          [...results].sort((a, b) => Number(b.active) - Number(a.active)).slice(0, SHOWN),
        )
        .catch(() => null)
        .then((results) => {
          if (!controller.signal.aborted) setSearch({ query: q, results });
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, active]);

  const answer = active && search?.query === q ? search : null;
  return (
    <View style={styles.lookup}>
      <ToolField
        inputRef={input}
        label={f.companySearch}
        value={query}
        onChangeText={(value) => {
          setQuery(value);
          setFound(false);
        }}
        autoComplete="off"
        autoCorrect={false}
        trailing={
          active && !answer ? <ActivityIndicator size="small" color={colors.primary} /> : undefined
        }
      />
      {found ? <Text style={styles.found}>{f.companyFound}</Text> : null}
      {answer && !answer.results?.length ? (
        <Text style={styles.none}>{answer.results ? f.companyNone : f.companyUnavailable}</Text>
      ) : null}
      {answer?.results?.length ? (
        <View style={styles.results}>
          {answer.results.map((company, index) => (
            <Pressable
              key={company.siret}
              role="button"
              aria-disabled={!company.active}
              disabled={!company.active}
              onPress={() => {
                haptic.select();
                setQuery(company.name);
                setFound(true);
                onPick(company);
              }}
              style={({ pressed }) => [
                styles.result,
                index > 0 && styles.separator,
                !company.active && styles.closed,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.resultName}>{company.name}</Text>
              <Text style={styles.resultMeta}>
                {[
                  spacedSiren(company.siren),
                  company.city,
                  company.active ? null : fr.proSignup.company.closed,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * SIREN vérifié au registre (F-317) : la facture électronique part vers l'entreprise de ce numéro.
 * Introuvable : l'artisan est prévenu, sans être bloqué (registre injoignable, société récente).
 */
function SirenField({
  form,
  inputsRef,
  fromRegistry,
}: {
  form: ClientFormState;
  inputsRef: RefObject<Inputs>;
  fromRegistry: boolean;
}) {
  const siren = form.values.siren.replace(/\s/g, "");
  const valid = /^\d{9}$/.test(siren) && !fromRegistry;
  const [checked, setChecked] = useState<{ siren: string; name: string | null } | null>(null);
  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchCompanies(siren, controller.signal)
        .then((results) =>
          setChecked({ siren, name: results.find((c) => c.siren === siren)?.name ?? null }),
        )
        .catch(() => undefined);
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [siren, valid]);
  const result = valid && checked?.siren === siren ? checked : null;
  return (
    <>
      <ClientField
        name="siren"
        label={f.siren}
        keyboardType="number-pad"
        maxLength={11}
        hint={result?.name ? f.sirenFound(result.name) : undefined}
        form={form}
        inputsRef={inputsRef}
      />
      {result && !result.name ? <Notice tone="info">{f.sirenUnknown}</Notice> : null}
    </>
  );
}

/**
 * Client créé ou corrigé sans quitter l'écran (F-377) : une feuille monte, la facture ou le devis
 * en cours reste dessous, tel quel.
 */
export function ClientSheet({
  visible,
  onClose,
  client = null,
  kind = "particulier",
  typed = "",
  prefill,
  clientsPro,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  client?: CarnetClient | null;
  kind?: ClientKind;
  /** Nom tapé dans la recherche d'un client. */
  typed?: string;
  prefill?: ClientPrefill;
  /** Clients professionnels compris dans la formule (Premium et Ultimate). */
  clientsPro: boolean;
  onSaved: (client: SavedClient) => void;
}) {
  const started = useRef(false);
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      // Une fiche commencée ne se perd pas en touchant à côté.
      onBackdrop={() => {
        if (!started.current) onClose();
      }}
      title={client ? f.editTitle : t.newClient}
      closeLabel={fr.proQuote.cancelLine}
    >
      <ClientSheetForm
        client={client}
        kind={kind}
        typed={typed}
        prefill={prefill}
        clientsPro={clientsPro}
        onStarted={(value) => {
          started.current = value;
        }}
        onSaved={onSaved}
      />
    </BottomSheet>
  );
}

function ClientSheetForm({
  clientsPro,
  onStarted,
  ...input
}: Parameters<typeof useClientForm>[0] & {
  clientsPro: boolean;
  onStarted: (started: boolean) => void;
}) {
  const form = useClientForm(input);
  const { values, errors } = form;
  const [initial] = useState(values);
  const started = values !== initial;
  useEffect(() => onStarted(started), [started, onStarted]);
  const locked = form.kind === "pro" && !clientsPro && form.isNew;
  return (
    <>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.form}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ClientFields form={form} clientsPro={clientsPro} />
      </ScrollView>
      {locked ? null : (
        <>
          {Object.keys(errors).length > 0 ? (
            <Text role="alert" style={styles.error}>
              {Object.values(errors).flat().find(Boolean)}
            </Text>
          ) : null}
          <FicheButton label={f.save} tall loading={form.busy} onPress={() => void form.save()} />
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  form: { gap: spacing(3.5), paddingBottom: spacing(1) },
  cell: { flex: 1, minWidth: 0 },
  postcode: { width: 116 },
  lookup: { gap: spacing(2) },
  found: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.success,
  },
  none: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  link: { flexDirection: "row", alignItems: "center", gap: spacing(1.5), alignSelf: "flex-start" },
  linkText: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  closed: { opacity: 0.5 },
  results: {
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  result: { gap: 2, paddingHorizontal: spacing(3.5), paddingVertical: spacing(2.5) },
  separator: { borderTopWidth: 1, borderTopColor: colors.border },
  pressed: { backgroundColor: colors["primary-softer"] },
  resultName: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  resultMeta: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  error: { fontFamily: font.medium, fontSize: 14, color: colors.danger },
});
