import { parseAgentTrust, type PreparationBoard, type ReadyPile, readyWaiting } from "@menao/core";
import { Redirect, router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { useAgent } from "@/lib/agent";
import { useReadyRead } from "@/lib/calls";
import { useBoardRead } from "@/lib/preparations";
import { Notice, Skeleton } from "@/ui";
import { theme } from "@/ui/theme";
import { AGENT_PATH } from "./agent-bell";
import { BoardJournal } from "./board-journal";
import { BoardPanel, Box } from "./board-parts";
import { BoardPile } from "./board-pile";

const t = fr.proAgent.board;
export type BoardView = "pile" | "journal";

/**
 * Ce que l'assistante a préparé (F-483, ADR 0644) : la pile « C'est prêt » ou sa journée, l'une à la
 * place de l'autre ; `pret` : ce que son appel laisse à valider, et rien d'autre (F-510).
 * `chantierId` : le chantier affiché quand on l'a appelée, rendu à la discussion.
 */
export function BoardScreen({
  start,
  chantierId,
}: {
  start: BoardView | "pret";
  chantierId: string | undefined;
}) {
  const { thread } = useAgent();
  const read = useBoardRead();
  const ready = useReadyRead();
  const after = start === "pret";
  const call = ready.data ?? null;
  const delay = call?.delai ?? parseAgentTrust(thread?.reglages)?.delai ?? 10;
  // La formule se lit avec la discussion ; d'ici là, rien ne dit s'il y a eu un appel.
  const reading = thread === undefined || (ready.data === undefined && !ready.failed);
  if (after && !reading && ready.data !== undefined) {
    if (!call) return <Redirect href={AGENT_PATH} />;
    return <BoardPile ready={[]} call={call} after delay={delay} refresh={read.refresh} />;
  }
  // Compte de l'équipe, exemples, base pas à jour : la discussion.
  if (!after && read.board === null) return <Redirect href={AGENT_PATH} />;
  if (!after && read.board && !reading) {
    return (
      <Content
        board={read.board}
        call={call}
        delay={delay}
        refresh={read.refresh}
        start={start}
        chantierId={chantierId}
      />
    );
  }
  const { failed, refresh } = after ? ready : read;
  return (
    <BoardPanel title={t.title} detail=" ">
      <View style={styles.wait}>
        {failed ? (
          <>
            <Notice tone="error">{t.failed}</Notice>
            <FicheButton label={fr.proAgent.retry} onPress={() => void refresh()} />
          </>
        ) : (
          <View role="progressbar" aria-label={fr.nav.loading} aria-busy style={styles.lines}>
            <Skeleton width="80%" height={26} />
            <Skeleton width="60%" height={16} />
            <Box>
              <View style={styles.lines}>
                <Skeleton width="40%" height={14} />
                <Skeleton height={16} />
                <Skeleton width="70%" height={16} />
              </View>
            </Box>
          </View>
        )}
      </View>
    </BoardPanel>
  );
}

function Content({
  board,
  call,
  delay,
  refresh,
  start,
  chantierId,
}: {
  board: PreparationBoard;
  call: ReadyPile | null;
  delay: number;
  refresh: () => Promise<void>;
  start: BoardView;
  chantierId: string | undefined;
}) {
  // Plus rien de prêt depuis que l'écran a été demandé : sa journée.
  const [view, setView] = useState<BoardView>(
    board.pretes.length + readyWaiting(call).length === 0 ? "journal" : start,
  );
  // La discussion prend la place : Retour ramène à l'écran d'avant, jamais ici une seconde fois.
  const talk = (params: { parler?: string; reglages?: string; visite?: string } = {}) =>
    router.replace({
      pathname: AGENT_PATH,
      params: { ...(chantierId && { chantier: chantierId }), ...params },
    });
  return view === "pile" ? (
    <BoardPile
      ready={board.pretes}
      call={call}
      delay={delay}
      refresh={refresh}
      onJournal={() => setView("journal")}
    />
  ) : (
    <BoardJournal
      board={board}
      call={call}
      refresh={refresh}
      onPile={() => setView("pile")}
      onSettings={() => talk({ reglages: "1" })}
      onTalk={() => talk()}
      onSpeak={() => talk({ parler: "1" })}
      onVisit={() => talk({ visite: "1" })}
    />
  );
}

const styles = StyleSheet.create({
  wait: { gap: theme.spacing(4), padding: theme.spacing(4) },
  lines: { gap: theme.spacing(3) },
});
