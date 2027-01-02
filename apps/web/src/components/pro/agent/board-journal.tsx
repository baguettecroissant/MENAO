"use client";

import {
  agentDay,
  departureSaid,
  parisToday,
  preparationSaid,
  type Preparation,
  type PreparationBoard,
  readyLeaving,
  type ReadyPile,
  readyWaiting,
} from "@menao/core";
import { AudioLines, MessageCircle, Mic } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useAssistant } from "@/components/pro/assistant";
import { Button, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { holdReady } from "@/lib/artisan/calls-client";
import { cancelPreparation, laterTrust, setTrust } from "@/lib/artisan/preparations-client";
import type { AnyRoute } from "@/lib/route";
import { frenchSpacing } from "@/lib/site/typography";
import { BoardPanel, Box, Leaving, capital, clock } from "./board-parts";
import { useBoardRefresh, useNow, useReadyRefresh } from "./use-board";

const t = fr.pro.agent.board;
const link = `inline-flex min-h-6 items-center rounded-sm font-semibold text-ink ${focusRing}`;

const hrefOf = (p: Preparation): string | null => {
  if (p.demande) return `/pro/demandes/${p.demande}`;
  if (!p.chantier) return null;
  if (p.geste === "devis") return `/pro/chantiers/${p.chantier}/devis`;
  return p.view.sms ? `/pro/chantiers/${p.chantier}` : `/pro/messages/${p.chantier}`;
};

/** Un départ : le temps qu'il reste, ce qui part, et « Annuler ». */
function Departure({ p, now }: { p: Preparation; now: Date }) {
  const refresh = useBoardRefresh();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const left = Math.max(0, Date.parse(p.le ?? "") - now.getTime());
  const whole = Math.max(1, Date.parse(p.le ?? "") - Date.parse(p.depuis ?? p.le ?? ""));
  const near = left < 60 * 60_000;
  return (
    <div className="mn-attend">
      {near && (
        <span
          className="mn-minut"
          style={{ "--p": Math.min(100, Math.round((left / whole) * 100)) } as React.CSSProperties}
        >
          <b>{frenchSpacing(`${Math.max(1, Math.round(left / 60_000))} min`)}</b>
        </span>
      )}
      <span className="min-w-0 flex-1">
        <b>{preparationSaid(p)}</b>
        {!near && p.le && (
          <span className="mn-gris block">{frenchSpacing(t.leaves(departureSaid(p.le, now)))}</span>
        )}
        {error ? (
          <span role="alert" className="block text-sm font-medium text-danger">
            {error}
          </span>
        ) : (
          p.texte && <span className="mn-gris line-clamp-2">{frenchSpacing(`« ${p.texte} »`)}</span>
        )}
      </span>
      <Button
        type="button"
        variant="secondary"
        block={false}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(await cancelPreparation(p.id));
          await refresh();
          setBusy(false);
        }}
      >
        {t.cancel}
      </Button>
    </div>
  );
}

/** « Je m'en occupe ? » : après dix accords sans rien changer. */
function Offer({
  offer,
  onSettings,
}: {
  offer: NonNullable<PreparationBoard["proposition"]>;
  onSettings: () => void;
}) {
  const { voice } = useAssistant();
  const refresh = useBoardRefresh();
  const [state, setState] = useState<"ask" | "yes" | "no">("ask");
  const [error, setError] = useState<string | null>(null);
  const { geste, nombre } = offer;
  if (state === "no") return null;
  if (state === "yes")
    return (
      <div role="status" className="mn-parti">
        <span>
          {t.taken(t.takenWhat[geste] ?? "", voice.gender === "m")}
          <small>{t.takenText}</small>
        </span>
        <button type="button" onClick={onSettings} className={focusRing}>
          {t.settings}
        </button>
      </div>
    );
  return (
    <div className="mn-propose">
      <p>{frenchSpacing(t.offer(nombre, t.offerWhat[geste] ?? ""))}</p>
      {error && <p role="alert">{error}</p>}
      <div className="r">
        <button
          type="button"
          className={focusRing}
          onClick={async () => {
            const refused = await setTrust(geste, true);
            if (refused) setError(refused);
            else setState("yes");
          }}
        >
          {t.offerYes}
        </button>
        <button
          type="button"
          className={`c ${focusRing}`}
          onClick={async () => {
            setState("no");
            await laterTrust(geste);
            await refresh();
          }}
        >
          {t.offerNo}
        </button>
      </div>
    </div>
  );
}

/** « La journée de Manon » (F-483, ADR 0644) : ce qui va partir, ce qu'elle a fait, heure par heure. */
export function BoardJournal({
  board,
  call,
  onClose,
  onPile,
  onSettings,
  onTalk,
  onSpeak,
  onVisit,
}: {
  board: PreparationBoard;
  /** Ce que ses appels ont laissé (F-510). */
  call: ReadyPile | null;
  onClose: () => void;
  onPile: () => void;
  onSettings: () => void;
  onTalk: () => void;
  /** Lui parler, raconter une visite (F-485) ; absents dans l'espace d'exemples. */
  onSpeak?: () => void;
  onVisit?: () => void;
}) {
  const { name, voice } = useAssistant();
  const now = useNow();
  // Départs montrés à l'ouverture et disparus sans être partis : annulés ici.
  const [known, setKnown] = useState(board.partent);
  const fresh = board.partent.filter((p) => !known.some((k) => k.id === p.id));
  if (fresh.length > 0) setKnown([...known, ...fresh]);
  const cancelled = known.filter(
    (k) =>
      !board.partent.some((p) => p.id === k.id) &&
      !board.faites.some((p) => p.id === k.id) &&
      k.le !== null &&
      Date.parse(k.le) > now.getTime(),
  );
  // L'offre reste à l'écran une fois acceptée, le temps de le dire.
  const [offer] = useState(board.proposition);
  const lines = board.faites.map((p) => ({
    key: `${p.id}-${p.geste}`,
    at: p.le ?? "",
    text: preparationSaid(p, true),
    who: p.seule ? t.alone(voice.gender === "m") : t.forYou,
    href: hrefOf(p),
  }));
  if (board.matin) {
    lines.push({
      key: "matin",
      at: board.matin,
      text: t.morning,
      who: t.forYou,
      href: null,
    });
  }
  lines.sort((a, b) => b.at.localeCompare(a.at));
  const waiting = board.pretes.length + readyWaiting(call).length;
  const leaving = readyLeaving(call);
  const reread = useReadyRefresh();
  return (
    <BoardPanel title={t.journal(name)} detail={capital(agentDay(parisToday()))} onClose={onClose}>
      <div className="mn-corps">
        {waiting > 0 && (
          <Box title={t.yours}>
            <div className="mn-attend">
              <b className="flex-1">{t.ready(waiting)}</b>
              <Button type="button" block={false} onClick={onPile}>
                {t.see}
              </Button>
            </div>
          </Box>
        )}
        {board.partent.length + leaving.length > 0 && (
          <Box title={t.leaving}>
            <div className="flex flex-col gap-4">
              {leaving.map((thing) => (
                <Leaving
                  key={thing.card.id}
                  text={thing.card.view.titre}
                  detail={
                    thing.card.part_le
                      ? t.leaves(departureSaid(thing.card.part_le, now))
                      : undefined
                  }
                  onCancel={async () => {
                    const refused = await holdReady(thing.card.id);
                    await reread();
                    return refused;
                  }}
                />
              ))}
              {board.partent.map((p) => (
                <Departure key={p.id} p={p} now={now} />
              ))}
            </div>
          </Box>
        )}
        {cancelled.map((p) => (
          <Leaving
            key={p.id}
            text={t.cancelled}
            detail={t.cancelledText(p.view.client ?? fr.pro.followUp.yourClientFallback)}
          />
        ))}
        <Box title={t.done}>
          {lines.length === 0 ? (
            <p className="mn-gris">{t.nothing}</p>
          ) : (
            <ul className="mn-jour">
              {lines.map((l) => (
                <li key={l.key}>
                  <time dateTime={l.at}>{frenchSpacing(clock(l.at))}</time>
                  <span>
                    {frenchSpacing(l.text)}
                    <small>{l.who}</small>
                  </span>
                  {l.href ? (
                    <Link href={l.href as AnyRoute} onClick={onClose} className={link}>
                      {t.see}
                      <span className="sr-only"> : {l.text}</span>
                    </Link>
                  ) : l.key === "matin" ? (
                    <button type="button" onClick={onTalk} className={link}>
                      {t.see}
                      <span className="sr-only"> : {l.text}</span>
                    </button>
                  ) : (
                    <span />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Box>
        {offer && <Offer offer={offer} onSettings={onSettings} />}
      </div>
      <footer className="mn-pied">
        <div className="flex gap-2">
          <div className="min-w-0 flex-1 [&>button]:w-full">
            <Button type="button" variant="secondary" size="lg" onClick={onTalk}>
              <MessageCircle aria-hidden="true" className="size-5" />
              {t.ask(name)}
            </Button>
          </div>
          {onSpeak && (
            <button
              type="button"
              onClick={onSpeak}
              aria-label={fr.pro.agent.talk.start(name)}
              title={fr.pro.agent.talk.start(name)}
              className={`inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-white transition hover:bg-primary-strong active:scale-95 ${focusRing}`}
            >
              <AudioLines aria-hidden="true" className="size-5.5" />
            </button>
          )}
        </div>
        {onVisit && (
          <Button type="button" variant="ghost" onClick={onVisit}>
            <Mic aria-hidden="true" className="size-5" />
            {fr.pro.agent.visit.action}
          </Button>
        )}
      </footer>
    </BoardPanel>
  );
}
