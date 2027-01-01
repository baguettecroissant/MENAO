import {
  AGENT_AGREED,
  agentCardDetails,
  type AgentTable,
  agentTypography,
  type ReadyThing,
  readyWords,
  smsHref,
} from "@menao/core";
import { router, type Href } from "expo-router";
import { Camera } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Keyboard, Linking, StyleSheet, Text, View } from "react-native";
import { capitalize, FicheButton } from "@/components/pro/fiche-kit";
import { CheckRow } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { agentRoute } from "@/lib/agent-route";
import { attachTicket, dropReady, goReady, seenReady } from "@/lib/calls";
import { haptic } from "@/lib/haptics";
import { emitLiveChange } from "@/lib/live-signal";
import { choosePhotoSource, pickPhotos } from "@/lib/photos";
import { theme } from "@/ui/theme";
import { Box, MessageField, Muted } from "./board-parts";
import { CardBody, CardFoot, Quiet } from "./board-card";

const t = fr.proAgent.call.ready;
const tb = fr.proAgent.board;
const tt = fr.proAgent.card;
const { colors, font, spacing } = theme;
/** Au-delà, la carte ne se lit plus d'un coup d'œil : le reste se voit sur le devis. */
const LINES = 6;

type Line = { name: string; value?: string | null; strong?: boolean; waits?: boolean };

/** Un nom à gauche, un montant à droite, le total sous un trait. */
function Ledger({ lines }: { lines: readonly Line[] }) {
  return (
    <View style={styles.ledger}>
      {lines.map(({ name, value, strong, waits }, at) => (
        <View key={`${at}-${name}`} accessible style={[styles.line, strong && styles.total]}>
          <Text style={[styles.name, strong && styles.totalText]}>{agentTypography(name)}</Text>
          {value ? (
            <Text style={[styles.value, strong && styles.totalText, waits && styles.waits]}>
              {agentTypography(value)}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** Lignes et total d'un devis ou d'une facture, à lire d'un coup d'œil. */
function tableLines(table: AgentTable): Line[] {
  const rows = table.lignes.slice(0, LINES);
  const more = table.reste + table.lignes.length - rows.length;
  const total = table.totaux.find((l) => l.fort) ?? table.totaux.at(-1);
  return [
    ...rows.map((row) => ({
      name: row.nom,
      value: row.total ? `${row.moins ? "- " : ""}${row.total}` : tt.table.toPrice,
      waits: !row.total,
    })),
    ...(more > 0 ? [{ name: t.more(more) }] : []),
    ...(total ? [{ name: total.nom, value: total.valeur, strong: true }] : []),
  ];
}

/**
 * Une chose prête après un appel (F-510, ADR 0669), comme sur le site : un geste à valider, un ticket
 * à photographier, un devis à relire. Rien ne part sans lui, et un devis ne part jamais d'ici.
 */
export function ReadyCard({
  thing,
  sent,
  onNext,
}: {
  thing: ReadyThing;
  /** Ce qui vient d'être décidé, juste avant. */
  sent: ReactNode;
  /** Accordée, avec l'heure du départ s'il y en a une ; `null` : plus tard, ou écartée. */
  onNext: (gone: { at: string | null } | null, later?: boolean) => void;
}) {
  const { genre, card, client } = thing;
  const { view } = card;
  const words = readyWords(thing);
  const [text, setText] = useState(view.texte ?? "");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (
    work: () => Promise<{ error: string | null; at?: string }>,
    next: (at: string | null) => void,
  ) => {
    if (busy) return;
    Keyboard.dismiss();
    setBusy(true);
    setError(null);
    // Réseau coupé : le refus s'affiche, le message corrigé reste.
    const { error: refused, at } = await work().catch(() => ({ error: tb.failed, at: undefined }));
    setBusy(false);
    if (refused) {
      haptic.error();
      return setError(refused);
    }
    emitLiveChange();
    next(at ?? null);
  };
  const go = () =>
    run(
      () =>
        goReady(
          card.id,
          view.accord !== undefined
            ? AGENT_AGREED
            : view.texte !== undefined && text.trim() !== view.texte
              ? text.trim()
              : undefined,
        ),
      (at) => {
        haptic.success();
        onNext({ at });
      },
    );
  const ticket = async () => {
    const { depense } = thing;
    const source = depense && !busy ? await choosePhotoSource(t.ticket) : null;
    if (!source || !depense) return;
    const picked = await pickPhotos(source, 1);
    if ("error" in picked) return setError(picked.error);
    const photo = picked.photos[0];
    if (!photo) return;
    await run(
      async () => ({ error: await attachTicket(depense, photo) }),
      () => {
        haptic.success();
        onNext({ at: null });
      },
    );
  };
  const sms = card.kind === "sms";
  const blank = view.texte !== undefined && !text.trim();
  const main: { label: string; onPress: () => void; off?: boolean; icon?: typeof Camera } =
    genre === "devis"
      ? {
          label: t.openQuote,
          onPress: () => {
            const href = agentRoute({ ecran: "preparer_devis", id: String(card.args.chantier_id) });
            if (!href) return;
            // Vu : la relecture reste sur l'écran du devis.
            void seenReady(card.id).then(emitLiveChange, () => undefined);
            router.replace(href as Href);
          },
        }
      : genre === "ticket"
        ? { label: t.ticket, icon: Camera, onPress: () => void ticket() }
        : sms
          ? {
              label: tb.sms,
              off: blank,
              onPress: () =>
                void Linking.openURL(smsHref(view.telephone ?? "", text.trim())).then(go, () =>
                  setError(tb.failed),
                ),
            }
          : {
              label: client && view.texte !== undefined ? t.send(client) : view.bouton,
              off: blank || (view.accord !== undefined && !agreed),
              onPress: () => void go(),
            };
  // Le titre de la carte les dit déjà.
  const details =
    view.texte === undefined
      ? []
      : agentCardDetails(view).filter((line) => line !== words.titre && line !== client);
  return (
    <>
      <CardBody sent={sent} title={agentTypography(words.titre)} said={agentTypography(words.dit)}>
        {view.tableau ? (
          <Box>
            <Ledger lines={tableLines(view.tableau)} />
          </Box>
        ) : null}
        {details.length > 0 ? <Muted>{capitalize(details.join(" · "))}</Muted> : null}
        {view.texte !== undefined ? (
          <Box title={tb.yourMessage}>
            <MessageField
              label={tb.yourMessage}
              value={text}
              max={view.max ?? 2000}
              onChange={setText}
            />
          </Box>
        ) : null}
        {genre === "ticket" && (client || view.details.length > 1) ? (
          <Box title={t.expense}>
            <Ledger
              lines={[
                ...view.details.slice(1).map((name) => ({ name })),
                ...(client ? [{ name: t.site, value: client }] : []),
              ]}
            />
          </Box>
        ) : null}
        {genre === "devis" ? <Muted>{tb.quoteNote}</Muted> : null}
        {sms ? <Muted>{tb.smsNote}</Muted> : null}
        {view.accord ? (
          <CheckRow label={agentTypography(view.accord)} checked={agreed} onChange={setAgreed} />
        ) : null}
      </CardBody>
      <CardFoot error={error}>
        <FicheButton
          tall
          icon={main.icon}
          label={main.label}
          loading={busy}
          disabled={main.off ?? false}
          onPress={main.onPress}
        />
        <View style={styles.choices}>
          <Quiet label={tb.later} disabled={busy} onPress={() => onNext(null, true)} />
          {genre === "devis" ? null : (
            <Quiet
              label={genre === "ticket" ? t.noTicket : t.drop}
              disabled={busy}
              onPress={() =>
                void run(
                  async () => ({
                    error: await (genre === "ticket" ? seenReady : dropReady)(card.id),
                  }),
                  () => onNext(null),
                )
              }
            />
          )}
        </View>
      </CardFoot>
    </>
  );
}

const styles = StyleSheet.create({
  ledger: { gap: spacing(2) },
  line: { flexDirection: "row", gap: spacing(3) },
  name: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 20,
    color: colors.foreground,
  },
  value: {
    fontFamily: font.bold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.foreground,
    fontVariant: ["tabular-nums"],
  },
  waits: { color: colors.warning },
  total: { paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
  totalText: { fontFamily: font.bold, fontSize: 17, lineHeight: 22 },
  choices: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
});
