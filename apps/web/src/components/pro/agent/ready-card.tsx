"use client";

import {
  AGENT_AGREED,
  agentCardDetails,
  type AgentTable,
  agentTypography,
  type ReadyThing,
  readyWords,
} from "@menao/core";
import { Camera, FileUp } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { Button, buttonClasses, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { attachTicket, dropReady, goReady, seenReady } from "@/lib/artisan/calls-client";
import type { AnyRoute } from "@/lib/route";
import { frenchSpacing } from "@/lib/site/typography";
import { Box, MessageField } from "./board-parts";
import { useReadyRefresh } from "./use-board";
import "./call.css";

const t = fr.pro.agent.call.ready;
const tb = fr.pro.agent.board;
const tt = fr.pro.agent.card;
/** Au-delà, la carte ne se lit plus d'un coup d'œil : le reste se voit sur le devis. */
const LINES = 6;

/** Lignes et total d'un devis ou d'une facture, à lire d'un coup d'œil. */
function Ledger({ table }: { table: AgentTable }) {
  const rows = table.lignes.slice(0, LINES);
  const more = table.reste + table.lignes.length - rows.length;
  const total = table.totaux.find((l) => l.fort) ?? table.totaux.at(-1);
  return (
    <div className="mn-lg">
      {rows.map((row, at) => (
        <div key={at} className="contents">
          <span>{agentTypography(row.nom)}</span>
          <b className={row.total ? undefined : "w"}>
            {row.total ? `${row.moins ? "- " : ""}${row.total}` : tt.table.toPrice}
          </b>
        </div>
      ))}
      {more > 0 && <span className="col-span-2 text-muted-foreground">{t.more(more)}</span>}
      {total && (
        <div className="contents">
          <span className="t">{agentTypography(total.nom)}</span>
          <b className="t">{total.valeur}</b>
        </div>
      )}
    </div>
  );
}

/**
 * Une chose prête après un appel (F-510, ADR 0669) : un geste à valider, un ticket à photographier,
 * un devis à relire. Rien ne part sans lui, et un devis ne part jamais d'ici.
 */
export function ReadyCard({
  thing,
  sent,
  onNext,
  onClose,
}: {
  thing: ReadyThing;
  /** Ce qui vient d'être décidé, juste avant. */
  sent: ReactNode;
  /** Accordée, avec l'heure du départ s'il y en a une ; `null` : plus tard, ou écartée. */
  onNext: (gone: { at: string | null } | null, later?: boolean) => void;
  onClose: () => void;
}) {
  const { genre, card, client } = thing;
  const refresh = useReadyRefresh();
  const { view } = card;
  const words = readyWords(thing);
  const [text, setText] = useState(view.texte ?? "");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const run = async (
    work: () => Promise<{ error: string | null; at?: string }>,
    next: (at: string | null) => void,
  ) => {
    setBusy(true);
    setError(null);
    const { error: refused, at } = await work().catch(() => ({ error: tb.failed, at: undefined }));
    setBusy(false);
    if (refused) setError(refused);
    else next(at ?? null);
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
      (at) => onNext({ at }),
    );
  const ticket = (list: FileList | null) => {
    const picked = list?.[0];
    if (!picked || !thing.depense) return;
    const expense = thing.depense;
    void run(
      async () => ({ error: await attachTicket(expense, picked) }),
      () => onNext({ at: null }),
    );
  };
  const blank = view.texte !== undefined && !text.trim();
  // Le titre de la carte les dit déjà.
  const details =
    view.texte === undefined
      ? []
      : agentCardDetails(view).filter((line) => line !== words.titre && line !== client);
  return (
    <>
      <div className="mn-corps">
        {sent}
        <div className="mn-carte">
          <h3>{agentTypography(words.titre)}</h3>
          {words.dit && <p className="mn-dit">{agentTypography(words.dit)}</p>}
          {view.tableau && (
            <Box>
              <Ledger table={view.tableau} />
            </Box>
          )}
          {details.length > 0 && (
            <p className="mn-gris first-letter:uppercase">{agentTypography(details.join(" · "))}</p>
          )}
          {view.texte !== undefined && (
            <Box title={tb.yourMessage}>
              <MessageField
                aria-label={tb.yourMessage}
                value={text}
                maxLength={view.max ?? 2000}
                onChange={(event) => setText(event.target.value)}
              />
            </Box>
          )}
          {genre === "ticket" && (client || view.details.length > 1) && (
            <Box title={t.expense}>
              <div className="mn-lg">
                {[
                  ...view.details.slice(1).map((line) => ({ nom: line, valeur: "" })),
                  ...(client ? [{ nom: t.site, valeur: client }] : []),
                ].map(({ nom, valeur }) => (
                  <div key={nom} className="contents">
                    <span className={valeur ? undefined : "col-span-2"}>
                      {agentTypography(nom)}
                    </span>
                    {valeur && <b>{agentTypography(valeur)}</b>}
                  </div>
                ))}
              </div>
            </Box>
          )}
          {genre === "devis" && <p className="mn-gris">{frenchSpacing(tb.quoteNote)}</p>}
          {card.kind === "sms" && <p className="mn-gris">{frenchSpacing(tb.smsNote)}</p>}
          {view.accord && (
            <label className="flex cursor-pointer items-start gap-2.5 text-[0.9375rem] leading-relaxed">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(event) => setAgreed(event.currentTarget.checked)}
                className="mt-0.5 size-5 shrink-0 accent-ink"
              />
              <span>{agentTypography(view.accord)}</span>
            </label>
          )}
        </div>
      </div>
      <footer className="mn-pied">
        {error && (
          <p role="alert" className="px-1 pb-1 text-sm font-medium text-danger">
            {frenchSpacing(error)}
          </p>
        )}
        {genre === "devis" ? (
          <Link
            href={`/pro/chantiers/${String(card.args.chantier_id)}/devis` as AnyRoute}
            onClick={() => {
              // Vu : la relecture reste sur la page du devis.
              void seenReady(card.id).then(refresh);
              onClose();
            }}
            className={buttonClasses({ size: "lg" })}
          >
            {t.openQuote}
          </Link>
        ) : genre === "ticket" ? (
          <>
            <input
              ref={camera}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(event) => {
                ticket(event.target.files);
                event.target.value = "";
              }}
            />
            <input
              ref={file}
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              hidden
              onChange={(event) => {
                ticket(event.target.files);
                event.target.value = "";
              }}
            />
            {/* Au doigt, l'appareil photo ; sur ordinateur, un fichier. */}
            <Button
              type="button"
              size="lg"
              disabled={busy}
              onClick={() => camera.current?.click()}
              className="pointer-fine:hidden"
            >
              <Camera aria-hidden="true" className="size-5" />
              {busy ? t.ticketSending : t.ticket}
            </Button>
            <Button
              type="button"
              size="lg"
              disabled={busy}
              onClick={() => file.current?.click()}
              className="pointer-coarse:hidden"
            >
              <FileUp aria-hidden="true" className="size-5" />
              {busy ? t.ticketSending : t.ticketOn}
            </Button>
          </>
        ) : card.kind === "sms" ? (
          <a
            href={`sms:${view.telephone ?? ""}?&body=${encodeURIComponent(text)}`}
            aria-disabled={blank || undefined}
            onClick={() => void go()}
            className={buttonClasses({ size: "lg" })}
          >
            {tb.sms}
          </a>
        ) : (
          <Button
            type="button"
            size="lg"
            disabled={busy || blank || (view.accord !== undefined && !agreed)}
            onClick={() => void go()}
          >
            {client && view.texte !== undefined ? t.send(client) : view.bouton}
          </Button>
        )}
        <div className="d">
          <button
            type="button"
            disabled={busy}
            onClick={() => onNext(null, true)}
            className={`mn-petit ${focusRing}`}
          >
            {tb.later}
          </button>
          {genre !== "devis" && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(
                  async () => ({
                    error: await (genre === "ticket" ? seenReady : dropReady)(card.id),
                  }),
                  () => onNext(null),
                )
              }
              className={`mn-petit ${focusRing}`}
            >
              {genre === "ticket" ? t.noTicket : t.drop}
            </button>
          )}
        </div>
      </footer>
    </>
  );
}
