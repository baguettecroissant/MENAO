import {
  AMENDMENT_MAX_EXTRA_DAYS,
  AMENDMENT_MAX_LINES,
  AMENDMENT_SEND_STATEMENT,
  allowedVatRates,
  amendmentLinesFromVoice,
  amendmentTotals,
  chantierTotalTtcCents,
  formatQuantity,
  isExampleId,
  isValidAmendmentDepositPercent,
  quoteVatBp,
  type AmendmentDirection,
  type AmendmentLine,
  type AmendmentPaymentMode,
} from "@menao/core";
import { messages, type QuoteLineInput } from "@menao/validation";
import { Redirect, router, useLocalSearchParams, useNavigation } from "expo-router";
import {
  CircleX,
  FileText,
  Mic,
  Minus,
  PenLine,
  Plus,
  Save,
  Send,
  Trash2,
  Undo2,
} from "lucide-react-native";
import { useCallback, useMemo, useRef, useState } from "react";
import { Alert, Pressable, type ScrollViewInstance, StyleSheet, Text, View } from "react-native";
import { BottomSheet, SHEET_CLOSED_MS } from "@/components/bottom-sheet";
import { AMENDMENT_STATUS_TONE, AmendmentLineCard } from "@/components/pro/amendment-kit";
import {
  AmendmentDepositCard,
  AmendmentPaymentCard,
  AmendmentPaymentSummary,
  AmendmentRefundCards,
} from "@/components/pro/amendment-money";
import {
  CardHeading,
  FicheButton,
  FicheCard,
  FicheHead,
  FicheLink,
  FicheRow,
  FicheScreen,
  FicheSkeleton,
  FicheTag,
} from "@/components/pro/fiche-kit";
import { QuoteDictation } from "@/components/pro/quote-dictation";
import { SavedState } from "@/components/pro/quote-kit";
import { QuoteLineSheet } from "@/components/pro/quote-line-sheet";
import { CheckRow } from "@/components/pro/tools-kit";
import { Segmented } from "@/components/segmented";
import { fr } from "@/i18n/fr";
import {
  cancelAmendment,
  deleteAmendment,
  loadAmendmentEditor,
  saveAmendment,
  sendAmendment,
  type AmendmentEditorData,
  type AmendmentStatus,
} from "@/lib/amendments";
import { formatCents, formatDateNumeric, formatSignedCents, formatVatRate } from "@/lib/format";
import { useQuoteShelf } from "@/lib/menao-catalogue";
import { networkFailedSince } from "@/lib/network";
import { sharePdf } from "@/lib/pdf";
import { NO_SOURCES, pastQuotes, useQuoteSources } from "@/lib/quote-sources";
import { useTeamPosition } from "@/lib/team";
import { useEditorSave } from "@/lib/use-editor-save";
import { useFocusData, useLastLoaded } from "@/lib/use-focus-data";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proAmendment;
const { colors, font, radius, spacing } = theme;

/** Acompte proposé quand le devis n'en avait pas (lot 112 F2). */
const DEFAULT_DEPOSIT_PERCENT = 30;

/** Ordre des états d'un avenant : un état relu plus avancé remplace l'état local. */
const STATUS_RANK: Record<AmendmentStatus, number> = {
  brouillon: 0,
  envoye: 1,
  signe: 2,
  refuse: 2,
  annule: 2,
};

/** Ligne ouverte dans la feuille ; `index` nul : une ligne neuve. */
type Editing = { index: number | null; direction: AmendmentDirection };

/**
 * Avenant au devis signé (lot 112 F1, F-295, ADR 0488), maquette P112Avenant : dictée (mode
 * avenant), lignes en plus et en moins avec leurs pastilles, effet sur le planning, totaux et « le
 * chantier, avant et après ». Le chef d'équipe enregistre un brouillon ; seul le patron l'envoie,
 * le fait signer sur place ou l'annule (la base revérifie tout). `avenant` : avenant existant,
 * sinon un nouveau. Aucun lien d'achat (règle 10).
 */
export default function AmendmentScreen() {
  const { id, avenant } = useLocalSearchParams<{ id: string; avenant?: string }>();
  const position = useTeamPosition();
  const load = useCallback(() => loadAmendmentEditor(id, avenant ?? null), [id, avenant]);
  // Sans la copie de la dernière ouverture : un brouillon rouvert dessus réenregistrerait d'anciennes
  // lignes (F-377).
  const [loaded, reload] = useFocusData(load);
  const data = useLastLoaded(loaded);

  // Patron et chef d'équipe seulement (l'ouvrier n'a pas accès aux avenants).
  if (position === null || position === "ouvrier") return <Redirect href="/pro" />;
  if (data === undefined || position === undefined) return <FicheSkeleton title={t.title} />;
  if (data === null) {
    return (
      <FicheScreen title={t.title}>
        <Notice tone="error">{fr.proChantiers.notFound}</Notice>
      </FicheScreen>
    );
  }
  return <AmendmentEditor data={data} patron={position === "patron"} onChanged={reload} />;
}

function AmendmentEditor({
  data,
  patron,
  onChanged,
}: {
  data: AmendmentEditorData;
  patron: boolean;
  onChanged: () => Promise<void>;
}) {
  const chantierId = data.chantierId;
  const navigation = useNavigation<{
    setParams(params: { avenant: string }): void;
    isFocused(): boolean;
  }>();
  const [amendmentId, setAmendmentId] = useState(data.amendment?.id ?? null);
  /** Identifiant donné au premier envoi, lu par les suivants. */
  const saved = useRef(amendmentId);
  /** Premier envoi resté sans réponse : le brouillon existe peut-être déjà en base. */
  const unanswered = useRef(false);
  const [otherDrafts] = useState(data.otherDrafts);
  const [localStatus, setStatus] = useState<AmendmentStatus>(data.amendment?.status ?? "brouillon");
  const [localNumber, setNumber] = useState(data.amendment?.number ?? null);
  const [lines, setLines] = useState<AmendmentLine[]>(data.amendment?.lines ?? []);
  const [extraDays, setExtraDays] = useState(data.amendment?.extraDays ?? 0);
  const [transcript, setTranscript] = useState(data.amendment?.transcript ?? null);
  const [language, setLanguage] = useState(data.amendment?.transcriptLanguage ?? null);
  /** Texte en cours dans la feuille de la dictée, gardé si elle se ferme avant « Appliquer ». */
  const [spoken, setSpoken] = useState("");
  const [busy, setBusy] = useState<"send" | "onsite" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [dictating, setDictating] = useState(false);
  const [takingBack, setTakingBack] = useState(false);
  const [pdfFailed, setPdfFailed] = useState(false);
  // Paiement de l'avenant (lot 112 F2) : ajouté au solde par défaut, ou acompte à la signature.
  const [paymentMode, setPaymentMode] = useState<AmendmentPaymentMode>(
    data.amendment?.paymentMode ?? "solde",
  );
  const [percentText, setPercentText] = useState(
    String(data.amendment?.depositPercent ?? data.quote.depositPercent ?? DEFAULT_DEPOSIT_PERCENT),
  );
  const [percentError, setPercentError] = useState<string | null>(null);
  const percent = Number(percentText);

  // Articles déjà chiffrés, proposés pendant la frappe comme dans le devis (F-377).
  const [loaded, reloadSources] = useQuoteSources(!isExampleId(chantierId));
  const sources = loaded ?? NO_SOURCES;
  const past = useMemo(() => pastQuotes(sources, chantierId), [sources, chantierId]);
  const menao = useQuoteShelf(sources.menao, reloadSources);

  // Avenant relu (retour d'une signature, annulation ailleurs) : l'état le plus avancé l'emporte.
  const remote = data.amendment && data.amendment.id === amendmentId ? data.amendment : null;
  const status =
    remote && STATUS_RANK[remote.status] > STATUS_RANK[localStatus] ? remote.status : localStatus;
  const number = remote?.number ?? localNumber;

  const draft = status === "brouillon";
  const rates = allowedVatRates(data.assujettiTva);
  const defaultVat = quoteVatBp(data.quote.lines, rates, null);
  // Calculs de @menao/core (règle 4) ; la base recalcule à l'enregistrement et fait foi.
  const totals = amendmentTotals(lines);
  const after = chantierTotalTtcCents(data.beforeTtcCents, [totals.totalTtcCents]);
  const full = lines.length >= AMENDMENT_MAX_LINES;

  // Le brouillon s'enregistre tout seul, comme le devis (F-377).
  const content = JSON.stringify([
    lines,
    extraDays,
    transcript,
    language,
    paymentMode,
    percentText,
  ]);
  // « J'ai vérifié cet avenant » (F-504) : la case vaut pour ce qui est à l'écran ; un changement
  // ensuite la décoche.
  const [verifiedContent, setVerifiedContent] = useState<string | null>(null);
  const verified = verifiedContent === content;
  const [verifyAsked, setVerifyAsked] = useState(false);
  const scroll = useRef<ScrollViewInstance | null>(null);
  const { dirty, saving, failed, persist, abandon, resume } = useEditorSave({
    content,
    save: store,
    paused: !draft || busy !== null,
    leaveText: t.leaveText,
  });

  function change(next: AmendmentLine[]) {
    setLines(next.slice(0, AMENDMENT_MAX_LINES));
    setError(null);
  }

  async function store(): Promise<boolean> {
    // Un avenant qui ne fait pas monter le total n'a jamais d'acompte (la base le revérifie).
    const withDeposit = paymentMode === "acompte" && totals.totalTtcCents > 0;
    const startedAt = Date.now();
    const result = await saveAmendment({
      id: saved.current,
      ...(unanswered.current ? { otherDrafts } : {}),
      chantierId,
      lines,
      extraDays,
      transcript,
      language,
      // Pourcentage en cours de saisie (invalide) : paiement laissé tel quel.
      ...(!withDeposit
        ? { paymentMode: "solde" as const }
        : isValidAmendmentDepositPercent(percent)
          ? { paymentMode: "acompte" as const, depositPercent: percent }
          : {}),
    });
    if ("error" in result) {
      setError(result.error);
      unanswered.current ||= !saved.current && networkFailedSince(startedAt);
      return false;
    }
    setError(null);
    if (!saved.current) {
      saved.current = result.id;
      setAmendmentId(result.id);
      // L'écran relit désormais cet avenant : signature sur place, retour au premier plan.
      navigation.setParams({ avenant: result.id });
    }
    return true;
  }

  /** Brouillon enregistré puis envoyé (patron) ; ensuite, signature sur place si demandée. */
  async function send(onsite: boolean) {
    if (lines.length === 0) {
      setError(t.noLines);
      return;
    }
    if (
      paymentMode === "acompte" &&
      totals.totalTtcCents > 0 &&
      !isValidAmendmentDepositPercent(percent)
    ) {
      setPercentError(t.depositInvalid);
      return;
    }
    setBusy(onsite ? "onsite" : "send");
    const id = (await persist(dirty)) ? saved.current : null;
    if (!id) {
      setBusy(null);
      return;
    }
    const sent = await sendAmendment(id);
    setBusy(null);
    if ("error" in sent) {
      setError(sent.error);
      return;
    }
    setStatus("envoye");
    setNumber(sent.number);
    toast.success(t.sent(sent.number));
    void onChanged();
    // Écran quitté pendant l'envoi : la signature ne s'ouvre pas par-dessus un autre.
    if (onsite && navigation.isFocused()) openOnsite(id);
  }

  function openOnsite(id: string) {
    router.push({
      pathname: "/pro-chantier/[id]/avenant/sur-place",
      params: { id: chantierId, avenant: id },
    });
  }

  function confirmSend(onsite: boolean) {
    if (lines.length === 0) {
      setError(t.noLines);
      return;
    }
    // La case est en bas de l'avenant : l'écran y mène.
    if (!verified) {
      setVerifyAsked(true);
      scroll.current?.scrollToEnd({ animated: true });
      return;
    }
    Alert.alert(onsite ? t.onsiteTitle : t.sendTitle, onsite ? t.onsiteText : t.sendText, [
      { text: t.confirmKeep, style: "cancel" },
      { text: onsite ? t.onsite : t.send, onPress: () => void send(onsite) },
    ]);
  }

  /** Supprime le brouillon, une fois l'enregistrement en route terminé. */
  async function remove() {
    await abandon();
    const failure = saved.current ? await deleteAmendment(saved.current) : null;
    if (failure) {
      resume();
      setError(failure);
      return;
    }
    if (saved.current) toast.success(t.deleted);
    router.back();
  }

  function confirmDelete() {
    if (!amendmentId) return void remove();
    Alert.alert(t.deleteTitle, undefined, [
      { text: t.confirmKeep, style: "cancel" },
      {
        text: t.deleteConfirm,
        style: "destructive",
        onPress: () => void remove(),
      },
    ]);
  }

  function confirmCancel() {
    if (!amendmentId) return;
    Alert.alert(t.cancelTitle, t.cancelText, [
      { text: t.confirmKeep, style: "cancel" },
      {
        text: t.cancelConfirm,
        style: "destructive",
        onPress: () =>
          void cancelAmendment(amendmentId).then((failed) => {
            if (failed) return setError(failed);
            setStatus("annule");
            toast.success(t.cancelled);
            void onChanged();
          }),
      },
    ]);
  }

  /** Ligne validée ; `next` : « Ligne suivante », la feuille reste ouverte dans le même sens. */
  function submitLine(input: QuoteLineInput, next: boolean) {
    if (!editing) return;
    const previous = editing.index === null ? null : lines[editing.index];
    const line: AmendmentLine = {
      direction: editing.direction,
      type: input.type,
      designation: input.designation,
      description: input.description || null,
      quantityMilli: input.quantityMilli,
      unit: input.unit,
      unitPriceHtCents: input.unitPriceHtCents,
      vatRateBp: input.vatRateBp,
      quoteLineId: previous?.quoteLineId ?? null,
    };
    change(
      editing.index === null
        ? [...lines, line]
        : lines.map((l, i) => (i === editing.index ? line : l)),
    );
    if (!next || lines.length + 1 >= AMENDMENT_MAX_LINES) setEditing(null);
  }

  /** Suppression sans question, « Annuler » la remet à sa place (F-377). */
  function removeLine(index: number) {
    const line = lines[index];
    if (!line) return;
    change(lines.filter((_, i) => i !== index));
    const undo = () =>
      toast.undo(fr.proQuote.removed(line.designation), fr.proQuote.undo, () =>
        setLines((current) => [...current.slice(0, index), line, ...current.slice(index)]),
      );
    // Depuis la feuille, la confirmation attend qu'elle soit redescendue.
    setTimeout(undo, editing ? SHEET_CLOSED_MS : 0);
    setEditing(null);
  }

  /** Ligne d'avenant → ligne de la feuille (ni partie, ni option, ni unité libre). */
  function editedLine(): QuoteLineInput | null {
    const line = editing?.index == null ? null : lines[editing.index];
    return line
      ? {
          type: line.type,
          designation: line.designation,
          description: line.description ?? "",
          quantityMilli: line.quantityMilli,
          unit: line.unit,
          unitPriceHtCents: line.unitPriceHtCents,
          vatRateBp: line.vatRateBp,
        }
      : null;
  }

  const quoteDate = data.quote.signedAt ? formatDateNumeric(data.quote.signedAt) : null;
  const meta = data.quote.numero ? t.quoteRef(data.quote.numero, quoteDate) : null;

  // Envoi et signature : réservés au patron. Le brouillon du chef d'équipe lui est gardé.
  const footer = !patron ? undefined : draft ? (
    <View style={styles.footer}>
      <FicheButton
        label={t.onsite}
        icon={PenLine}
        variant="secondary"
        grow
        tall
        loading={busy === "onsite"}
        disabled={busy !== null}
        onPress={() => confirmSend(true)}
      />
      <FicheButton
        label={t.send}
        icon={Send}
        grow
        tall
        loading={busy === "send"}
        disabled={busy !== null}
        onPress={() => confirmSend(false)}
      />
    </View>
  ) : status === "envoye" && amendmentId ? (
    <FicheButton label={t.onsite} icon={PenLine} tall onPress={() => openOnsite(amendmentId)} />
  ) : undefined;

  const saveState = !draft ? null : failed ? (
    <Pressable
      role="button"
      hitSlop={12}
      disabled={saving}
      onPress={() => void persist()}
      style={styles.save}
    >
      <Save size={16} color={colors["primary-strong"]} />
      <Text style={styles.saveText}>{t.save}</Text>
    </Pressable>
  ) : saving || dirty ? (
    <Text style={styles.saving}>{fr.proQuote.elite.autosaving}</Text>
  ) : amendmentId ? (
    <SavedState />
  ) : null;

  return (
    <FicheScreen
      title={t.title}
      right={saveState}
      footer={footer}
      onRefresh={onChanged}
      scrollRef={scroll}
    >
      <FicheHead
        tags={
          <FicheTag text={t.status[status] ?? status} tone={AMENDMENT_STATUS_TONE[status]} dot />
        }
        title={number ? t.number(number) : t.newTitle}
        meta={meta}
      />
      {status === "brouillon" || status === "envoye" ? (
        <Notice tone="info">{t.notSigned}</Notice>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      {draft ? (
        <FicheCard padding={4} gap={2.5}>
          {transcript ? <Text style={styles.transcript}>« {transcript} »</Text> : null}
          <FicheButton
            label={transcript ? t.redictate : t.dictate}
            icon={Mic}
            variant="secondary"
            onPress={() => setDictating(true)}
          />
        </FicheCard>
      ) : null}

      <FicheCard padding={4} gap={3}>
        <CardHeading title={t.linesTitle} size={17} />
        {lines.map((line, index) => (
          <View key={`${index}-${line.designation}`} style={index > 0 && styles.separator}>
            <AmendmentLineCard
              line={line}
              onEdit={draft ? () => setEditing({ index, direction: line.direction }) : undefined}
              onDelete={draft ? () => removeLine(index) : undefined}
            />
          </View>
        ))}
        {draft ? (
          full ? (
            <Text style={styles.small}>{t.tooManyLines}</Text>
          ) : (
            <View style={styles.adds}>
              <FicheLink
                icon={Plus}
                label={t.addPlus}
                onPress={() => setEditing({ index: null, direction: "plus" })}
              />
              <FicheLink
                icon={Minus}
                label={t.addMoins}
                onPress={() => setEditing({ index: null, direction: "moins" })}
              />
              {data.quote.lines.length > 0 ? (
                <FicheLink icon={Undo2} label={t.takeBack} onPress={() => setTakingBack(true)} />
              ) : null}
            </View>
          )
        ) : null}
      </FicheCard>

      <FicheCard padding={4} gap={2}>
        <View style={styles.planning}>
          <View style={styles.grow}>
            <Text style={styles.label}>{t.planning}</Text>
            <Text style={styles.value}>{t.days(extraDays)}</Text>
          </View>
          {draft ? (
            <View style={styles.stepper}>
              <StepButton
                icon={Minus}
                label={t.lessDay}
                disabled={extraDays <= -AMENDMENT_MAX_EXTRA_DAYS}
                onPress={() => setExtraDays(extraDays - 1)}
              />
              <StepButton
                icon={Plus}
                label={t.moreDay}
                disabled={extraDays >= AMENDMENT_MAX_EXTRA_DAYS}
                onPress={() => setExtraDays(extraDays + 1)}
              />
            </View>
          ) : null}
        </View>
      </FicheCard>

      <FicheCard padding={5} gap={2}>
        <CardHeading title={fr.proQuote.totalsTitle} size={17} />
        <FicheRow label={t.plusHt} value={formatCents(totals.plusHtCents)} />
        <FicheRow label={t.moinsHt} value={formatCents(totals.moinsHtCents)} />
        <FicheRow label={t.totalHt} value={formatSignedCents(totals.totalHtCents)} />
        {totals.vat.map((v) => (
          <FicheRow
            key={v.rateBp}
            label={t.vat(formatVatRate(v.rateBp))}
            value={formatSignedCents(v.tvaCents)}
          />
        ))}
        <View style={styles.totalLine}>
          <Text style={styles.totalLabel}>{t.totalTtc}</Text>
          <Text style={[styles.totalValue, totals.totalTtcCents < 0 && styles.negative]}>
            {formatSignedCents(totals.totalTtcCents)}
          </Text>
        </View>
      </FicheCard>

      {draft ? (
        <AmendmentPaymentCard
          totalTtcCents={totals.totalTtcCents}
          mode={paymentMode}
          percentText={percentText}
          proposed={
            data.quote.depositPercent !== null && percentText === String(data.quote.depositPercent)
          }
          error={percentError}
          onMode={(mode) => {
            setPaymentMode(mode);
            setPercentError(null);
          }}
          onPercent={(text) => {
            setPercentText(text);
            setPercentError(null);
          }}
        />
      ) : null}

      {/* Avenant envoyé, ou signé sans carte d'acompte : paiement en lecture seule (F-297). */}
      {!draft && !(patron && status === "signe" && amendmentId && data.state?.deposit) ? (
        <AmendmentPaymentSummary
          totalTtcCents={totals.totalTtcCents}
          mode={paymentMode}
          depositPercent={Number(percentText) || 0}
        />
      ) : null}

      {/* Avenant signé (lot 112 F2) : acompte demandé, trop-perçu et remboursement. */}
      {patron && status === "signe" && amendmentId && data.state?.deposit ? (
        <AmendmentDepositCard
          state={data.state}
          deposit={data.state.deposit}
          number={number}
          chantierId={chantierId}
          amendmentId={amendmentId}
          clientName={data.clientName}
          onsiteUntil={data.onsiteUntil}
          patron={patron}
          onChanged={() => void onChanged()}
        />
      ) : null}
      {patron && status === "signe" && data.state?.refund ? (
        <AmendmentRefundCards
          state={data.state}
          number={number}
          totalTtcCents={totals.totalTtcCents}
          clientName={data.clientName}
          patron={patron}
          onChanged={() => void onChanged()}
        />
      ) : null}

      {/* Le chantier, avant et après : montants du contrat, réservés au patron. */}
      {patron ? (
        <FicheCard padding={4} gap={2}>
          <CardHeading title={t.contractTitle} size={17} />
          <FicheRow
            label={
              data.beforeTtcCents === data.quote.totalTtcCents ? t.quote : t.quoteAndAmendments
            }
            value={formatCents(data.beforeTtcCents)}
          />
          <FicheRow label={t.amendment} value={formatSignedCents(totals.totalTtcCents)} />
          <FicheRow label={t.planning} value={t.days(extraDays)} />
          <FicheRow
            label={t.payment}
            value={
              totals.totalTtcCents > 0 && paymentMode === "acompte" && Number(percentText) > 0
                ? t.paymentDeposit(Number(percentText))
                : t.paymentValue
            }
          />
          <View style={styles.totalLine}>
            <Text style={styles.totalLabel}>{t.newTotal}</Text>
            <Text style={styles.totalValue}>{formatCents(after)}</Text>
          </View>
        </FicheCard>
      ) : null}

      {/* Article 12.3 du contrat : cochée à chaque envoi, jamais d'avance (F-504). */}
      {patron && draft && lines.length > 0 ? (
        <FicheCard padding={4}>
          <CheckRow
            label={AMENDMENT_SEND_STATEMENT}
            checked={verified}
            onChange={(on) => setVerifiedContent(on ? content : null)}
            error={verifyAsked && !verified ? messages.amendmentNotVerified : undefined}
          />
        </FicheCard>
      ) : null}

      {amendmentId && !dirty ? (
        <FicheLink
          icon={FileText}
          label={t.readPdf}
          onPress={async () => {
            setPdfFailed(false);
            setPdfFailed(
              !(await sharePdf({ amendmentId }, number ? `avenant-${number}` : "avenant")),
            );
          }}
        />
      ) : null}
      {pdfFailed ? <Notice tone="error">{fr.pdf.failed}</Notice> : null}
      {draft ? (
        <FicheLink icon={Trash2} tone="danger" label={t.deleteDraft} onPress={confirmDelete} />
      ) : null}
      {patron && status === "envoye" ? (
        <FicheLink icon={CircleX} tone="danger" label={t.cancel} onPress={confirmCancel} />
      ) : null}

      <QuoteLineSheet
        kind="amendment"
        target={
          editing ? { key: `ligne-${editing.index ?? "neuve"}`, initial: editedLine() } : null
        }
        onClose={() => setEditing(null)}
        rates={rates}
        defaultVat={defaultVat}
        works={sources.works}
        past={past}
        menao={menao}
        header={
          <Segmented
            label={t.linesTitle}
            options={[
              { value: "plus" as const, label: t.plus },
              { value: "moins" as const, label: t.moins },
            ]}
            value={editing?.direction ?? "plus"}
            onChange={(direction) => setEditing(editing ? { ...editing, direction } : null)}
          />
        }
        onSubmit={(line, _cost, next) => submitLine(line, next)}
        onDelete={
          editing?.index == null
            ? undefined
            : () => (editing.index === null ? undefined : removeLine(editing.index))
        }
      />

      {/* Dictée de l'avenant : lignes du devis signé envoyées, résultat converti par le cœur. */}
      <BottomSheet
        visible={dictating}
        onClose={() => setDictating(false)}
        title={t.dictationTitle}
        closeLabel={t.dictationClose}
      >
        <QuoteDictation
          mode="avenant"
          chantierId={chantierId}
          defaultVatBp={defaultVat}
          existing={data.quote.lines}
          transcript={spoken}
          onTranscript={setSpoken}
          onLines={(voice, removes, said) => {
            change([...lines, ...amendmentLinesFromVoice(data.quote.lines, voice, removes)]);
            setTranscript(said.transcript.trim() || null);
            setLanguage(said.language);
            setSpoken("");
            setDictating(false);
          }}
        />
      </BottomSheet>

      {/* Reprendre une ligne du devis signé : moins-value complète, à ajuster ensuite. */}
      <BottomSheet
        visible={takingBack}
        onClose={() => setTakingBack(false)}
        title={t.takeBackTitle}
        closeLabel={t.takeBackClose}
      >
        {data.quote.lines.map((line, index) => (
          <Pressable
            key={line.id}
            role="button"
            onPress={() => {
              change([...lines, ...amendmentLinesFromVoice(data.quote.lines, [], [index])]);
              setTakingBack(false);
            }}
            style={({ pressed }) => [
              styles.pick,
              index > 0 && styles.separator,
              pressed && styles.pressed,
            ]}
          >
            {/* Sans `flex` : le bouton est une colonne sans hauteur, le texte y disparaissait. */}
            <View>
              <Text style={styles.pickTitle}>{line.designation}</Text>
              <Text style={styles.small}>
                {fr.proQuote.lineAmount(
                  `${formatQuantity(line.quantityMilli)} ${
                    (fr.proQuote.unitsShort as Record<string, string>)[line.unit] ?? line.unit
                  }`,
                  formatCents(line.unitPriceHtCents),
                )}
              </Text>
            </View>
          </Pressable>
        ))}
      </BottomSheet>
    </FicheScreen>
  );
}

function StepButton({
  icon: Icon,
  label,
  disabled,
  onPress,
}: {
  icon: typeof Plus;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="button"
      aria-label={label}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.step, disabled && styles.off, pressed && styles.pressed]}
    >
      <Icon size={18} color={colors.foreground} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  separator: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing(3) },
  adds: { gap: spacing(2), paddingTop: spacing(1) },
  transcript: {
    fontFamily: font.regular,
    fontStyle: "italic",
    fontSize: 14,
    lineHeight: 20,
    color: colors.label,
  },
  planning: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  label: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  value: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  stepper: { flexDirection: "row", gap: spacing(2) },
  step: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  off: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
  totalLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    paddingTop: spacing(2),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  totalLabel: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  totalValue: {
    fontFamily: font.display,
    fontSize: 22,
    letterSpacing: -0.5,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  negative: { color: colors.danger },
  small: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  footer: { flexDirection: "row", gap: spacing(3) },
  save: { flexDirection: "row", alignItems: "center", gap: spacing(1.5) },
  saveText: { fontFamily: font.semibold, fontSize: 13, color: colors["primary-strong"] },
  saving: { fontFamily: font.medium, fontSize: 13, color: colors["muted-foreground"] },
  pick: { paddingVertical: spacing(3) },
  pickTitle: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
});
