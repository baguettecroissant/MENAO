import { availability, parisToday } from "@menao/core";
import { router } from "expo-router";
import { Pencil } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { NeedSummaryBand } from "@/components/need-summary";
import { ActionScreen, ActionSubmit, RadioCards } from "@/components/pro/action-kit";
import { CardHeading, FicheCard, FicheTag } from "@/components/pro/fiche-kit";
import { FieldPair, ToolField } from "@/components/pro/tools-kit";
import { ArtisanAvatar } from "@/components/request-kit";
import { fr } from "@/i18n/fr";
import { formatPhone } from "@/lib/format";
import type { MatchedArtisan, NeedSummary } from "@/lib/project";
import {
  confirmPhoneCode,
  saveRequestLastName,
  sendPhoneCode,
  sendRequests,
  type RequestValues,
  type SendContext,
} from "@/lib/requests";
import { LinkText, Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const r = fr.request;
const pc = fr.request.phoneCheck;
const { colors, font, spacing } = theme;
const MESSAGE_MAX = 10_000;

/**
 * Envoi de la demande aux artisans choisis (F-11), d'après la maquette « Envoyez votre demande de
 * chantier » et comme sur le site : résumé du besoin et artisans sélectionnés en haut, message
 * facultatif, coordonnées (l'artisan rappelle), préférence de rappel. Règles vérifiées en base.
 * Écran « Nette » (lot 12, maquette « EnvoyerNette » transposée) : résumé du besoin en haut, grand
 * titre, artisans sélectionnés en liste avec photo ou initiales, message et coordonnées en cartes,
 * bouton collé en bas.
 * Premier envoi (lot 117, ADR 0501) : si la base demande de confirmer le numéro, un code part par
 * SMS et l'étape « Confirmez votre numéro » s'affiche ; le code accepté, la demande repart.
 */
export function RequestForm({
  projectId,
  context,
  summary,
}: {
  projectId: string;
  context: SendContext;
  summary: NeedSummary;
}) {
  const [values, setValues] = useState<RequestValues>({
    message: context.message,
    phone: context.phone,
    callbackMode: "des_que_possible",
    callbackFrom: "",
    callbackTo: "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof RequestValues, string>>>({});
  // Nom absent après l'inscription allégée (F-244) : demandé ici, il figure sur les devis.
  const askLastName = !context.lastName.trim();
  const [lastName, setLastName] = useState("");
  const [lastNameError, setLastNameError] = useState<string | undefined>(undefined);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Numéro à confirmer (+33…), code saisi et erreur de l'étape « Confirmez votre numéro ».
  const [verifying, setVerifying] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | undefined>(undefined);
  const set = (patch: Partial<RequestValues>) => setValues((current) => ({ ...current, ...patch }));
  // Même artisan pour deux métiers (P2-7) : compté une fois.
  const count = new Set([
    ...context.artisans.map((a) => a.id),
    ...context.lots.flatMap((lot) => lot.artisans.map((a) => a.id)),
  ]).size;

  /** Envoi ; `retried` : déjà relancé une fois après un numéro « déjà vérifié ». */
  async function send(retried = false): Promise<void> {
    const outcome = await sendRequests(
      projectId,
      context.artisans.map((a) => a.id),
      values,
      context.lots.map((lot) => ({
        projectId: lot.projectId,
        artisanIds: lot.artisans.map((a) => a.id),
      })),
    );
    if (!outcome.ok && "verifyPhone" in outcome) {
      // Numéro à confirmer : le code part par SMS, puis l'étape du code s'affiche.
      const sent = await sendPhoneCode(outcome.verifyPhone);
      if ("error" in sent) {
        setVerifying(null);
        return setFailure(sent.error);
      }
      if (sent.status === "deja_verifie" && !retried) return send(true);
      if (sent.status === "deja_verifie") {
        setVerifying(null);
        return setFailure(fr.errors.generic);
      }
      setCode("");
      setCodeError(undefined);
      // Numéro retenu par la fonction (+33…), celui que le code confirme.
      return setVerifying(sent.phone);
    }
    if (!outcome.ok) {
      setVerifying(null);
      setErrors(outcome.fieldErrors ?? {});
      if (outcome.error) setFailure(outcome.error);
      return;
    }
    router.replace({
      pathname: "/projet/[id]/envoyee",
      params: {
        id: projectId,
        names: context.names,
        // Une porte par artisan, même choisi pour deux métiers (P2-7).
        portes: [
          ...new Set(
            [...context.artisans, ...context.lots.flatMap((lot) => lot.artisans)].map(
              (a) => a.name,
            ),
          ),
        ].join("|"),
        count: String(count),
        from: outcome.callbackFrom ?? "",
        to: outcome.callbackTo ?? "",
      },
    });
  }

  async function submit() {
    setFailure(null);
    setPending(true);
    if (askLastName) {
      const error = await saveRequestLastName(lastName);
      setLastNameError(error ?? undefined);
      if (error) return setPending(false);
    }
    await send();
    setPending(false);
  }

  /** « Confirmer et envoyer » : le code accepté, la demande repart. */
  async function confirmCode() {
    if (!verifying) return;
    setFailure(null);
    setPending(true);
    const error = await confirmPhoneCode(verifying, code);
    setCodeError(error ?? undefined);
    if (!error) await send();
    setPending(false);
  }

  async function resendCode() {
    if (!verifying || pending) return;
    setFailure(null);
    const sent = await sendPhoneCode(verifying);
    if ("error" in sent) return setFailure(sent.error);
    setVerifying(sent.phone);
    setCodeError(undefined);
    toast.success(pc.resent);
  }

  const band = (
    <NeedSummaryBand
      summary={summary}
      onEdit={() => router.dismissTo({ pathname: "/projet/[id]", params: { id: projectId } })}
    />
  );

  if (verifying) {
    return (
      <ActionScreen
        band={band}
        title={pc.title}
        lead={pc.lead(formatPhone(verifying))}
        footer={
          <>
            {failure ? <Notice tone="error">{failure}</Notice> : null}
            <ActionSubmit label={pc.submit} onPress={confirmCode} loading={pending} />
          </>
        }
      >
        <FicheCard padding={4.5} gap={3}>
          <ToolField
            label={pc.code}
            value={code}
            onChangeText={(value) => {
              setCode(value);
              setCodeError(undefined);
            }}
            error={codeError}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="sms-otp"
            maxLength={7}
            autoFocus
          />
          <LinkText label={pc.resend} onPress={() => void resendCode()} />
        </FicheCard>
      </ActionScreen>
    );
  }

  return (
    <ActionScreen
      band={band}
      title={r.title(context.names)}
      lead={r.intro}
      footer={
        <>
          {failure ? <Notice tone="error">{failure}</Notice> : null}
          <ActionSubmit
            label={r.submit(count)}
            onPress={submit}
            loading={pending}
            footnote={r.deadline(count > 1)}
          />
        </>
      }
    >
      <FicheCard padding={4.5} gap={1}>
        <CardHeading
          title={count > 1 ? r.selected : r.selectedOne}
          right={
            <Pressable
              role="button"
              aria-label={r.changeSelection}
              onPress={() => router.back()}
              hitSlop={10}
              style={({ pressed }) => [styles.edit, pressed && styles.pressed]}
            >
              <Pencil size={18} color={colors["primary-strong"]} />
            </Pressable>
          }
        />
        {context.artisans.map((artisan) => (
          <SelectedArtisan key={artisan.id} artisan={artisan} tradeLabel={summary.tradeLabel} />
        ))}
        {/* Autres métiers du chantier, envoyés en même temps (ADR 0170). */}
        {context.lots.flatMap((lot) =>
          lot.artisans.map((artisan) => (
            <SelectedArtisan
              key={`${lot.projectId}:${artisan.id}`}
              artisan={artisan}
              tradeLabel={lot.trade}
            />
          )),
        )}
      </FicheCard>

      <FicheCard padding={4.5} gap={3}>
        <CardHeading title={r.messageCardTitle} />
        <Text style={styles.text}>{r.messageHint(context.names)}</Text>
        <ToolField
          label={r.messageLabel}
          value={values.message}
          onChangeText={(message) => set({ message })}
          error={errors.message}
          maxLength={MESSAGE_MAX}
          multiline
        />
        <Text style={styles.counter}>{r.messageCount(values.message.length)}</Text>
      </FicheCard>

      <FicheCard padding={4.5} gap={3}>
        <CardHeading title={r.contactTitle} />
        <Text style={styles.text}>{r.contactIntro}</Text>
        {askLastName ? (
          <ToolField
            label={r.lastName}
            hint={r.lastNameHint}
            value={lastName}
            onChangeText={setLastName}
            error={lastNameError}
            autoComplete="family-name"
            textContentType="familyName"
          />
        ) : null}
        <View style={styles.readonly}>
          <Text style={styles.label}>{r.email}</Text>
          <Text style={styles.value}>{context.email}</Text>
        </View>
        <ToolField
          label={r.phone}
          value={values.phone}
          onChangeText={(phone) => set({ phone })}
          error={errors.phone}
          autoComplete="tel"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
        />
      </FicheCard>

      <FicheCard padding={4.5} gap={3}>
        <RadioCards
          legend={r.callbackTitle}
          options={[
            { value: "des_que_possible", label: r.callbackAsap },
            { value: "plage", label: r.callbackRange },
          ]}
          value={values.callbackMode}
          onChange={(callbackMode) => set({ callbackMode })}
        />
        {values.callbackMode === "plage" ? (
          <FieldPair>
            <ToolField
              label={r.from}
              value={values.callbackFrom}
              onChangeText={(callbackFrom) => set({ callbackFrom })}
              placeholder={r.timePlaceholder}
              error={errors.callbackFrom}
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              style={styles.half}
            />
            <ToolField
              label={r.to}
              value={values.callbackTo}
              onChangeText={(callbackTo) => set({ callbackTo })}
              placeholder="18:00"
              error={errors.callbackTo}
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              style={styles.half}
            />
          </FieldPair>
        ) : null}
      </FicheCard>
    </ActionScreen>
  );
}

/**
 * Artisan sélectionné (maquette « EnvoyerNette ») : photo ronde ou initiales, nom, métier et
 * zone, disponibilité immédiate en pastille verte.
 */
function SelectedArtisan({ artisan, tradeLabel }: { artisan: MatchedArtisan; tradeLabel: string }) {
  const avail = availability({ paused: false, availableFrom: artisan.availableFrom }, parisToday());
  const zone =
    artisan.zone.mode === "rayon" && artisan.zone.radiusKm
      ? fr.results.zoneRadius(artisan.zone.radiusKm, artisan.zone.city)
      : fr.results.zoneCommunes(artisan.zone.communes);
  return (
    <View style={styles.artisan}>
      <ArtisanAvatar name={artisan.name} uri={artisan.avatarUrl} size={44} />
      <View style={styles.artisanText}>
        <Text style={styles.name} numberOfLines={2}>
          {artisan.name}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {fr.results.since(tradeLabel, artisan.experienceYears)}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {zone}
        </Text>
        {avail.kind === "immediate" ? (
          <View style={styles.tag}>
            <FicheTag dot tone="success" text={fr.results.availableNow} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  edit: { marginVertical: -spacing(1) },
  pressed: { opacity: 0.7 },
  artisan: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing(3),
    paddingVertical: spacing(3),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  artisanText: { flex: 1, minWidth: 0, gap: 2 },
  tag: { paddingTop: spacing(1) },
  name: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  meta: { fontFamily: font.regular, fontSize: 12, lineHeight: 17, color: colors.label },
  text: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  counter: {
    alignSelf: "flex-end",
    fontFamily: font.regular,
    fontSize: 12,
    color: colors["muted-foreground"],
  },
  readonly: { gap: spacing(1) },
  label: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  value: { fontFamily: font.regular, fontSize: 16, color: colors["muted-foreground"] },
  half: { flex: 1 },
});
