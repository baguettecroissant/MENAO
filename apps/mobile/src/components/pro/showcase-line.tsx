import { canAskShowcase, showcasePhotos } from "@menao/core";
import { router } from "expo-router";
import { Images } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { BeforeAfter } from "@/components/before-after";
import { FicheButton } from "@/components/pro/fiche-kit";
import { Fold } from "@/components/pro/fold";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import {
  publishShowcase,
  withdrawShowcase,
  type ShowcaseBox,
  type ShowcaseFailure,
} from "@/lib/showcase";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.showcase;
const { colors, font, spacing } = theme;

type Chantier = {
  id: string;
  title: string;
  client: string | null;
  /** Client du carnet, sans espace MENAO : l'artisan certifie son accord. */
  declares: boolean;
};

const statusOf = (box: ShowcaseBox) =>
  canAskShowcase(box.showcase) ? "aucune" : (box.showcase?.status ?? "aucune");

/**
 * « Avant et après » (F-490, ADR 0651), une fois les travaux finis, comme sur le site : l'artisan
 * demande, son client accepte, et les photos paraissent sur sa fiche. Sans photo, pas de ligne.
 */
export const showcaseLine = (
  chantier: Chantier,
  box: ShowcaseBox | null | undefined,
  onChanged: () => Promise<void>,
) => {
  if (!box) return null;
  const status = statusOf(box);
  if (status === "aucune" && box.photos.length === 0) return null;
  return (
    <Fold
      key="avant-apres"
      icon={Images}
      title={t.fold}
      detail={t.states[status](chantier.client ?? t.yourClient)}
      brief
    >
      <ShowcaseCard chantier={chantier} box={box} onChanged={onChanged} />
    </Fold>
  );
};

function ShowcaseCard({
  chantier,
  box,
  onChanged,
}: {
  chantier: Chantier;
  box: ShowcaseBox;
  onChanged: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { showcase, photos } = box;
  const who = chantier.client ?? t.yourClient;
  const status = statusOf(box);

  if (status === "aucune" || !showcase) {
    const ends = showcasePhotos(photos);
    const urlOf = (path: string | null) => photos.find((p) => p.path === path)?.url ?? null;
    const after = urlOf(ends.after);
    return (
      <View style={styles.card}>
        {after ? (
          <BeforeAfter before={urlOf(ends.before)} after={after} title={chantier.title} />
        ) : null}
        <Text style={styles.text}>{chantier.declares ? t.introDeclared : t.intro(who)}</Text>
        <FicheButton
          tall
          label={t.choose}
          onPress={() =>
            router.push({
              pathname: "/pro-avant-apres",
              params: {
                chantier: chantier.id,
                titre: chantier.title,
                ...(chantier.client ? { client: chantier.client } : {}),
                ...(chantier.declares ? { carnet: "1" } : {}),
              },
            })
          }
        />
      </View>
    );
  }

  const act = async (run: Promise<ShowcaseFailure>) => {
    setBusy(true);
    setError(null);
    const failure = await run;
    if (failure) {
      haptic.error();
      setError(failure.message ?? fr.errors.generic);
    } else haptic.success();
    await onChanged();
    setBusy(false);
  };
  const shown = status !== "refusee" && status !== "retiree";
  return (
    <View style={styles.card}>
      {shown && showcase.afterUrl ? (
        <BeforeAfter before={showcase.beforeUrl} after={showcase.afterUrl} title={showcase.title} />
      ) : null}
      {shown ? (
        <View style={styles.words}>
          <Text style={styles.title}>{showcase.title}</Text>
          {showcase.body ? <Text style={styles.text}>{showcase.body}</Text> : null}
        </View>
      ) : null}
      <Text style={styles.text}>{t.explains[status](who)}</Text>
      {status === "accordee" ? (
        <FicheButton
          tall
          label={t.publish}
          loading={busy}
          onPress={() => void act(publishShowcase(showcase.id))}
        />
      ) : null}
      {shown ? (
        <FicheButton
          variant="secondary"
          label={status === "demandee" ? t.cancelAsk : t.withdraw}
          loading={busy && status !== "accordee"}
          disabled={busy}
          onPress={() => void act(withdrawShowcase(showcase.id))}
        />
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing(3.5) },
  words: { gap: spacing(1) },
  title: { fontFamily: font.semibold, fontSize: 17, lineHeight: 23, color: colors.foreground },
  text: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.label },
});
