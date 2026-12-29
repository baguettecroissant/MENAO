import { isDocumentInOrder, nextDocumentExpiry, type CompanyDocumentLine } from "@menao/core";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Camera, Check, Clock, X, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { PaperBanner } from "@/components/pro/company-renewal";
import { FicheButton } from "@/components/pro/fiche-kit";
import { Fold, FoldGroup, FoldLine } from "@/components/pro/fold";
import { DocumentHelpButton } from "@/components/pro/onboarding-help";
import { fr } from "@/i18n/fr";
import { signedPaperUrl, type CompanyPapers, type Paper } from "@/lib/artisan-documents";
import { formatDay } from "@/lib/format";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const p = fr.proCompanyPage.papers;
const d = fr.proDocuments;
const alert = fr.proLiveHome;
const { colors, font, spacing } = theme;

const MARK: Record<CompanyDocumentLine["state"], { icon: LucideIcon; bg: string; fg: string }> = {
  ok: { icon: Check, bg: colors["success-soft"], fg: colors.success },
  registry: { icon: Check, bg: colors["success-soft"], fg: colors.success },
  inReview: { icon: Clock, bg: colors["primary-soft"], fg: colors["primary-strong"] },
  renew: { icon: Clock, bg: colors["warning-soft"], fg: colors.warning },
  missing: { icon: Clock, bg: colors["warning-soft"], fg: colors.warning },
  expired: { icon: X, bg: colors["danger-soft"], fg: colors.danger },
  refused: { icon: X, bg: colors["danger-soft"], fg: colors.danger },
};

/**
 * « Mes papiers » d'un artisan validé (F-14, F-51 ; F-455, ADR 0616), comme sur le site : tout est
 * à jour ou non, puis une ligne par pièce, la première à renouveler en haut. Une pièce surveillée
 * se remplace depuis sa ligne ; celle qui attend un geste est déjà ouverte.
 */
export function CompanyPapersList({ papers }: { papers: CompanyPapers }) {
  const { lines, documents, replaceable, exempt } = papers;
  const canReplace = (line: CompanyDocumentLine) => replaceable.includes(line.type);
  const rows = [...lines].sort(
    (a, b) =>
      Number(isDocumentInOrder(a)) - Number(isDocumentInOrder(b)) ||
      (a.dateFin ?? "9999").localeCompare(b.dateFin ?? "9999"),
  );
  const opened = rows.find(
    (line) => !isDocumentInOrder(line) && line.state !== "inReview" && canReplace(line),
  );
  return (
    <>
      <Summary papers={papers} />
      <FoldGroup>
        {rows.map((line) => {
          const docs = documents
            .filter((doc) => doc.type === line.type)
            .sort((a, b) => Number(b.status === "valide") - Number(a.status === "valide"));
          const current = docs[0];
          const mark = MARK[line.replacement === "refuse" ? "refused" : line.state];
          const shared = {
            visual: (
              <View style={[styles.mark, { backgroundColor: mark.bg }]}>
                <mark.icon size={20} color={mark.fg} strokeWidth={2.3} />
              </View>
            ),
            title: p.names[line.type] ?? line.type,
            ...paperSummary(line, current),
          };
          if (!canReplace(line)) {
            return (
              <FoldLine
                key={line.type}
                {...shared}
                trailing={current ? <ViewButtons doc={current} /> : null}
              >
                {current ? <Refusal doc={current} inset /> : null}
              </FoldLine>
            );
          }
          return (
            <Fold key={line.type} {...shared} open={line === opened}>
              {docs.map((doc) => (
                <PaperFacts key={doc.id} doc={doc} renewing={doc !== current} />
              ))}
              <DocumentHelpButton type={line.type} />
              <FicheButton
                label={current ? p.replace : p.add}
                icon={Camera}
                tall
                variant={line === opened || !opened ? "primary" : "secondary"}
                onPress={() =>
                  router.push({ pathname: "/pro-document", params: { type: line.type } })
                }
              />
            </Fold>
          );
        })}
        {exempt ? (
          <FoldLine
            visual={
              <View style={[styles.mark, { backgroundColor: colors["success-soft"] }]}>
                <Check size={20} color={colors.success} strokeWidth={2.3} />
              </View>
            }
            title={p.names.decennale ?? ""}
            detail={d.states.exempt}
          />
        ) : null}
      </FoldGroup>
    </>
  );
}

/** L'essentiel : tout est à jour et la prochaine échéance, ou ce qu'il faut déposer. */
function Summary({ papers: { lines, renewal } }: { papers: CompanyPapers }) {
  const waiting = lines.filter((line) => !isDocumentInOrder(line));
  const next = nextDocumentExpiry(lines);
  const toSend = waiting.filter((line) => line.state !== "inReview").length;
  if (waiting.length === 0) {
    return (
      <PaperBanner
        tone="success"
        title={p.allGood}
        text={
          next
            ? p.nextLong(
                (alert.documentNames as Record<string, string>)[next.type] ?? next.type,
                formatDay(next.dateFin),
              )
            : p.noExpiry
        }
      />
    );
  }
  if (renewal) {
    return (
      <PaperBanner
        tone="warning"
        title={alert.documentAlert(
          alert.documentNames[renewal.type] ?? renewal.type,
          renewal.daysLeft,
        )}
        text={alert.documentAlertText(formatDay(renewal.dateFin), renewal.daysLeft < 0)}
      />
    );
  }
  return toSend > 0 ? (
    <PaperBanner tone="warning" title={p.toSend(toSend)} text={p.toSendText} />
  ) : (
    <PaperBanner tone="primary" title={p.inReview} text={p.inReviewText} />
  );
}

/** Sous le nom d'une pièce : son échéance, ou ce qu'elle attend. */
function paperSummary(
  line: CompanyDocumentLine,
  current: Paper | undefined,
): { detail?: string; alert?: string; alertTone?: "warning" | "danger" } {
  // Remplacement déposé : ce qu'il devient se lit sans ouvrir la ligne, même si la pièce expire.
  if (line.replacement === "refuse") {
    return {
      detail: line.state === "ok" ? undefined : p.expiresIn(line.daysLeft ?? -1),
      alert: line.state === "ok" ? p.replacement.refuse : p.replacement.refuse.toLowerCase(),
      alertTone: "danger",
    };
  }
  if (line.state === "ok" && line.replacement) return { detail: p.replacement.en_attente };
  switch (line.state) {
    case "renew":
      return { alert: p.expiresIn(line.daysLeft ?? -1) };
    case "expired":
      return { alert: p.expiresIn(line.daysLeft ?? -1), alertTone: "danger" };
    case "inReview":
      return { detail: p.inReviewShort };
    case "refused":
      return { alert: p.refused, alertTone: "danger" };
    case "missing":
      return { alert: p.missing };
    default:
      if (line.dateFin) return { detail: p.until(formatDay(line.dateFin)) };
      if (line.type === "kbis") {
        return {
          detail: current?.date_emission
            ? capitalized(p.issuedOn(formatDay(current.date_emission)))
            : p.registry,
        };
      }
      return { detail: current?.couverture || p.checked };
  }
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Une pièce déposée : son assureur, son numéro, ses dates, le document lui-même. */
function PaperFacts({ doc, renewing }: { doc: Paper; renewing: boolean }) {
  const facts = [
    renewing ? p.renewal : null,
    p.statuses[doc.status],
    doc.assureur,
    doc.numero,
    doc.date_emission ? p.issuedOn(formatDay(doc.date_emission)) : null,
    doc.date_fin ? p.validUntil(formatDay(doc.date_fin)) : null,
  ].filter(Boolean);
  return (
    <View style={styles.paper}>
      <View style={styles.facts}>
        <Text style={styles.factsText}>{facts.join(" · ")}</Text>
        <ViewButtons doc={doc} />
      </View>
      <Refusal doc={doc} />
    </View>
  );
}

function Refusal({ doc, inset = false }: { doc: Paper; inset?: boolean }) {
  if (doc.status !== "refuse" || !doc.refusal_reason) return null;
  return (
    <View style={inset && styles.inset}>
      <Notice tone="error">{p.refusedBecause(doc.refusal_reason)}</Notice>
    </View>
  );
}

/** Le document, et le verso d'une pièce d'identité (ADR 0378), dans la visionneuse du téléphone. */
function ViewButtons({ doc }: { doc: Paper }) {
  const [busy, setBusy] = useState<string | null>(null);
  const open = async (path: string) => {
    setBusy(path);
    const url = await signedPaperUrl(path);
    setBusy(null);
    if (url) await WebBrowser.openBrowserAsync(url);
    else toast.error(fr.errors.generic);
  };
  const sides = [
    { path: doc.storage_path, label: p.view },
    { path: doc.verso_path, label: p.viewVerso },
  ];
  return (
    <View style={styles.sides}>
      {sides.map(({ path, label }) =>
        path ? (
          <FicheButton
            key={label}
            label={label}
            variant="secondary"
            loading={busy === path}
            onPress={() => void open(path)}
          />
        ) : null,
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  paper: { gap: spacing(2.5) },
  facts: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  factsText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.label,
  },
  sides: { flexDirection: "row", gap: spacing(2) },
  inset: { paddingHorizontal: spacing(4), paddingBottom: spacing(4) },
});
