"use client";

import {
  departureSaid,
  isWatch,
  preparationSaid,
  type Preparation,
  WEATHER_SOURCE,
} from "@menao/core";
import type { Route } from "next";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AssistantFace } from "@/components/pro/assistant";
import { Button, buttonClasses, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  cancelPreparation,
  dropPreparation,
  goPreparation,
  laterPreparation,
  sentPreparation,
} from "@/lib/artisan/preparations-client";
import { frenchSpacing } from "@/lib/site/typography";
import { callAgent } from "./agent";
import {
  BoardPanel,
  Box,
  Figures,
  Leaving,
  MessageField,
  Plan,
  Reasons,
  Slots,
} from "./board-parts";
import { useBoardRefresh, useNow } from "./use-board";

const t = fr.pro.agent.board;
/** Accordée : ce qui part, et quand. */
type Gone = { p: Preparation; at: string };
const quiet = `inline-flex min-h-10 items-center rounded-pill px-3 text-[0.9375rem] max-sm:px-2 max-sm:text-sm font-semibold text-muted-foreground hover:text-foreground ${focusRing}`;

const clientOf = (p: Preparation) => p.view.client ?? fr.pro.followUp.yourClientFallback;
const WATCHED = {
  argent: () => "/pro/argent",
  agenda: () => "/pro/agenda",
  chantier: (id: string | null) => (id ? `/pro/chantiers/${id}` : null),
};
function watched(p: Preparation) {
  const { ecran } = p.view;
  const href = ecran ? WATCHED[ecran](p.chantier) : null;
  return ecran && href ? { href, label: t.screens[ecran] } : null;
}
const screenOf = (p: Preparation): { href: string; label: string } | null =>
  isWatch(p.geste)
    ? watched(p)
    : p.demande
      ? { href: `/pro/demandes/${p.demande}`, label: t.seeRequest }
      : p.chantier && !p.view.sms && p.geste !== "devis"
        ? { href: `/pro/messages/${p.chantier}`, label: t.seeTalk }
        : null;

/** Une chose à la fois : ce qu'elle a préparé, ce qu'elle en dit, et l'accord de l'artisan. */
function Card({
  p,
  sent,
  onNext,
  onClose,
}: {
  p: Preparation;
  /** Ce qui vient d'être accordé, juste avant. */
  sent: ReactNode;
  /** Heure de départ, ou « plus tard ». */
  onNext: (at: string | null, later?: boolean) => void;
  onClose: () => void;
}) {
  const refresh = useBoardRefresh();
  const { view } = p;
  const slots = view.creneaux ?? [];
  const [text, setText] = useState(p.texte ?? "");
  const [chosen, setChosen] = useState(() => slots.map((s) => s.debut));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const who = clientOf(p);
  const screen = screenOf(p);
  const watch = isWatch(p.geste);
  const act = watch ? view.gestes?.[0] : undefined;
  const run = async (act: () => Promise<{ error: string | null; at?: string }>, later = false) => {
    setBusy(true);
    const { error: refused, at } = await act();
    setBusy(false);
    if (refused) return setError(refused);
    void refresh();
    onNext(at ?? null, later);
  };
  const put = (act: Promise<string | null>, later = false) =>
    run(async () => ({ error: await act }), later);
  const go = () =>
    run(async () => {
      const result = await goPreparation(
        p.id,
        p.texte === null ? null : text,
        p.geste === "creneaux" ? chosen : undefined,
      );
      return "error" in result ? result : { error: null, at: result.at };
    });
  const empty = p.geste === "creneaux" && chosen.length === 0;
  const blank = p.texte !== null && !text.trim();
  return (
    <>
      <div className="mn-corps">
        {sent}
        <div className="mn-carte">
          <h3>{frenchSpacing(view.titre)}</h3>
          {view.dit && <p className="mn-dit">{frenchSpacing(view.dit)}</p>}
          {p.geste === "creneaux" &&
            (slots.length > 0 ? (
              <Box title={t.slotsTitle(slots.length)}>
                <Slots list={slots} chosen={chosen} onChange={setChosen} />
              </Box>
            ) : (
              <p className="mn-gris">{t.noSlots}</p>
            ))}
          {view.plan && (
            <Box title={t.change}>
              <Plan plan={view.plan} />
            </Box>
          )}
          {p.texte !== null && (
            <Box title={p.geste === "reponse" ? t.yourReply : t.yourMessage}>
              <MessageField
                aria-label={p.geste === "reponse" ? t.yourReply : t.yourMessage}
                value={text}
                maxLength={view.max ?? 2000}
                onChange={(event) => setText(event.target.value)}
              />
            </Box>
          )}
          {view.sms && <p className="mn-gris">{t.smsNote}</p>}
          {watch && (
            <>
              {!!view.chiffres?.length && <Figures list={view.chiffres} />}
              {!!view.raisons?.length && (
                <Box>
                  <Reasons list={view.raisons} next={p.geste !== "bilan"} />
                </Box>
              )}
              <p className="mn-gris">{p.geste === "meteo" ? WEATHER_SOURCE : t.watchNote}</p>
            </>
          )}
          {p.geste === "devis" && (
            <>
              {!!view.points?.length && (
                <Box>
                  <Reasons list={view.points.map((texte) => ({ texte, attention: true }))} />
                </Box>
              )}
              <p className="mn-gris">{t.quoteNote}</p>
            </>
          )}
        </div>
      </div>
      <footer className="mn-pied">
        {error && (
          <p role="alert" className="px-1 pb-1 text-sm font-medium text-danger">
            {error}
          </p>
        )}
        {watch ? (
          <Button
            type="button"
            size="lg"
            disabled={busy}
            onClick={() => {
              if (!act) return void put(dropPreparation(p.id));
              // Vu : la suite se fait dans la discussion.
              void dropPreparation(p.id).then(refresh);
              callAgent(act.demande);
            }}
          >
            {act?.texte ?? t.seen}
          </Button>
        ) : p.geste === "devis" ? (
          <Link
            href={`/pro/chantiers/${p.chantier}/devis` as Route}
            onClick={() => {
              // Vu : la relecture reste sur la page du devis.
              void dropPreparation(p.id).then(refresh);
              onClose();
            }}
            className={buttonClasses({ size: "lg" })}
          >
            {t.openQuote}
          </Link>
        ) : view.sms ? (
          <a
            href={`sms:${view.sms}?&body=${encodeURIComponent(text)}`}
            aria-disabled={blank || undefined}
            onClick={() => void put(sentPreparation(p.id, text))}
            className={buttonClasses({ size: "lg" })}
          >
            {t.sms}
          </a>
        ) : (
          <Button
            type="button"
            size="lg"
            disabled={busy || empty || blank}
            onClick={() => void go()}
          >
            {empty ? t.advice.pick : view.plan ? t.shift : t.send[p.geste]?.(who)}
          </Button>
        )}
        <div className="d">
          <button
            type="button"
            disabled={busy}
            onClick={() => void put(laterPreparation(p.id), true)}
            className={quiet}
          >
            {t.later}
          </button>
          {(!watch || act) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void put(dropPreparation(p.id))}
              className={quiet}
            >
              {watch ? t.seen : p.geste === "devis" ? t.dropQuote : t.drop}
            </button>
          )}
          {screen && (
            <Link href={screen.href as Route} onClick={onClose} className={quiet}>
              {screen.label}
            </Link>
          )}
        </div>
      </footer>
    </>
  );
}

const goneText = ({ p }: Gone) => (p.view.plan ? t.shifted(clientOf(p)) : preparationSaid(p, true));

/**
 * « C'est prêt » (F-483, ADR 0644) : une carte par chose préparée, la plus pressée d'abord. La liste
 * est celle de l'ouverture ; ce qui arrive entre-temps attend la prochaine fois.
 */
export function BoardPile({
  ready,
  first,
  delay,
  onClose,
  onJournal,
}: {
  ready: readonly Preparation[];
  /** Ouverte sur cette préparation. */
  first?: string;
  /** Temps pour annuler, en minutes. */
  delay: number;
  onClose: () => void;
  onJournal: () => void;
}) {
  const now = useNow();
  const refresh = useBoardRefresh();
  const [items, setItems] = useState(() =>
    [...ready].sort((a, b) => Number(b.id === first) - Number(a.id === first)),
  );
  const [at, setAt] = useState(0);
  const [gone, setGone] = useState<Gone[]>([]);
  const [kept, setKept] = useState(false);
  const p = items[at];
  const strip = (g: Gone) => (
    <Leaving
      key={g.p.id}
      text={goneText(g)}
      detail={t.leaves(departureSaid(g.at, now))}
      onCancel={async () => {
        const error = await cancelPreparation(g.p.id);
        void refresh();
        if (error) return error;
        // Arrêtée : elle revient à la fin de la pile.
        setGone((list) => list.filter((x) => x !== g));
        setItems((list) => [...list, g.p]);
        return null;
      }}
    />
  );
  if (p) {
    const last = gone.at(-1);
    return (
      <BoardPanel
        title={t.title}
        detail={t.step(at + 1, items.length, p.view.de)}
        onClose={onClose}
      >
        <div className="mn-pas" aria-hidden="true">
          {items.map((x, i) => (
            <i key={`${x.id}-${i}`} className={i < at ? "ok" : i === at ? "la" : undefined} />
          ))}
        </div>
        <Card
          key={`${p.id}-${at}`}
          p={p}
          sent={last && strip(last)}
          onNext={(when, later) => {
            if (later) setKept(true);
            if (when) setGone((list) => [...list, { p, at: when }]);
            setAt(at + 1);
          }}
          onClose={onClose}
        />
      </BoardPanel>
    );
  }
  // Tout part dans le temps d'annuler, ou plus tard (soir, dimanche).
  const soon = gone.every((g) => Date.parse(g.at) - now.getTime() <= delay * 60_000);
  return (
    <BoardPanel title={t.doneTitle} detail={t.doneSub} onClose={onClose}>
      <div className="mn-corps">
        <div className="mn-carte mn-fin">
          <AssistantFace className="size-24" />
          <h3>{gone.length > 0 ? t.settled : kept ? t.waiting : t.allSeen}</h3>
          <p className="mn-dit">
            {gone.length === 0
              ? kept
                ? t.waitingText
                : t.allSeenText
              : soon
                ? t.settledText(delay)
                : t.settledLater}
          </p>
        </div>
        {gone.map(strip)}
      </div>
      <footer className="mn-pied">
        <Button type="button" size="lg" onClick={onJournal}>
          {t.seeDay}
        </Button>
      </footer>
    </BoardPanel>
  );
}
