import {
  FORMES_JURIDIQUES,
  isValidSiret,
  normalizeSiret,
  signupBaseFromCompany,
  type ArtisanSignupCompany,
  type ArtisanSignupDraft,
} from "@menao/core";
import { COMPANY_SEARCH_SLOW_MS, messages } from "@menao/validation";
import { ArrowLeftRight, Building2, ChevronRight, CircleCheck } from "lucide-react-native";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, Keyframe } from "react-native-reanimated";
import { FicheButton, FicheTag } from "@/components/pro/fiche-kit";
import { IconSquare, ToolField } from "@/components/pro/tools-kit";
import { PaperCard, PaperRule } from "@/components/scene/paper-card";
import { fr } from "@/i18n/fr";
import { searchCompanies, type CompanySuggestion } from "@/lib/artisan-signup";
import { LinkText, Notice, Tappable } from "@/ui";
import { theme } from "@/ui/theme";
import { ChoiceGroup, Muted, SearchField, StepTitle } from "./signup-parts";

const t = fr.proSignup.company;
const { colors, font, spacing } = theme;

/** Le tampon tombe sur la fiche. */
const STAMPED = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 1.9 }, { rotate: "-7deg" }] },
  100: {
    opacity: 1,
    transform: [{ scale: 1 }, { rotate: "-7deg" }],
    easing: Easing.bezier(0.3, 1.4, 0.5, 1),
  },
});

type Search =
  | { status: "idle" }
  | { status: "loading"; query: string; slow?: boolean }
  | { status: "done"; query: string; results: CompanySuggestion[] }
  | { status: "error"; query: string };

const formatSiret = (siret: string) =>
  siret.replace(/^(\d{3})(\d{3})(\d{3})(\d{5})$/, "$1 $2 $3 $4");
const legalForm = (code: string | null) => (code ? (FORMES_JURIDIQUES[code] ?? null) : null);
const managerName = (m: { firstName: string; lastName: string }) => `${m.firstName} ${m.lastName}`;

function toDraftCompany(c: CompanySuggestion): ArtisanSignupCompany {
  const { siren: _siren, active: _active, ...company } = c;
  return company;
}

const manualCompany = (siret: string): ArtisanSignupCompany => ({
  siret,
  name: null,
  legalFormCode: null,
  apeCode: null,
  creationYear: null,
  address: null,
  postcode: null,
  city: null,
  citycode: null,
  lon: null,
  lat: null,
  managers: [],
});

/** Étape « entreprise » : Annuaire des entreprises, ou SIRET saisi à la main (ADR 0110). */
export function CompanyStep({
  draft,
  update,
  taken = false,
}: {
  draft: ArtisanSignupDraft;
  update: (patch: Partial<ArtisanSignupDraft>) => void;
  /** Entreprise déjà inscrite (ADR 0175) : l'écran bloque la suite. */
  taken?: boolean;
}) {
  const company = draft.company;
  return (
    <>
      <StepTitle title={t.title} lead={t.lead} />
      {taken ? (
        <View style={styles.taken}>
          <Notice tone="error">{`${t.taken.title}. ${t.taken.text}`}</Notice>
          <LinkText label={t.taken.signIn} onPress={() => router.push("/connexion")} />
          <LinkText label={t.taken.contact} onPress={() => router.push("/aide")} />
        </View>
      ) : null}
      {company ? (
        <CompanyCard company={company} draft={draft} update={update} />
      ) : (
        <CompanyFinder
          onPick={(c) => {
            const picked = toDraftCompany(c);
            update({
              company: picked,
              isDirigeant: null,
              base: signupBaseFromCompany(picked) ?? draft.base,
            });
          }}
          onManual={(siret) => update({ company: manualCompany(siret), isDirigeant: null })}
        />
      )}
    </>
  );
}

function CompanyFinder({
  onPick,
  onManual,
}: {
  onPick: (company: CompanySuggestion) => void;
  onManual: (siret: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<Search>({ status: "idle" });
  const [manual, setManual] = useState(false);
  // « Réessayer » : relance la même recherche.
  const [retries, setRetries] = useState(0);
  const q = query.trim();

  useEffect(() => {
    if (q.length < 3) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearch({ status: "loading", query: q });
      // Recherche longue : l'artisan est prévenu qu'on cherche toujours.
      const warn = () => setSearch({ status: "loading", query: q, slow: true });
      const slow = setTimeout(warn, COMPANY_SEARCH_SLOW_MS);
      searchCompanies(q, controller.signal, warn)
        .finally(() => clearTimeout(slow))
        .then((results) => setSearch({ status: "done", query: q, results }))
        .catch(() => {
          if (!controller.signal.aborted) setSearch({ status: "error", query: q });
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, retries]);

  if (manual) return <ManualSiret onSubmit={onManual} onCancel={() => setManual(false)} />;

  // Résultats de la saisie en cours seulement.
  const current = search.status !== "idle" && search.query === q ? search : null;
  return (
    <View style={styles.finder}>
      <SearchField label={t.search} value={query} onChangeText={setQuery} hint={t.searchHint} />
      {current?.status === "loading" ? (
        <View style={styles.waiting} aria-live="polite">
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.waitingText}>{current.slow ? t.slow : t.searching}</Text>
        </View>
      ) : null}
      {current?.status === "error" ? (
        <>
          <Notice tone="info">{t.unavailable}</Notice>
          <FicheButton
            label={t.retry}
            variant="secondary"
            onPress={() => setRetries((n) => n + 1)}
          />
        </>
      ) : null}
      {current?.status === "done" && current.results.length === 0 ? (
        <Muted>{t.noResult}</Muted>
      ) : null}
      {current?.status === "done"
        ? current.results.map((c) => (
            <Pressable
              key={c.siret}
              role="button"
              aria-label={c.name}
              aria-disabled={!c.active}
              disabled={!c.active}
              onPress={() => onPick(c)}
              style={({ pressed }) => [
                styles.result,
                !c.active && styles.resultClosed,
                pressed && styles.pressed,
              ]}
            >
              <IconSquare icon={Building2} tone="neutral" />
              <View style={styles.resultText}>
                <Text style={styles.resultName}>{c.name}</Text>
                <Text style={styles.resultMeta}>
                  {[
                    legalForm(c.legalFormCode),
                    c.city && `${c.city}${c.postcode ? ` (${c.postcode})` : ""}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                <Text style={styles.resultSiret}>
                  {t.siret} {formatSiret(c.siret)}
                </Text>
              </View>
              {c.active ? (
                <ChevronRight size={18} color={colors["muted-foreground"]} />
              ) : (
                <FicheTag text={t.closed} tone="danger" />
              )}
            </Pressable>
          ))
        : null}
      <LinkText label={t.notListed} onPress={() => setManual(true)} />
    </View>
  );
}

function ManualSiret({
  onSubmit,
  onCancel,
}: {
  onSubmit: (siret: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | undefined>();
  return (
    <View style={styles.finder}>
      <ToolField
        label={t.manualLabel}
        value={value}
        onChangeText={setValue}
        keyboardType="number-pad"
        hint={t.manualHint}
        error={error}
      />
      <FicheButton
        label={t.manualSubmit}
        variant="secondary"
        onPress={() => {
          const siret = normalizeSiret(value);
          if (!isValidSiret(siret)) return setError(messages.siretInvalid);
          onSubmit(siret);
        }}
      />
      <LinkText label={t.backToSearch} onPress={onCancel} />
    </View>
  );
}

function CompanyCard({
  company,
  draft,
  update,
}: {
  company: ArtisanSignupCompany;
  draft: ArtisanSignupDraft;
  update: (patch: Partial<ArtisanSignupDraft>) => void;
}) {
  const single = company.managers.length === 1 ? company.managers[0] : undefined;
  const form = legalForm(company.legalFormCode);
  const reset = () => update({ company: null, isDirigeant: null });
  const rows: [string, string | null][] = [
    [t.siret, formatSiret(company.siret)],
    [t.seat, company.address],
    [t.activity, company.apeCode],
    [t.manager, company.managers.length ? company.managers.map(managerName).join(", ") : null],
  ];
  return (
    <>
      {/* Sa fiche, tamponnée « Active », comme sur le site. */}
      <PaperCard>
        <View style={styles.cardHead}>
          <Text style={styles.cardName}>{company.name ?? t.manualName}</Text>
          {company.name ? (
            <Animated.View entering={STAMPED.duration(400).delay(250)} style={styles.stamp}>
              <CircleCheck size={16} color={colors.success} strokeWidth={2.5} />
              <Text style={styles.stampText}>{t.active}</Text>
            </Animated.View>
          ) : null}
        </View>
        {form || company.creationYear ? (
          <Text style={styles.cardMeta}>
            {[form, company.creationYear && t.createdIn(company.creationYear)]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        ) : null}
        {/* Changer d'entreprise, là où se pose le regard : sous le nom. */}
        <Tappable role="button" aria-label={t.change} onPress={reset} style={styles.change}>
          <ArrowLeftRight size={16} color={colors["primary-strong"]} strokeWidth={2.2} />
          <Text style={styles.changeText}>{t.change}</Text>
        </Tappable>
        <View style={styles.details}>
          {rows
            .filter((row): row is [string, string] => row[1] !== null)
            .map(([label, value]) => (
              <View key={label}>
                <PaperRule />
                <View style={styles.detail}>
                  <Text style={styles.detailLabel}>{label}</Text>
                  <Text style={styles.detailValue}>{value}</Text>
                </View>
              </View>
            ))}
        </View>
      </PaperCard>
      <ChoiceGroup<boolean>
        legend={single ? t.isManager(managerName(single)) : t.isManagerGeneric}
        value={draft.isDirigeant}
        options={[
          { value: true, label: single ? t.yesMe : t.yes },
          { value: false, label: t.no },
        ]}
        onChange={(isDirigeant) => update({ isDirigeant })}
      />
      {draft.isDirigeant === false ? (
        <>
          <Notice tone="info">{t.notManagerNote}</Notice>
          {/* « Non » choisi parce que l'entreprise n'est pas la bonne : on se rattrape ici. */}
          <View style={styles.wrongCompany}>
            <Muted>{t.wrongCompany}</Muted>
            <LinkText label={t.change} onPress={reset} />
          </View>
        </>
      ) : null}
      <ChoiceGroup<boolean>
        legend={t.vatQuestion}
        hint={t.vatHint}
        value={draft.assujettiTva}
        options={[
          { value: true, label: t.yes },
          { value: false, label: t.no },
        ]}
        onChange={(assujettiTva) => update({ assujettiTva })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  waiting: { flexDirection: "row", alignItems: "center", gap: spacing(2.5) },
  waitingText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  finder: { gap: spacing(3) },
  result: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  resultClosed: { opacity: 0.6 },
  pressed: { opacity: 0.85 },
  resultText: { flex: 1, gap: 2 },
  resultName: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  resultMeta: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  resultSiret: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  wrongCompany: { gap: spacing(1) },
  taken: { gap: spacing(2) },
  cardHead: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3) },
  cardName: {
    flex: 1,
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 25,
    letterSpacing: -0.55,
    color: colors.foreground,
  },
  cardMeta: { marginTop: 4, fontFamily: font.regular, fontSize: 15, color: colors.label },
  stamp: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginRight: -4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderWidth: 2,
    borderRadius: 6,
    borderColor: colors.success,
    transform: [{ rotate: "-7deg" }],
  },
  stampText: { fontFamily: font.display, fontSize: 15, color: colors.success },
  change: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: spacing(2),
    minHeight: 44,
    marginTop: spacing(3),
    paddingHorizontal: spacing(4),
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: "rgba(255, 255, 255, 0.72)",
  },
  changeText: { fontFamily: font.semibold, fontSize: 15, color: colors["primary-strong"] },
  details: { marginTop: spacing(4) },
  detail: { flexDirection: "row", gap: spacing(4), paddingVertical: 9 },
  detailLabel: { width: 76, fontFamily: font.regular, fontSize: 15, color: colors.label },
  detailValue: { flex: 1, fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
});
