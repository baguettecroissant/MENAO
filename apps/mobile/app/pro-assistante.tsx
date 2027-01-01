import { Redirect, useLocalSearchParams } from "expo-router";
import { AgentScreen } from "@/components/pro/agent/agent-screen";
import { useAgent } from "@/lib/agent";
import { useExamplesActive } from "@/lib/examples";

/** L'assistante personnelle (F-427, ADR 0595), ouverte par son portrait sur chaque écran. */
export default function Assistante() {
  const { chantier, dicter, parler, reglages, habitudes, visite } = useLocalSearchParams<{
    chantier?: string;
    dicter?: string;
    parler?: string;
    reglages?: string;
    habitudes?: string;
    visite?: string;
  }>();
  const agent = useAgent();
  const example = useExamplesActive();
  // Pas en service ici : l'aide de l'espace.
  if (agent.thread === null) return <Redirect href="/aide" />;
  const start =
    reglages === "1"
      ? "reglages"
      : example
        ? null
        : habitudes === "1"
          ? "habitudes"
          : visite === "1"
            ? "visite"
            : null;
  return (
    <AgentScreen
      agent={agent}
      chantierId={chantier}
      speak={dicter === "1" && !example}
      talk={example ? undefined : parler || undefined}
      start={start}
      example={example}
    />
  );
}
