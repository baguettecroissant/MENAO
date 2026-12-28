import { PAYMENTS_OPEN } from "@menao/core";
import { router } from "expo-router";
import { Wallet } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { ExamplesCard } from "@/components/examples";
import { DossierGroup, DossierRow, PageHead } from "@/components/pro/dossier-kit";
import { FicheButton, FicheSkeleton } from "@/components/pro/fiche-kit";
import { MailArt } from "@/components/scene/door-arts";
import { SceneScreen } from "@/components/scene/scene-screen";
import { signupStrip } from "@/components/scene/signup-arts";
import { fr } from "@/i18n/fr";
import { loadDossier } from "@/lib/artisan-dossier";
import { useFocusData } from "@/lib/use-focus-data";
import { theme } from "@/ui/theme";

const t = fr.proGuide.sent;
const { colors } = theme;

/**
 * « Dossier envoyé » (ADR 0374), comme sur le site (ADR 0373) : la fin du parcours guidé. Pendant
 * que l'équipe vérifie, les paiements expliqués en une phrase, puis l'espace rempli d'exemples
 * (ADR 0184). Rien sur la formule dans l'application (règle 10). Le dossier tombe dans la boîte aux
 * lettres de MENAO (F-444), comme sur le site.
 */
export default function DossierSentScreen() {
  const [dossier] = useFocusData(loadDossier);
  if (dossier === undefined) return <FicheSkeleton />;
  // Compte d'essai validé tout de suite (lot 82, ADR 0392).
  if (dossier?.compteEssai && dossier.status === "valide") return <TestValidated />;
  const paid = dossier?.progress.paiements === true;
  // Paiements fermés jusqu'au lancement (ADR 0387) : pas d'invitation à les activer.
  const closed = !paid && !PAYMENTS_OPEN;
  return (
    <Sent
      footer={
        paid || closed ? (
          <FicheButton label={t.back} tall onPress={() => router.back()} />
        ) : (
          <>
            <FicheButton label={t.payCta} tall onPress={() => router.replace("/pro-paiements")} />
            <FicheButton label={t.later} variant="secondary" onPress={() => router.back()} />
          </>
        )
      }
    >
      <PageHead title={t.title} lead={t.lead} />
      <DossierGroup title={t.nextTitle}>
        <DossierRow
          icon={Wallet}
          title={t.payTitle}
          hint={t.payText}
          tone={paid ? "done" : closed ? "pending" : "todo"}
          status={paid ? t.done : closed ? fr.launch.soon : t.toDo}
          href="/pro-paiements"
        />
      </DossierGroup>
      <ExamplesCard
        title={fr.proExamples.dossierCard.title}
        text={fr.proExamples.dossierCard.text}
        action={fr.proExamples.dossierCard.open}
      />
    </Sent>
  );
}

function Sent({ footer, children }: { footer: ReactNode; children: ReactNode }) {
  const { width } = useWindowDimensions();
  return (
    <SceneScreen
      logo={false}
      back={false}
      strip={signupStrip(width)}
      art={(box) => <MailArt box={box} letter="inside" />}
      footer={footer}
    >
      {children}
    </SceneScreen>
  );
}

const e = fr.proDossier.essai.validated;

function TestValidated() {
  return (
    <Sent footer={<FicheButton label={e.cta} tall onPress={() => router.replace("/pro")} />}>
      <PageHead title={e.title} lead={e.text} />
      <View style={testStyles.box}>
        <Text style={testStyles.boxTitle}>{e.fictiveTitle}</Text>
        {e.fictive.map((line) => (
          <Text key={line} style={testStyles.line}>
            {`· ${line}`}
          </Text>
        ))}
      </View>
    </Sent>
  );
}

const testStyles = StyleSheet.create({
  box: { gap: 6, padding: 14, borderRadius: 14, backgroundColor: colors["violet-soft"] },
  boxTitle: { fontFamily: theme.font.bold, fontSize: 14, color: colors.violet },
  line: { fontFamily: theme.font.regular, fontSize: 13.5, lineHeight: 19, color: colors.violet },
});
