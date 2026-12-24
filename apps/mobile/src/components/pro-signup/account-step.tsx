import {
  sentSignupFor,
  signupZoneInput,
  type ArtisanSignupDraft,
  type SentSignup,
} from "@menao/core";
import {
  PASSWORD_MIN_LENGTH,
  artisanAccountSchema,
  artisanOAuthAccountSchema,
  artisanSignupProfileSchema,
} from "@menao/validation";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { z } from "zod";
import { OAuthButtons } from "@/components/oauth-buttons";
import { FicheButton } from "@/components/pro/fiche-kit";
import { CheckRow, FieldPair, ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { completeArtisanOAuth, signUpArtisan } from "@/lib/artisan-signup";
import { siteLinks } from "@/lib/env";
import { LinkText, Notice } from "@/ui";
import { theme } from "@/ui/theme";
import { StepTitle } from "./signup-parts";

const t = fr.proSignup.account;
const a = fr.auth;

type Field =
  "firstName" | "lastName" | "phone" | "email" | "password" | "acceptTerms" | "acceptCgv";

/**
 * Ce qui a été tapé à l'étape « compte », gardé en mémoire le temps du parcours : tout est encore là
 * en revenant du code ou d'une étape précédente. Jamais enregistré sur le téléphone (mot de passe).
 */
export type AccountEntry = {
  /** null : nom proposé, laissé tel quel (il suit l'entreprise choisie). */
  firstName: string | null;
  lastName: string | null;
  phone: string;
  email: string;
  password: string;
  referralCode: string;
  acceptTerms: boolean;
  acceptCgv: boolean;
  marketingOptIn: boolean;
};

export const EMPTY_ACCOUNT_ENTRY: AccountEntry = {
  firstName: null,
  lastName: null,
  phone: "",
  email: "",
  password: "",
  referralCode: "",
  acceptTerms: false,
  acceptCgv: false,
  marketingOptIn: false,
};

/** Choix du parcours, dans la forme attendue par les schémas partagés avec le site. */
export function signupProfile(draft: ArtisanSignupDraft) {
  return artisanSignupProfileSchema.safeParse({
    tradeCodes: draft.tradeCodes,
    siret: draft.company?.siret,
    isDirigeant: draft.isDirigeant,
    assujettiTva: draft.assujettiTva,
    zone: signupZoneInput(draft),
  });
}

/**
 * Étape « compte » : par e-mail (code reçu ensuite), ou finalisation après Google ou Apple
 * (`oauth` : nom repris du fournisseur, sans adresse ni mot de passe).
 */
export function AccountStep({
  draft,
  oauth,
  entry,
  onEntry,
  sent,
  onCodeSent,
  onProfileInvalid,
  onDone,
}: {
  draft: ArtisanSignupDraft;
  oauth: { firstName: string; lastName: string } | null;
  entry: AccountEntry;
  onEntry: (patch: Partial<AccountEntry>) => void;
  sent: SentSignup | null;
  onCodeSent: (sent: SentSignup) => void;
  onProfileInvalid: () => void;
  /** Compte artisan créé après Google ou Apple. */
  onDone: () => void;
}) {
  // Le dirigeant qui s'est reconnu à l'étape « entreprise » n'a pas à retaper son nom.
  const manager = draft.isDirigeant ? draft.company?.managers[0] : undefined;
  const { referralCode, ...typed } = entry;
  const values = {
    ...typed,
    firstName: entry.firstName ?? (oauth?.firstName || manager?.firstName || ""),
    lastName: entry.lastName ?? (oauth?.lastName || manager?.lastName || ""),
  };
  // Parrainage (F-60) : code facultatif, revérifié par la base.
  const [referralOpen, setReferralOpen] = useState(referralCode !== "");
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const set =
    (field: "firstName" | "lastName" | "phone" | "email" | "password") => (text: string) =>
      onEntry({ [field]: text });

  async function submit() {
    const profile = signupProfile(draft);
    if (!profile.success) return onProfileInvalid();
    const parsed = oauth
      ? artisanOAuthAccountSchema.safeParse(values)
      : artisanAccountSchema.safeParse(values);
    if (!parsed.success) {
      const fields = z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[] | undefined
      >;
      return setErrors(
        Object.fromEntries(Object.entries(fields).map(([key, list]) => [key, list?.[0]])),
      );
    }
    setErrors({});
    setFailure(null);
    // Même saisie : le code est déjà parti, en demander un autre serait refusé (une minute).
    const key = JSON.stringify([profile.data, values, referralCode]);
    const alreadySent = oauth ? null : sentSignupFor(sent, key, Date.now());
    if (alreadySent) return onCodeSent(alreadySent);
    setPending(true);
    if (oauth) {
      const error = await completeArtisanOAuth(profile.data, parsed.data, referralCode || null);
      setPending(false);
      return error ? setFailure(error) : onDone();
    }
    const account = artisanAccountSchema.parse(values);
    const error = await signUpArtisan(
      profile.data,
      account,
      referralCode || null,
      sent?.password ?? null,
    );
    setPending(false);
    if (error) return setFailure(error);
    onCodeSent({ email: account.email, password: account.password, key, at: Date.now() });
  }

  return (
    <>
      <StepTitle title={oauth ? t.oauthTitle : t.title} lead={oauth ? t.oauthLead : t.lead} />
      {/* Retour de Google ou Apple : l'écran du parcours reprend selon la session (nouveau compte
          à finaliser ici, artisan existant vers son espace). */}
      {!oauth ? <OAuthButtons onSignedIn={() => undefined} /> : null}
      {failure ? <Notice tone="error">{failure}</Notice> : null}
      <FieldPair>
        <ToolField
          label={a.firstName}
          value={values.firstName}
          onChangeText={set("firstName")}
          autoComplete="given-name"
          error={errors.firstName}
          style={styles.half}
        />
        <ToolField
          label={a.lastName}
          value={values.lastName}
          onChangeText={set("lastName")}
          autoComplete="family-name"
          error={errors.lastName}
          style={styles.half}
        />
      </FieldPair>
      {!oauth ? (
        <>
          <ToolField
            label={t.email}
            value={values.email}
            onChangeText={set("email")}
            autoComplete="email"
            keyboardType="email-address"
            autoCapitalize="none"
            error={errors.email}
          />
          <ToolField
            label={a.password}
            value={values.password}
            onChangeText={set("password")}
            autoComplete="new-password"
            secureTextEntry
            hint={a.passwordHint(PASSWORD_MIN_LENGTH)}
            error={errors.password}
          />
        </>
      ) : null}
      <ToolField
        label={t.phone}
        value={values.phone}
        onChangeText={set("phone")}
        autoComplete="tel"
        keyboardType="phone-pad"
        hint={t.phoneHint}
        error={errors.phone}
      />
      {referralOpen ? (
        <ToolField
          label={t.referralLabel}
          value={referralCode}
          onChangeText={(text) => onEntry({ referralCode: text })}
          autoCapitalize="none"
          autoCorrect={false}
          hint={t.referralHint}
        />
      ) : (
        <LinkText label={t.referralToggle} onPress={() => setReferralOpen(true)} />
      )}
      <View>
        <CheckRow
          label={a.acceptTerms}
          checked={values.acceptTerms}
          onChange={(acceptTerms) => onEntry({ acceptTerms })}
        />
        {errors.acceptTerms ? <Text style={styles.error}>{errors.acceptTerms}</Text> : null}
      </View>
      <View style={styles.links}>
        <LinkText
          label={a.readTerms}
          onPress={() => WebBrowser.openBrowserAsync(siteLinks.terms)}
        />
        <LinkText
          label={a.readPrivacy}
          onPress={() => WebBrowser.openBrowserAsync(siteLinks.privacy)}
        />
      </View>
      <View>
        <CheckRow
          label={t.acceptCgv}
          checked={values.acceptCgv}
          onChange={(acceptCgv) => onEntry({ acceptCgv })}
        />
        {errors.acceptCgv ? <Text style={styles.error}>{errors.acceptCgv}</Text> : null}
      </View>
      <LinkText
        label={t.readCgv}
        onPress={() => WebBrowser.openBrowserAsync(siteLinks.cgvArtisans)}
      />
      <CheckRow
        label={a.marketing}
        checked={values.marketingOptIn}
        onChange={(marketingOptIn) => onEntry({ marketingOptIn })}
      />
      <FicheButton
        label={oauth ? t.oauthSubmit : t.submit}
        tall
        onPress={() => void submit()}
        loading={pending}
      />
    </>
  );
}

const styles = StyleSheet.create({
  half: { flex: 1 },
  links: { gap: theme.spacing(2) },
  error: {
    fontFamily: theme.font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: theme.colors.danger,
  },
});
