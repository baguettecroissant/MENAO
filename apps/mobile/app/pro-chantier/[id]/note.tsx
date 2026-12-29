import {
  frenchSpacing,
  NOTE_SHOPS,
  noteAsText,
  noteHours,
  type NoteMoney,
  type NotePost,
  noteProfit,
  noteQuantity,
  noteShopping,
  type NoteShopping,
  noteTime,
  noteToBuy,
  noteTools,
  type QuoteNote,
  shopMapUrl,
} from "@menao/core";
import * as Print from "expo-print";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  Hammer,
  Hourglass,
  Lock,
  MapPin,
  Pencil,
  Printer,
  Share2,
  ShoppingCart,
  TriangleAlert,
} from "lucide-react-native";
import { useCallback, useState } from "react";
import { ActivityIndicator, Linking, Share, StyleSheet, Text, View } from "react-native";
import { FicheButton, FicheCard, FicheLink, FicheScreen } from "@/components/pro/fiche-kit";
import { Fold, FoldGroup } from "@/components/pro/fold";
import { fr } from "@/i18n/fr";
import { formatDayMonthAbbr, formatEuros } from "@/lib/format";
import { askTechnicalNote, technicalNoteKey, type TechnicalNoteView } from "@/lib/technical-note";
import { technicalNoteHtml } from "@/lib/technical-note-print";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;
const t = fr.proNote;
/** Une note se prépare en moins d'une minute : l'écran la redemande jusque-là. */
const POLL_MS = 3000;
/** Marges de la feuille, en points : iOS ne lit pas celles de la page. */
const PAPER = { top: 40, right: 40, bottom: 40, left: 40 };

/** Note technique du devis (F-470, ADR 0633) : pour l'artisan et son équipe, jamais pour le client. */
export default function TechnicalNoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useCallback(() => askTechnicalNote(id, { action: "lire" }), [id]);
  const [view, reload] = useFocusData(load, undefined, technicalNoteKey(id));
  const [retrying, setRetrying] = useState(false);

  const preparing = view?.status === "preparation";
  useFocusEffect(
    useCallback(() => {
      if (!preparing) return;
      const timer = setInterval(() => void reload(), POLL_MS);
      return () => clearInterval(timer);
    }, [preparing, reload]),
  );

  async function retry() {
    setRetrying(true);
    await askTechnicalNote(id, { action: "lire", reessayer: true });
    await reload();
    setRetrying(false);
  }

  const note = view?.note;
  return (
    <FicheScreen title={t.title} onRefresh={reload}>
      {view && note ? (
        <NoteContent id={id} view={view} note={note} onRetry={retry} retrying={retrying} />
      ) : (
        <FicheCard>
          {view?.status === "sans_devis" ? (
            <Text style={styles.text}>{t.noQuote}</Text>
          ) : view === null || view?.status === "echec" ? (
            <>
              <Text role="alert" style={styles.text}>
                {t.failed}
              </Text>
              <FicheButton label={t.retry} onPress={retry} loading={retrying} />
            </>
          ) : (
            <View role="status" style={styles.wait}>
              <ActivityIndicator color={colors.primary} />
              <Text style={[styles.text, styles.flex]}>{view ? t.preparing : t.loading}</Text>
            </View>
          )}
        </FicheCard>
      )}
    </FicheScreen>
  );
}

function NoteContent({
  id,
  view,
  note,
  onRetry,
  retrying,
}: {
  id: string;
  view: TechnicalNoteView;
  note: QuoteNote;
  onRetry: () => void;
  retrying: boolean;
}) {
  const { money, status, city, title } = view;
  const editable = view.editable && status === "prete";
  const posts = new Map(note.posts.map((post) => [post.key, post]));
  const shopping = noteShopping(note, money);
  const tools = noteTools(note);
  const items = shopping.reduce((sum, group) => sum + group.items.length, 0);
  const correct = (params: { poste: string } | { mot: "1" }) =>
    router.push({ pathname: "/pro-chantier/[id]/note-corriger", params: { id, ...params } });

  return (
    <>
      <View style={styles.head}>
        <Text style={styles.chantier}>{[title, city].filter(Boolean).join(", ")}</Text>
        <View style={styles.private}>
          <Lock size={14} color={colors["muted-foreground"]} style={styles.privateIcon} />
          <Text style={[styles.small, styles.flex]}>{t.private}</Text>
        </View>
      </View>

      {status === "preparation" ? (
        <View role="status" style={styles.updating}>
          <ActivityIndicator size="small" color={colors["primary-strong"]} />
          <Text style={[styles.small, styles.flex, styles.blue]}>{t.updating}</Text>
        </View>
      ) : null}
      {status === "echec" ? (
        <>
          <Notice tone="error">{t.staleFailed}</Notice>
          <FicheButton label={t.retry} variant="secondary" onPress={onRetry} loading={retrying} />
        </>
      ) : null}

      <Figures note={note} money={money} shopping={shopping} />

      {/* Partagée ou imprimée, la note ne porte aucun montant : elle part à l'équipe. */}
      <View style={styles.actions}>
        <FicheButton
          label={t.share}
          icon={Share2}
          variant="secondary"
          grow
          onPress={() => {
            const message = `${t.title}, ${title}\n\n${noteAsText(note)}`;
            Share.share({ message }).catch(() => undefined);
          }}
        />
        <FicheButton
          label={t.print}
          icon={Printer}
          variant="secondary"
          grow
          onPress={() => {
            const html = technicalNoteHtml(note, title, city);
            Print.printAsync({ html, margins: PAPER }).catch(() => undefined);
          }}
        />
      </View>

      {note.free ? (
        <FicheCard padding={4} gap={2}>
          <Text style={styles.text}>{note.free}</Text>
          {editable ? (
            <FicheLink icon={Pencil} label={t.edit} onPress={() => correct({ mot: "1" })} />
          ) : null}
        </FicheCard>
      ) : editable ? (
        <FicheLink icon={Pencil} label={t.addFree} onPress={() => correct({ mot: "1" })} />
      ) : null}

      <FoldGroup>
        <Fold
          key="shopping"
          icon={ShoppingCart}
          title={t.shopping}
          detail={items ? t.count(items) : t.nothingToBuy}
        >
          <Shopping groups={shopping} city={city} money={money} />
        </Fold>
        {tools.length > 0 ? (
          <Fold key="tools" icon={Hammer} title={t.tools} detail={t.toolCount(tools.length)}>
            <View>
              {tools.map((tool) => (
                <View key={tool} style={styles.tool}>
                  <View style={styles.box} />
                  <Text style={[styles.text, styles.flex]}>{frenchSpacing(tool)}</Text>
                </View>
              ))}
            </View>
          </Fold>
        ) : null}
      </FoldGroup>

      {note.order.map((step, at) => (
        <View key={`${at}-${step.title}`} style={styles.step}>
          <View style={styles.stepHead}>
            <View style={styles.number}>
              <Text style={styles.numberText}>{at + 1}</Text>
            </View>
            <Text role="heading" style={[styles.stepTitle, styles.flex]}>
              {frenchSpacing(step.title)}
            </Text>
          </View>
          <FoldGroup>
            {step.keys.flatMap((key) => {
              const post = posts.get(key);
              if (!post) return [];
              return (
                <Fold
                  key={key}
                  title={`${frenchSpacing(post.title)}${post.isOption ? ` ${t.option}` : ""}`}
                  detail={noteQuantity(post.quantityMilli, post.unit)}
                  trailing={
                    <View style={styles.hours}>
                      <Text style={styles.hoursText}>{noteHours(post.hoursMilli)}</Text>
                      {post.people > 1 ? (
                        <Text style={styles.small}>{t.people(post.people)}</Text>
                      ) : null}
                    </View>
                  }
                >
                  <Post
                    post={post}
                    onCorrect={editable ? () => correct({ poste: key }) : undefined}
                  />
                </Fold>
              );
            })}
          </FoldGroup>
        </View>
      ))}
    </>
  );
}

/** Le temps, et pour le patron ce qu'il achète et ce qui lui reste. */
function Figures({
  note,
  money,
  shopping,
}: {
  note: QuoteNote;
  money: NoteMoney | null;
  shopping: NoteShopping;
}) {
  const { hoursMilli, days } = noteTime(note);
  const profit = noteProfit(money, note);
  const total = shopping.reduce((sum, group) => sum + (group.totalCents ?? 0), 0);
  const priceless = shopping
    .flatMap((group) => group.items)
    .filter((item) => item.totalCents === null).length;
  const figures = [
    { label: t.time, value: t.days(days), hint: t.timeHint(noteHours(hoursMilli), note.crew) },
    ...(money && total > 0
      ? [
          {
            label: t.purchases,
            value: formatEuros(total),
            hint: priceless ? t.priceless(priceless) : t.purchasesHint,
          },
        ]
      : []),
    ...(money && profit
      ? [
          {
            label: t.left,
            value: formatEuros(profit.leftCents),
            hint: money.costless ? t.costless(money.costless) : t.leftHint,
          },
        ]
      : []),
  ];
  return (
    <FicheCard padding={4} gap={3}>
      {figures.map((figure, i) => (
        <View key={figure.label} style={[styles.figure, i > 0 && styles.figureNext]}>
          <View style={styles.flex}>
            <Text style={styles.figureLabel}>{figure.label}</Text>
            <Text style={styles.small}>{figure.hint}</Text>
          </View>
          <Text style={styles.figureValue}>{figure.value}</Text>
        </View>
      ))}
    </FicheCard>
  );
}

function Shopping({
  groups,
  city,
  money,
}: {
  groups: NoteShopping;
  city: string | null;
  money: NoteMoney | null;
}) {
  const guessed = groups.some((group) => group.items.some((item) => !item.known));
  return (
    <>
      {guessed ? <Text style={styles.small}>{t.guessed}</Text> : null}
      {groups.map((group) => {
        const shop = NOTE_SHOPS[group.shop];
        return (
          <View key={group.supplier ?? group.shop}>
            <View style={styles.shop}>
              <Text role="heading" style={[styles.shopName, styles.flex]}>
                {group.supplier ?? shop.label}
              </Text>
              {group.totalCents !== null ? (
                <Text style={styles.hoursText}>{formatEuros(group.totalCents)}</Text>
              ) : null}
            </View>
            <Text style={styles.small}>{group.supplier ? t.usual : t.chains(shop.chains)}</Text>
            {group.supplier ? null : (
              <FicheLink
                icon={MapPin}
                label={t.near}
                onPress={() =>
                  void Linking.openURL(shopMapUrl(group.shop, city)).catch(() => undefined)
                }
              />
            )}
            {group.items.map((item) => {
              const price = money?.prices[item.key];
              const about = [
                item.reference && t.reference(item.reference),
                item.buy.packs !== null &&
                  item.buy.quantityMilli !== item.quantityMilli &&
                  t.need(noteQuantity(item.quantityMilli, item.unit)),
                price?.lastPaidCents &&
                  price.lastPaidOn &&
                  t.lastPaid(
                    formatEuros(price.lastPaidCents),
                    formatDayMonthAbbr(price.lastPaidOn),
                  ),
              ].filter(Boolean);
              return (
                <View key={item.key} style={styles.item}>
                  <View style={styles.flex}>
                    <Text style={styles.text}>{frenchSpacing(item.name)}</Text>
                    {about.length ? <Text style={styles.small}>{about.join(" · ")}</Text> : null}
                  </View>
                  <View style={styles.buy}>
                    <Text style={styles.buyText}>{noteToBuy(item)}</Text>
                    {item.totalCents !== null ? (
                      <Text style={styles.small}>{formatEuros(item.totalCents)}</Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        );
      })}
    </>
  );
}

function Post({ post, onCorrect }: { post: NotePost; onCorrect?: () => void }) {
  return (
    <>
      {post.calculation ? (
        <Text style={[styles.text, styles.muted]}>{frenchSpacing(post.calculation)}</Text>
      ) : null}
      {post.steps.length > 0 ? (
        <View style={styles.list}>
          {post.steps.map((step, i) => (
            <View key={step} style={styles.row}>
              <Text style={styles.rank}>{i + 1}.</Text>
              <Text style={[styles.text, styles.flex]}>{frenchSpacing(step)}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {post.drying ? (
        <View style={styles.row}>
          <Hourglass size={16} color={colors["muted-foreground"]} style={styles.rowIcon} />
          <Text style={[styles.text, styles.flex]}>{frenchSpacing(post.drying)}</Text>
        </View>
      ) : null}
      {post.watch.length > 0 ? (
        <View style={styles.watch}>
          {post.watch.map((point) => (
            <View key={point} style={styles.row}>
              <TriangleAlert
                aria-label={t.watch}
                size={16}
                color="#c2410c"
                style={styles.rowIcon}
              />
              <Text style={[styles.text, styles.flex]}>{frenchSpacing(point)}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {post.materials.length > 0 ? (
        <View>
          <Text style={styles.label}>{t.materials}</Text>
          <Text style={styles.small}>
            {post.materials
              .map((m) => `${frenchSpacing(m.name)} (${noteQuantity(m.quantityMilli, m.unit)})`)
              .join(", ")}
          </Text>
        </View>
      ) : null}
      {post.tools.length > 0 ? (
        <View>
          <Text style={styles.label}>{t.toolsOf}</Text>
          <Text style={styles.small}>{post.tools.join(", ")}</Text>
        </View>
      ) : null}
      {onCorrect ? <FicheLink icon={Pencil} label={t.correct} onPress={onCorrect} /> : null}
      {post.corrected ? <Text style={styles.small}>{t.corrected}</Text> : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { gap: spacing(1.5) },
  chantier: { fontFamily: font.display, fontSize: 21, lineHeight: 26, color: colors.foreground },
  private: { flexDirection: "row", gap: spacing(1.5) },
  privateIcon: { marginTop: 3 },
  text: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.foreground },
  muted: { color: colors["muted-foreground"] },
  small: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  blue: { color: colors["primary-strong"] },
  wait: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  updating: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    padding: spacing(3.5),
    borderRadius: 12,
    backgroundColor: colors["primary-soft"],
  },
  figure: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  figureNext: { paddingTop: spacing(3), borderTopWidth: 1, borderTopColor: colors.border },
  figureLabel: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  figureValue: {
    fontFamily: font.display,
    fontSize: 23,
    letterSpacing: -0.6,
    color: colors.foreground,
  },
  actions: { flexDirection: "row", gap: spacing(2.5) },
  step: { gap: spacing(3), marginTop: spacing(2) },
  stepHead: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  number: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.ink,
  },
  numberText: { fontFamily: font.bold, fontSize: 15, color: "#ffffff" },
  stepTitle: { fontFamily: font.display, fontSize: 20, lineHeight: 25, color: colors.foreground },
  hours: { alignItems: "flex-end" },
  hoursText: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  list: { gap: spacing(1.5) },
  row: { flexDirection: "row", gap: spacing(2.5) },
  rowIcon: { marginTop: 3 },
  rank: {
    minWidth: 18,
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  watch: { gap: spacing(2), padding: spacing(3.5), borderRadius: 12, backgroundColor: "#fff7ed" },
  label: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20, color: colors.foreground },
  tool: { flexDirection: "row", gap: spacing(3), paddingVertical: spacing(1.5) },
  box: {
    width: 18,
    height: 18,
    marginTop: 2,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors["border-strong"],
  },
  shop: { flexDirection: "row", alignItems: "baseline", gap: spacing(3) },
  shopName: { fontFamily: font.bold, fontSize: 15, lineHeight: 21, color: colors.foreground },
  item: {
    flexDirection: "row",
    gap: spacing(4),
    paddingVertical: spacing(2.5),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  buy: { maxWidth: "42%", alignItems: "flex-end" },
  buyText: {
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 21,
    textAlign: "right",
    color: colors.foreground,
  },
});
