import { canShowcase, type ChantierStatus } from "@menao/core";
import { CircleCheck } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { BeforeAfter } from "@/components/before-after";
import { FicheButton, FicheCard } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import {
  answerShowcase,
  useClientShowcase,
  withdrawShowcase,
  type ShowcaseFailure,
} from "@/lib/showcase";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.showcase.client;
const { colors, font, spacing } = theme;

/**
 * L'artisan aimerait montrer l'avant et l'après (F-490, ADR 0651), comme sur le site : le client
 * voit exactement ce qui paraîtra, dit oui ou non, et retire les photos quand il veut.
 */
export function ShowcaseAsk({
  chantierId,
  status,
  artisan,
}: {
  chantierId: string;
  status: ChantierStatus;
  artisan: string;
}) {
  const [data, reload] = useClientShowcase(chantierId, canShowcase(status));
  const [busy, setBusy] = useState<"oui" | "non" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [answered, setAnswered] = useState(false);
  if (!data) return null;
  const asked = data.status === "demandee";
  const visible = data.status === "publiee" || data.status === "accordee";
  if (!asked && !visible && !answered) return null;

  const act = async (which: "oui" | "non", run: Promise<ShowcaseFailure>) => {
    setBusy(which);
    setError(null);
    const failure = await run;
    if (failure) {
      haptic.error();
      setError(failure.message ?? fr.errors.generic);
    } else {
      haptic.success();
      setAnswered(true);
    }
    await reload();
    setBusy(null);
  };

  return (
    <FicheCard>
      <Text role="heading" aria-level={2} style={styles.heading}>
        {asked ? t.title(artisan) : visible ? t.visibleTitle(artisan) : t.hiddenTitle}
      </Text>
      {asked || visible ? (
        <>
          {data.afterUrl ? (
            <BeforeAfter before={data.beforeUrl} after={data.afterUrl} title={data.title} />
          ) : null}
          <View style={styles.words}>
            <Text style={styles.title}>{data.title}</Text>
            {data.body ? <Text style={styles.text}>{data.body}</Text> : null}
          </View>
        </>
      ) : null}
      <Text style={styles.text}>{asked ? t.intro : visible ? t.visible : t.hidden(artisan)}</Text>
      {asked ? (
        <View style={styles.row}>
          <FicheButton
            tall
            grow="fit"
            label={t.yes}
            loading={busy === "oui"}
            disabled={busy !== null}
            onPress={() => void act("oui", answerShowcase(data.id, true))}
          />
          <FicheButton
            tall
            grow="fit"
            variant="secondary"
            label={t.no}
            loading={busy === "non"}
            disabled={busy !== null}
            onPress={() => void act("non", answerShowcase(data.id, false))}
          />
        </View>
      ) : null}
      {visible ? (
        <>
          {answered ? (
            <View aria-live="polite" style={styles.thanks}>
              <CircleCheck size={20} color={colors.success} />
              <Text style={styles.thanksText}>{t.thanks}</Text>
            </View>
          ) : null}
          <FicheButton
            variant="secondary"
            label={t.withdraw}
            loading={busy !== null}
            onPress={() => void act("non", withdrawShowcase(data.id))}
          />
        </>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </FicheCard>
  );
}

const styles = StyleSheet.create({
  heading: { fontFamily: font.semibold, fontSize: 18, lineHeight: 24, color: colors.foreground },
  words: { gap: spacing(1) },
  title: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: colors.foreground },
  text: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.label },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2.5) },
  thanks: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  thanksText: { fontFamily: font.semibold, fontSize: 15, color: colors.success },
});
