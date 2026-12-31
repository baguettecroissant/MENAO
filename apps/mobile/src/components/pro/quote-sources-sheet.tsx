import { matchesMoneyQuery, QUOTE_TEMPLATE_NAME_MAX_LENGTH } from "@menao/core";
import type { ReusableQuoteLine } from "@menao/validation";
import { ChevronDown, FileText, Plus, Save, Trash2 } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { ListSearch } from "@/components/list-kit";
import { FicheButton, FicheLink } from "@/components/pro/fiche-kit";
import { ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { formatCents, formatDateNumeric } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import {
  type QuoteSources,
  type QuoteTemplate,
  SHOWN_QUOTES,
  deleteQuoteTemplate,
  loadSentQuotes,
  reuseQuote,
} from "@/lib/quote-sources";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proQuote;
const te = t.elite;
const { colors, font, radius, spacing } = theme;

/**
 * Repartir d'un modèle ou d'un devis déjà envoyé (lot 111, F-377), comme sur le site : un toucher
 * ajoute ses lignes, à relire. Les modèles sont ceux du patron (ADR 0466) : lui seul les voit, les
 * enregistre et les supprime.
 */
export function QuoteSourcesSheet({
  visible,
  onClose,
  sources,
  patron,
  onReuse,
  onSaveTemplate,
  onChanged,
}: {
  visible: boolean;
  onClose: () => void;
  sources: QuoteSources;
  patron: boolean;
  onReuse: (lines: ReusableQuoteLine[], template?: QuoteTemplate) => void;
  /** Absent : le devis est vide, rien à garder. Rend l'erreur à montrer, ou null. */
  onSaveTemplate?: (name: string) => Promise<string | null>;
  /** Modèle supprimé : la liste se relit. */
  onChanged: () => Promise<void>;
}) {
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={te.templatesTitle}
      closeLabel={fr.proSettlement.close}
    >
      <Sources
        sources={sources}
        patron={patron}
        onReuse={onReuse}
        onSaveTemplate={onSaveTemplate}
        onChanged={onChanged}
      />
    </BottomSheet>
  );
}

function Sources({
  sources,
  patron,
  onReuse,
  onSaveTemplate,
  onChanged,
}: {
  sources: QuoteSources;
  patron: boolean;
  onReuse: (lines: ReusableQuoteLine[], template?: QuoteTemplate) => void;
  onSaveTemplate?: (name: string) => Promise<string | null>;
  onChanged: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(SHOWN_QUOTES);
  const [sent] = useFocusData(loadSentQuotes);
  // En attendant la liste entière (ou sans réseau) : les derniers, déjà lus pour les propositions.
  const quotes = sent
    ? sent.map((q) => ({
        id: q.quote_id,
        numero: q.numero,
        title: q.title,
        client: q.client_name,
        totalTtcCents: q.total_ttc_cents,
        sentOn: q.sent_at?.slice(0, 10) ?? "",
        lineCount: q.line_count,
      }))
    : sources.quotes.map((q) => ({ ...q, client: null, lineCount: q.lines.length }));
  const found = quotes.filter((q) =>
    matchesMoneyQuery(
      { texts: [q.client, q.numero, q.title], amountsCents: [q.totalTtcCents] },
      query,
    ),
  );

  async function saveTemplate() {
    if (!onSaveTemplate) return;
    setBusy("modele");
    const failed = await onSaveTemplate(name);
    setBusy(null);
    setError(failed);
    if (failed) return;
    haptic.success();
    setNaming(false);
    setName("");
  }

  function confirmDelete(template: QuoteTemplate) {
    Alert.alert(te.templateDeleteConfirm(template.name), undefined, [
      { text: t.cancelLine, style: "cancel" },
      {
        text: t.removeConfirm,
        style: "destructive",
        onPress: () =>
          void deleteQuoteTemplate(template.id).then((failed) => {
            setError(failed);
            if (!failed) void onChanged();
          }),
      },
    ]);
  }

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {patron ? (
        <Group title={te.myTemplates} empty={sources.templates.length === 0 ? te.noTemplate : null}>
          {sources.templates.map((template) => (
            <SourceRow
              key={template.id}
              title={template.name}
              detail={t.lineCount(template.lines.length)}
              onPress={() => onReuse(template.lines, template)}
              onDelete={() => confirmDelete(template)}
              deleteLabel={te.templateDelete(template.name)}
            />
          ))}
        </Group>
      ) : null}
      {patron && onSaveTemplate ? (
        naming ? (
          <View style={styles.naming}>
            <ToolField
              label={te.templateName}
              value={name}
              onChangeText={setName}
              maxLength={QUOTE_TEMPLATE_NAME_MAX_LENGTH}
              autoFocus
            />
            <FicheButton
              label={te.templateSave}
              tall
              loading={busy === "modele"}
              disabled={!name.trim()}
              onPress={saveTemplate}
            />
          </View>
        ) : (
          // Sous les modèles, pas au bout de la liste des devis.
          <FicheLink icon={Save} label={te.saveTemplate} onPress={() => setNaming(true)} />
        )
      ) : null}
      <Group title={te.pastQuotes} empty={quotes.length === 0 ? te.noPastQuote : null}>
        {quotes.length > SHOWN_QUOTES ? (
          <ListSearch value={query} onChangeText={setQuery} placeholder={fr.proLists.searchMoney} />
        ) : null}
        {quotes.length > 0 && found.length === 0 ? (
          <Text style={styles.empty}>{te.pastQuotesNoMatch}</Text>
        ) : null}
        {found.slice(0, shown).map((quote) => (
          <SourceRow
            key={quote.id}
            title={quote.title || quote.numero || t.barTitle}
            detail={[
              quote.client,
              quote.sentOn ? formatDateNumeric(quote.sentOn) : null,
              t.lineCount(quote.lineCount),
              formatCents(quote.totalTtcCents),
            ]
              .filter(Boolean)
              .join(" · ")}
            loading={busy === quote.id}
            disabled={busy !== null}
            onPress={async () => {
              setBusy(quote.id);
              setError(null);
              const lines = await reuseQuote(quote.id, sources.quotes);
              setBusy(null);
              if (lines) onReuse(lines);
              else setError(fr.errors.generic);
            }}
          />
        ))}
        {found.length > shown ? (
          <FicheLink
            icon={ChevronDown}
            label={te.pastQuotesMore(Math.min(SHOWN_QUOTES, found.length - shown))}
            onPress={() => setShown(shown + SHOWN_QUOTES)}
          />
        ) : null}
      </Group>
    </ScrollView>
  );
}

function Group({
  title,
  empty,
  children,
}: {
  title: string;
  empty: string | null;
  children: ReactNode;
}) {
  return (
    <View style={styles.group}>
      <Text role="heading" style={styles.heading}>
        {title}
      </Text>
      {empty ? <Text style={styles.empty}>{empty}</Text> : children}
    </View>
  );
}

function SourceRow({
  title,
  detail,
  loading = false,
  disabled = false,
  onPress,
  onDelete,
  deleteLabel,
}: {
  title: string;
  detail: string;
  loading?: boolean;
  disabled?: boolean;
  onPress: () => void;
  onDelete?: () => void;
  deleteLabel?: string;
}) {
  return (
    <View style={styles.row}>
      <Pressable
        role="button"
        aria-label={`${te.reuse} : ${title}`}
        aria-busy={loading}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [styles.source, pressed && styles.pressed]}
      >
        <View style={styles.icon}>
          <FileText size={18} color={colors["primary-strong"]} />
        </View>
        <View style={styles.grow}>
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.detail}>{detail}</Text>
        </View>
        {loading ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <Plus size={20} color={colors["primary-strong"]} />
        )}
      </Pressable>
      {onDelete ? (
        <Pressable role="button" aria-label={deleteLabel} onPress={onDelete} style={styles.trash}>
          <Trash2 size={17} color={colors["muted-foreground"]} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  content: { gap: spacing(5), paddingBottom: spacing(1) },
  group: { gap: spacing(1) },
  heading: { fontFamily: font.semibold, fontSize: 14, color: colors["muted-foreground"] },
  empty: {
    paddingVertical: spacing(2),
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  row: { flexDirection: "row", alignItems: "center" },
  source: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 60,
    paddingVertical: spacing(2),
  },
  icon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors["primary-soft"],
  },
  grow: { flex: 1, minWidth: 0 },
  title: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: colors.foreground },
  detail: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ["tabular-nums"],
    color: colors["muted-foreground"],
  },
  trash: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    marginRight: -spacing(2),
  },
  pressed: { opacity: 0.7 },
  naming: { gap: spacing(3) },
});
