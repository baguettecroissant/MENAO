import {
  EINVOICE_REFUSAL_REASONS,
  EXPENSE_CATEGORIES,
  EXPENSE_KINDS,
  EXPENSE_LIMITS,
  expenseFormOrigin,
  expensePrefillValues,
  keepTypedValues,
  parisToday,
  parseEuros,
  profitClientName,
  proposeExpenseChantier,
  shortChantierTitle,
  type EInvoiceRefusalReason,
  type ExpenseChantierOption,
  type ExpenseChantierProposal,
  type ExpenseLinePrefill,
  type ExpensePrefill,
  type ExpenseReadingWarning,
} from "@menao/core";
import { expenseFormSchema } from "@menao/validation";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import {
  Camera,
  Check,
  FileCode,
  FileText,
  ImageIcon,
  ListPlus,
  PenLine,
  Sparkles,
  X,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { AiProgress } from "@/components/ai-progress";
import { RealObject } from "@/components/real-object";
import { refuseEInvoice } from "@/lib/expense-inbox";
import { formatCentsMinus, formatDay, formatDayMonthAbbr } from "@/lib/format";
import {
  depositPhoto,
  discardDeposit,
  pickDocumentFile,
  pickPhotos,
  type PickedPhoto,
} from "@/lib/photos";
import { readExpense, saveExpense } from "@/lib/pro-expenses";
import { Notice, Tappable, toast } from "@/ui";
import { theme } from "@/ui/theme";
import { ExpenseLines } from "./expense-parts";
import { CardHeading, FicheButton, FicheCard, FicheScreen, FicheTag } from "./fiche-kit";
import { Fold, FoldGroup } from "./fold";
import { DateField, FieldPair, SelectField, SwitchCard, ToolField } from "./tools-kit";

const t = fr.proExpenses;
const f = t.form;
const r = t.received;
const { colors, font, radius, spacing } = theme;
/** Les pièces peuvent être anciennes : le calendrier remonte loin. */
const MIN_DATE = "2000-01-01";

/** Valeurs du formulaire, en texte (montants « 435,00 »), comme sur le site. */
export type ExpenseFormValues = {
  title: string;
  supplierName: string;
  reference: string;
  kind: string;
  category: string;
  issuedOn: string;
  dueOn: string;
  paidOn: string;
  paid: boolean;
  chantierId: string;
  totalHt: string;
  totalTva: string;
  notes: string;
};

type Reading =
  | { step: "reading" }
  | { step: "done"; filled: boolean; warnings: ExpenseReadingWarning[] }
  | { step: "failed" };

/**
 * Champs lus par read-expense → valeurs du formulaire (`expensePrefillValues`, @menao/core), comme
 * sur le site ; un ticket réglé coche « Déjà payée » (F-269).
 */
function readValues(fields: ExpensePrefill): Partial<ExpenseFormValues> {
  const { paid, ...prefill } = expensePrefillValues(fields);
  return { ...prefill, ...(paid && { paid: true }) };
}

/**
 * Formulaire d'une dépense (F-62), comme sur le site : la pièce d'abord (appareil photo,
 * photothèque ou PDF), déposée et lue par l'IA pour pré-remplir les champs, que l'artisan vérifie ;
 * puis le chantier et le paiement. La pièce est rangée à l'enregistrement. Refonte « Nette »
 * (lot 8, maquette « DepenseApp ») : bandeau bleu clair de la pièce lue, champs arrondis deux par
 * deux, listes de choix dans une feuille, carte « Déjà payée » et bouton fixé en bas.
 */
export function ExpenseFormView({
  title,
  expenseId,
  initial,
  initialLines,
  hasDocument,
  chantiers,
  takePhoto = false,
  byHand = false,
  pieceId = null,
  documentUrl = null,
  initialProposal = null,
  received = null,
  initialRefusing = false,
}: {
  /** Titre de la barre du haut (« Nouvelle dépense », « Modifier la dépense »). */
  title: string;
  expenseId: string | null;
  initial: ExpenseFormValues;
  initialLines: ExpenseLinePrefill[];
  hasDocument: boolean;
  chantiers: ExpenseChantierOption[];
  /** « Photo du ticket » (rubrique Argent) : l'appareil photo s'ouvre dès l'arrivée. */
  takePhoto?: boolean;
  /** « Saisir » de la liste des dépenses : les champs tout de suite, sans passer par la photo. */
  byHand?: boolean;
  /**
   * Pièce « À vérifier » ouverte pour être corrigée (F-302, ADR 0495) : déjà lue et rangée,
   * l'enregistrement la valide (elle devient cette dépense).
   */
  pieceId?: string | null;
  /** Photo de cette pièce (URL signée), montrée au-dessus des champs. */
  documentUrl?: string | null;
  /** Chantier proposé d'après ce qui est écrit sur cette pièce, à confirmer comme après une lecture. */
  initialProposal?: ExpenseChantierProposal | null;
  /**
   * Facture électronique reçue par la plateforme agréée (lot 119, F-312, ADR 0503), comme sur le
   * site : fournisseur, numéro, date, type, montants et lignes verrouillés ; `originalUrl` : le
   * fichier reçu.
   */
  received?: { originalUrl: string | null } | null;
  /** Pièce ouverte depuis « Refuser la facture » de la liste : le refus est déjà déplié. */
  initialRefusing?: boolean;
}) {
  const locked = received !== null;
  const [values, setValues] = useState(initial);
  const [lines, setLines] = useState(initialLines);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [reading, setReading] = useState<Reading | null>(null);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // La photo d'abord (F-455) : les champs n'arrivent qu'avec une pièce, ou à la demande.
  const [manual, setManual] = useState(byHand);
  // Chantier proposé d'après la pièce (F-301) : jamais choisi tout seul, l'artisan confirme. Une
  // fois proposé, le choix du chantier reste en haut, à la place de la carte.
  const [proposal, setProposal] = useState<ExpenseChantierProposal | null>(initialProposal);
  const [chantierOnTop, setChantierOnTop] = useState<"closed" | "open" | null>(null);
  // Pièce déposée dès qu'elle est choisie, pour sa lecture, puis réutilisée à l'enregistrement ;
  // retirée si elle est remplacée ou si l'écran est quitté sans enregistrer.
  const deposit = useRef<{ photo: PickedPhoto; path: Promise<string | null> } | null>(null);
  const saved = useRef(false);
  // Ce que l'artisan n'a pas écrit (F-491) : une lecture ne remplace rien d'autre.
  const auto = useRef<Partial<ExpenseFormValues>>(expenseId || pieceId ? {} : initial);

  useEffect(
    () => () => {
      if (saved.current) return;
      void deposit.current?.path.then((path) => (path ? discardDeposit(path) : undefined));
    },
    [],
  );

  // Une seule fois à l'ouverture : l'artisan peut ensuite changer de pièce comme d'habitude.
  const photoAsked = useRef(false);
  useEffect(() => {
    if (!takePhoto || photoAsked.current) return;
    photoAsked.current = true;
    void pick("camera");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [takePhoto]);

  const set = <K extends keyof ExpenseFormValues>(name: K, value: ExpenseFormValues[K]) =>
    setValues((current) => ({ ...current, [name]: value }));

  async function pick(source: "camera" | "library" | "file") {
    setFailure(null);
    const picked = source === "file" ? await pickDocumentFile() : await pickPhotos(source, 1);
    if ("error" in picked) return setFailure(picked.error);
    const chosen = picked.photos[0];
    if (!chosen) return;
    setPhoto(chosen);
    setProposal(null);
    setChantierOnTop(null);
    const previous = deposit.current;
    const path = depositPhoto("expense_document", chosen).then((result) =>
      "path" in result ? result.path : null,
    );
    deposit.current = { photo: chosen, path };
    void previous?.path.then((old) => (old ? discardDeposit(old) : undefined));
    setReading({ step: "reading" });
    const deposited = await path;
    if (deposit.current?.photo !== chosen) return;
    if (!deposited) {
      setReading(null);
      setPhoto(null);
      deposit.current = null;
      return setFailure(f.document.failed);
    }
    // Réseau coupé pendant la lecture : la pièce est déposée, l'artisan remplit les champs.
    const result = await readExpense(deposited).catch(() => ({ status: "unavailable" as const }));
    if (deposit.current?.photo !== chosen) return;
    if (result.status !== "ok") return setReading({ step: "failed" });
    const filled = Object.keys(result.fields).length > 1 || result.lines.length > 0;
    const read = readValues(result.fields);
    const before = auto.current;
    auto.current = { ...before, ...read };
    setValues((current) => ({ ...current, ...keepTypedValues(current, read, before) }));
    if (filled && initialLines.length === 0) setLines(result.lines);
    setProposal(proposeExpenseChantier(result.chantierHint, chantiers));
    setReading({ step: "done", filled, warnings: result.warnings });
  }

  function removePhoto() {
    void deposit.current?.path.then((path) => (path ? discardDeposit(path) : undefined));
    deposit.current = null;
    setPhoto(null);
    setProposal(null);
    setChantierOnTop(null);
    setReading(null);
  }

  async function save() {
    setFailure(null);
    const paidOn = values.paid ? values.paidOn || parisToday() : "";
    const { paid: _paid, ...fields } = values;
    // Facture électronique : type et montants (avoir compris) repris de la base à l'enregistrement,
    // remplacés ici pour le seul contrôle du reste.
    const checked = locked ? { ...fields, kind: "facture", totalHt: "0", totalTva: "0" } : fields;
    const parsed = expenseFormSchema.safeParse({ ...checked, paidOn });
    if (!parsed.success) {
      const fieldErrors = z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[] | undefined
      >;
      setErrors(Object.fromEntries(Object.entries(fieldErrors).map(([k, v]) => [k, v?.[0]])));
      return;
    }
    setErrors({});
    setSaving(true);
    const documentPath = deposit.current ? await deposit.current.path : null;
    const result = await saveExpense(
      expenseId,
      parsed.data,
      lines.slice(0, EXPENSE_LIMITS.maxLines),
      documentPath,
      // Pièce lue par l'IA (F-269) : origine enregistrée, jamais rétrogradée à la modification.
      expenseFormOrigin(reading?.step === "done" && reading.filled),
      pieceId,
    );
    setSaving(false);
    if (!result) return setFailure(f.error);
    saved.current = true;
    if (result.documentFailed) toast.error(f.documentFailed);
    router.replace(`/pro-depense/${result.id}`);
  }

  // Avoir d'une facture électronique (montants verrouillés) : « -48,00 » lu avec son signe.
  const amount = (input: string) => {
    if (!locked || !input.trim().startsWith("-")) return parseEuros(input);
    const cents = parseEuros(input.trim().slice(1));
    return cents === null ? null : -cents;
  };
  const ht = amount(values.totalHt);
  const tva = amount(values.totalTva);
  const ttc = ht !== null && tva !== null ? ht + tva : null;

  const filling =
    photo !== null || manual || locked || expenseId !== null || pieceId !== null || hasDocument;
  // Ce que la ligne « Plus de détails » contient déjà, sans l'ouvrir.
  const more = [
    values.reference.trim() && f.more.reference(values.reference.trim()),
    values.dueOn && f.more.due(formatDayMonthAbbr(values.dueOn)),
    values.kind !== "facture" && t.kinds[values.kind as keyof typeof t.kinds],
    values.notes.trim() && f.more.note,
  ]
    .filter(Boolean)
    .join(" · ");

  const busy = reading?.step === "reading";
  const read = reading?.step === "done" && reading.filled;
  const chantierOptions = [
    { value: "", label: f.fields.chantierNone },
    ...chantiers.map((c) => ({ value: c.id, label: c.label })),
  ];
  const categoryOptions = [
    { value: "", label: f.fields.categoryNone },
    ...EXPENSE_CATEGORIES.map((c) => ({ value: c as string, label: t.categories[c] })),
  ];
  const kindOptions = EXPENSE_KINDS.map((k) => ({ value: k as string, label: t.kinds[k] }));
  // La carte disparaît dès que le chantier proposé est celui du formulaire.
  const proposed =
    proposal && proposal.chantierId !== values.chantierId
      ? (chantiers.find((c) => c.id === proposal.chantierId) ?? null)
      : null;
  const chantierField = (initiallyOpen: boolean) => (
    <SelectField
      label={f.fields.chantier}
      value={values.chantierId}
      options={chantierOptions}
      onChange={(value) => set("chantierId", value)}
      hint={f.fields.chantierHint}
      error={errors.chantierId}
      initiallyOpen={initiallyOpen}
    />
  );

  const pickers = (
    <>
      <FicheButton
        label={f.document.camera}
        // Champs affichés : le bouton bleu de l'écran est « Enregistrer la dépense ».
        variant={filling ? "secondary" : "primary"}
        icon={Camera}
        onPress={() => void pick("camera")}
      />
      <FicheButton
        label={f.document.library}
        variant="secondary"
        icon={ImageIcon}
        onPress={() => void pick("library")}
      />
      <FicheButton
        label={f.document.file}
        variant="secondary"
        icon={FileText}
        onPress={() => void pick("file")}
      />
    </>
  );

  if (!filling) {
    return (
      <FicheScreen title={title}>
        {failure ? <Notice tone="error">{failure}</Notice> : null}
        <FicheCard padding={5} gap={3}>
          <View style={styles.first}>
            <RealObject name="recu" width={92} height={92} />
            <Text style={styles.firstText}>{f.document.lead}</Text>
          </View>
          {pickers}
        </FicheCard>
        <FicheButton
          label={f.document.manual}
          variant="secondary"
          icon={PenLine}
          onPress={() => setManual(true)}
        />
      </FicheScreen>
    );
  }

  return (
    <FicheScreen
      title={title}
      footer={
        <>
          {failure ? <Notice tone="error">{failure}</Notice> : null}
          <FicheButton
            label={f.save}
            tall
            loading={saving}
            disabled={busy}
            onPress={() => void save()}
          />
        </>
      }
    >
      {photo ? (
        <View style={styles.read}>
          <View style={styles.readHead}>
            <View style={styles.thumb}>
              {photo.pdf ? (
                <FileText size={22} color={colors["muted-foreground"]} />
              ) : (
                <Image
                  source={{ uri: photo.uri }}
                  style={styles.thumbImage}
                  accessibilityLabel={f.document.chosen}
                />
              )}
            </View>
            <View style={styles.readText}>
              <Text style={styles.readTitle}>
                {busy
                  ? f.document.reading
                  : read
                    ? photo.pdf
                      ? f.document.readFile
                      : f.document.readTicket
                    : f.document.attached}
              </Text>
              {read ? <Text style={styles.readBody}>{f.document.readText}</Text> : null}
              {photo.pdf ? (
                <Text style={styles.readBody} numberOfLines={1}>
                  {f.document.chosenPdf(photo.pdf.name)}
                </Text>
              ) : null}
              {busy ? null : (
                <Pressable
                  role="button"
                  hitSlop={6}
                  onPress={() => void pick(photo.pdf ? "file" : "camera")}
                >
                  <Text style={styles.readLink}>
                    {photo.pdf ? f.document.otherFile : f.document.retake}
                  </Text>
                </Pressable>
              )}
            </View>
            <Tappable
              role="button"
              aria-label={f.document.remove}
              onPress={removePhoto}
              hitSlop={8}
              style={styles.removePhoto}
            >
              <X size={18} color={colors["muted-foreground"]} />
            </Tappable>
          </View>
          {busy ? <AiProgress steps={fr.aiProgress.expense} /> : null}
        </View>
      ) : locked || documentUrl ? (
        <FicheCard padding={4.5} gap={3}>
          <CardHeading title={f.document.title} size={17} />
          {locked ? <FicheTag text={r.badge} tone="primary" /> : null}
          {documentUrl ? (
            <Image
              source={{ uri: documentUrl }}
              style={styles.piece}
              resizeMode="contain"
              accessibilityLabel={f.document.chosen}
            />
          ) : null}
          {locked ? (
            received?.originalUrl ? (
              <FicheButton
                label={r.original}
                variant="secondary"
                icon={FileCode}
                onPress={() => void WebBrowser.openBrowserAsync(received.originalUrl as string)}
              />
            ) : null
          ) : (
            <>
              <Text style={styles.lead}>{f.document.current}</Text>
              {pickers}
            </>
          )}
        </FicheCard>
      ) : (
        // Saisie à la main, ou dépense déjà enregistrée : les champs d'abord, la pièce en une ligne.
        <FoldGroup>
          <Fold
            icon={Camera}
            title={f.document.title}
            detail={hasDocument ? f.document.briefStored : f.document.brief}
          >
            <Text style={styles.lead}>{hasDocument ? f.document.current : f.document.lead}</Text>
            {pickers}
          </Fold>
        </FoldGroup>
      )}
      {proposed && proposal ? (
        <ChantierProposalCard
          chantier={proposed}
          written={f.proposal.written(values.kind, proposal.hint)}
          onConfirm={() => {
            set("chantierId", proposed.id);
            setProposal(null);
            setChantierOnTop("closed");
          }}
          onChange={() => {
            setProposal(null);
            setChantierOnTop("open");
          }}
        />
      ) : chantierOnTop ? (
        chantierField(chantierOnTop === "open")
      ) : null}
      {reading?.step === "failed" ? <Notice tone="info">{f.reading.failed}</Notice> : null}
      {reading?.step === "done"
        ? reading.warnings.map((warning) => (
            <Notice key={warning} tone="info">
              {f.reading.warnings[warning]}
            </Notice>
          ))
        : null}

      <ToolField
        label={f.fields.title}
        value={values.title}
        onChangeText={(value) => set("title", value)}
        maxLength={EXPENSE_LIMITS.titleMaxLength}
        hint={f.fields.titleHint}
        error={errors.title}
      />
      <ToolField
        label={f.fields.supplier}
        value={values.supplierName}
        onChangeText={(value) => set("supplierName", value)}
        maxLength={EXPENSE_LIMITS.supplierMaxLength}
        error={errors.supplierName}
        editable={!locked}
        style={locked && styles.locked}
      />
      <FieldPair>
        <ToolField
          label={f.fields.totalHtShort}
          value={values.totalHt}
          onChangeText={(value) => set("totalHt", value)}
          keyboardType="decimal-pad"
          error={errors.totalHt}
          editable={!locked}
          style={[styles.half, locked && styles.locked]}
        />
        <ToolField
          label={f.fields.totalTvaShort}
          value={values.totalTva}
          onChangeText={(value) => set("totalTva", value)}
          keyboardType="decimal-pad"
          error={errors.totalTva}
          editable={!locked}
          style={[styles.half, locked && styles.locked]}
        />
      </FieldPair>
      <View style={styles.total} accessible aria-live="polite">
        <Text style={styles.totalLabel}>{f.fields.totalTtc}</Text>
        <Text style={[styles.totalValue, ttc !== null && ttc < 0 && { color: colors.danger }]}>
          {ttc === null ? "—" : formatCentsMinus(ttc)}
        </Text>
      </View>
      {locked ? <Text style={styles.lead}>{r.locked}</Text> : null}
      <FieldPair>
        {locked ? (
          <ToolField
            label={f.fields.issuedOn}
            value={values.issuedOn ? formatDay(values.issuedOn) : ""}
            editable={false}
            style={[styles.half, styles.locked]}
          />
        ) : (
          <DateField
            label={f.fields.issuedOn}
            date={values.issuedOn}
            minDate={MIN_DATE}
            onDate={(date) => set("issuedOn", date)}
            error={errors.issuedOn}
            style={styles.half}
          />
        )}
        <SelectField
          label={f.fields.category}
          value={values.category}
          options={categoryOptions}
          onChange={(value) => set("category", value)}
          error={errors.category}
          style={styles.half}
        />
      </FieldPair>
      {proposed || chantierOnTop ? null : chantierField(false)}

      <SwitchCard
        label={f.fields.paid}
        hint={f.fields.paidHint}
        value={values.paid}
        onChange={(checked) => {
          set("paid", checked);
          if (checked && !values.paidOn) set("paidOn", parisToday());
        }}
      >
        {values.paid ? (
          <DateField
            label={f.fields.paidOn}
            date={values.paidOn}
            minDate={MIN_DATE}
            onDate={(date) => set("paidOn", date)}
            error={errors.paidOn}
          />
        ) : null}
      </SwitchCard>

      <FoldGroup>
        <Fold
          icon={ListPlus}
          title={f.more.title}
          detail={more || f.more.text}
          open={Boolean(errors.reference ?? errors.kind ?? errors.dueOn ?? errors.notes)}
        >
          <ToolField
            label={f.fields.reference}
            value={values.reference}
            onChangeText={(value) => set("reference", value)}
            maxLength={EXPENSE_LIMITS.referenceMaxLength}
            autoCapitalize="characters"
            error={errors.reference}
            editable={!locked}
            style={locked && styles.locked}
          />
          {locked ? (
            <ToolField
              label={f.fields.kind}
              value={t.kinds[values.kind as keyof typeof t.kinds] ?? ""}
              editable={false}
              style={styles.locked}
            />
          ) : (
            <SelectField
              label={f.fields.kind}
              value={values.kind}
              options={kindOptions}
              onChange={(value) => set("kind", value)}
              error={errors.kind}
            />
          )}
          {values.dueOn ? (
            <DateField
              label={f.fields.dueOn}
              date={values.dueOn}
              minDate={values.issuedOn || MIN_DATE}
              onDate={(date) => set("dueOn", date)}
              error={errors.dueOn}
            />
          ) : null}
          <Pressable
            role="button"
            hitSlop={6}
            onPress={() => set("dueOn", values.dueOn ? "" : values.issuedOn || parisToday())}
            style={styles.dueLink}
          >
            <Text style={styles.readLink}>
              {values.dueOn ? f.fields.dueOnRemove : f.fields.dueOnAdd}
            </Text>
          </Pressable>
          <ToolField
            label={f.fields.notes}
            value={values.notes}
            onChangeText={(value) => set("notes", value)}
            maxLength={EXPENSE_LIMITS.notesMaxLength}
            multiline
            error={errors.notes}
          />
        </Fold>
      </FoldGroup>

      {lines.length > 0 ? (
        <FicheCard padding={4.5} gap={3}>
          <CardHeading title={f.lines.title} size={17} />
          <ExpenseLines
            lines={lines}
            onRemove={
              locked
                ? undefined
                : (index) => setLines((current) => current.filter((_, i) => i !== index))
            }
          />
        </FicheCard>
      ) : null}

      {locked && pieceId && expenseId === null ? (
        <EInvoiceRefusal pieceId={pieceId} initialOpen={initialRefusing} />
      ) : null}
    </FicheScreen>
  );
}

/**
 * « Refuser la facture » (lot 119, F-312, ADR 0503), comme sur le site : à la place de « Écarter »
 * pour une facture électronique. Motif obligatoire, note facultative ; la facture quitte
 * « À vérifier » et reste au registre, marquée refusée.
 */
function EInvoiceRefusal({ pieceId, initialOpen }: { pieceId: string; initialOpen: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  const [reason, setReason] = useState<EInvoiceRefusalReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function refuse() {
    if (!reason || busy) return;
    setFailed(false);
    setBusy(true);
    const ok = await refuseEInvoice(pieceId, reason, note);
    setBusy(false);
    if (!ok) return setFailed(true);
    router.back();
  }

  return (
    <View style={styles.refusal}>
      {open ? (
        <FicheCard padding={4.5} gap={3}>
          <View role="radiogroup" style={styles.reasons}>
            {EINVOICE_REFUSAL_REASONS.map((value) => {
              const chosen = reason === value;
              return (
                <Tappable
                  key={value}
                  role="radio"
                  aria-checked={chosen}
                  onPress={() => setReason(value)}
                  style={[styles.reason, chosen && styles.reasonChosen]}
                >
                  <Text style={[styles.reasonText, chosen && { color: colors.danger }]}>
                    {r.reasons[value]}
                  </Text>
                </Tappable>
              );
            })}
          </View>
          <ToolField label={r.note} value={note} onChangeText={setNote} maxLength={300} multiline />
          {failed ? <Notice tone="error">{t.inbox.actionFailed}</Notice> : null}
          <FicheButton
            label={r.refuse}
            variant="danger"
            loading={busy}
            disabled={!reason}
            onPress={() => void refuse()}
          />
        </FicheCard>
      ) : (
        <Pressable
          role="button"
          hitSlop={6}
          onPress={() => setOpen(true)}
          style={styles.refuseLink}
        >
          <Text style={styles.refuseText}>{r.refuse}</Text>
        </Pressable>
      )}
      <Text style={styles.refuseHelp}>{r.refuseHelp}</Text>
    </View>
  );
}

/**
 * « Chantier proposé » (lot 115 B, F-301, ADR 0494, maquette P115Chantier) : le chantier rapproché
 * par @menao/core de ce qui est écrit sur la pièce, à confirmer ou à changer. Tant que l'artisan ne
 * confirme pas, le chantier du formulaire ne bouge pas.
 */
function ChantierProposalCard({
  chantier,
  written,
  onConfirm,
  onChange,
}: {
  chantier: ExpenseChantierOption;
  written: string;
  onConfirm: () => void;
  onChange: () => void;
}) {
  const title = shortChantierTitle(chantier.title);
  const client = profitClientName(chantier.client_first_name, chantier.client_last_name);
  const sub = [client, chantier.ville_nom?.trim()].filter(Boolean).join(" · ");
  return (
    <View style={styles.proposal}>
      <View style={styles.proposalHead}>
        <Sparkles size={15} color={colors["primary-strong"]} />
        <Text role="heading" aria-level={2} style={styles.proposalLabel}>
          {f.proposal.title}
        </Text>
      </View>
      <View style={styles.proposalChantier}>
        <View style={styles.proposalAvatar}>
          <Text style={styles.proposalInitial}>{(client ?? title).charAt(0).toUpperCase()}</Text>
        </View>
        <View style={styles.proposalText}>
          <Text style={styles.proposalTitle} numberOfLines={1}>
            {title}
          </Text>
          {sub ? (
            <Text style={styles.proposalSub} numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
        </View>
      </View>
      <Text style={styles.proposalWritten}>{written}</Text>
      <View style={styles.proposalActions}>
        <Tappable
          role="button"
          aria-label={f.proposal.confirm}
          onPress={onConfirm}
          style={[styles.proposalButton, styles.proposalConfirm]}
        >
          <Check size={15} color="#fff" strokeWidth={2.4} />
          <Text style={[styles.proposalButtonText, { color: "#fff" }]}>{f.proposal.confirm}</Text>
        </Tappable>
        <Tappable
          role="button"
          aria-label={f.proposal.change}
          onPress={onChange}
          style={[styles.proposalButton, styles.proposalChange]}
        >
          <Text style={styles.proposalButtonText}>{f.proposal.change}</Text>
        </Tappable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  piece: { width: "100%", height: 220, borderRadius: 14, backgroundColor: colors["primary-soft"] },
  proposal: {
    gap: spacing(2),
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors["primary-soft"],
    padding: 14,
  },
  proposalHead: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  proposalLabel: { fontFamily: font.semibold, fontSize: 12.5, color: colors["primary-strong"] },
  proposalChantier: { flexDirection: "row", alignItems: "center", gap: 10 },
  proposalAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    // Dégradé de la maquette remplacé par un aplat (aucune bibliothèque de dégradé dans l'appli).
    backgroundColor: "#6366f1",
  },
  proposalInitial: { fontFamily: font.display, fontSize: 18, color: "#fff" },
  proposalText: { flex: 1, minWidth: 0 },
  proposalTitle: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  proposalSub: { fontFamily: font.regular, fontSize: 12.5, color: colors.label },
  proposalWritten: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 17.5,
    color: colors.label,
  },
  proposalActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  proposalButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 38,
    borderRadius: 999,
    paddingHorizontal: spacing(3),
  },
  proposalConfirm: { backgroundColor: colors.primary },
  proposalChange: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  proposalButtonText: { fontFamily: font.semibold, fontSize: 13, color: colors.foreground },
  first: { alignItems: "center", gap: spacing(3), paddingVertical: spacing(2) },
  firstText: {
    maxWidth: 300,
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 23,
    textAlign: "center",
    color: colors.label,
  },
  lead: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  read: {
    gap: spacing(3),
    borderRadius: radius.card,
    backgroundColor: colors["primary-soft"],
    padding: 14,
  },
  readHead: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  thumb: {
    width: 64,
    height: 80,
    overflow: "hidden",
    borderRadius: 10,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  thumbImage: { width: 64, height: 80, resizeMode: "cover" },
  readText: { flex: 1, gap: 3 },
  readTitle: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  readBody: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  readLink: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  removePhoto: { alignSelf: "flex-start", padding: 2 },
  half: { flex: 1, minWidth: 0 },
  locked: { opacity: 0.6 },
  refusal: { gap: spacing(2), marginTop: spacing(2) },
  reasons: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  reason: {
    minHeight: 40,
    justifyContent: "center",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
  },
  reasonChosen: { borderColor: colors.danger, backgroundColor: colors["danger-soft"] },
  reasonText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  refuseLink: { alignSelf: "center", minHeight: theme.touchTarget, justifyContent: "center" },
  refuseText: { fontFamily: font.semibold, fontSize: 15, color: colors.danger },
  refuseHelp: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
    color: colors["muted-foreground"],
  },
  dueLink: {
    alignSelf: "flex-start",
    minHeight: 32,
    justifyContent: "center",
    marginTop: -spacing(2),
  },
  total: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginTop: -spacing(1),
    borderRadius: radius.input,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: spacing(3),
  },
  totalLabel: { fontFamily: font.semibold, fontSize: 14, color: colors.label },
  totalValue: { fontFamily: font.display, fontSize: 20, color: colors.foreground },
});
