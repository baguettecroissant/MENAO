"use client";

import { IMPORT_PILES, type ImportPile } from "@menao/core";
import { CircleAlert, Copy, FileText, TriangleAlert, Upload, X } from "lucide-react";
import { type DragEvent, useEffect, useRef, useState } from "react";
import { Drawer } from "@/components/drawer";
import { GUIDES, type LocalRejection, reprise } from "@/i18n/reprise";
import type { ImportFile, ImportModel } from "@/lib/artisan/data-import";
import {
  depositFiles,
  type LotProgress,
  readFiles,
  removeLot,
  useImportRunner,
} from "@/lib/artisan/data-import-runner";
import { useProSpace } from "../app/space-context";
import { Head, Obj, PILE_OBJECTS, useImport } from "./import-kit";

const t = reprise.deposit;
const ACCEPT = ".xlsx,.xls,.csv,.pdf,.zip,.jpg,.jpeg,.png,.heic,.heif,.doc,.docx,image/*";
/** Au-delà, le tri prend assez de temps pour faire autre chose. */
const LONG = 30;

/** Sortir ses données de l'ancien logiciel, puis tout déposer dans le carton. */
export function DepositStep() {
  const { state, go } = useImport();
  const source = state.current?.source ?? "autre";
  const guide = GUIDES[source];
  const name = source === "autre" || guide.own ? null : guide.name;
  const [message, setMessage] = useState(false);
  const asked = IMPORT_PILES.filter((k) => guide[k] === "ask");
  return (
    <div className="page s-sortir">
      <Head
        title={name ? t.titleFrom(name) : t.titleOwn}
        back={{ label: t.back, onClick: () => go("origine") }}
      />
      {guide.warning && (
        <p className="alert">
          <TriangleAlert aria-hidden="true" size={20} />
          <span>{guide.warning}</span>
        </p>
      )}
      <div className="two">
        <div className="card guide">
          {IMPORT_PILES.map((pile) => {
            const path = guide[pile];
            return (
              <section key={pile} className="gd">
                <Obj name={PILE_OBJECTS[pile]} />
                <div>
                  <h3>{reprise.kinds[pile]}</h3>
                  {guide.own || !path ? (
                    <p className="muted">{t.own[pile]}</p>
                  ) : path === "ask" ? (
                    <div className="askl">
                      <p className="muted">{t.ask(name)}</p>
                      <button type="button" className="btn" onClick={() => setMessage(true)}>
                        <Copy aria-hidden="true" size={18} />
                        {t.copyMessage}
                      </button>
                    </div>
                  ) : (
                    <ol className="path">
                      {path.map((place) => (
                        <li key={place}>{place}</li>
                      ))}
                    </ol>
                  )}
                  {guide.tips?.[pile] && <p className="muted">{guide.tips[pile]}</p>}
                </div>
              </section>
            );
          })}
        </div>
        <DropBox />
      </div>
      <MessageDrawer open={message} asked={asked} name={name} onClose={() => setMessage(false)} />
    </div>
  );
}

function MessageDrawer({
  open,
  asked,
  name,
  onClose,
}: {
  open: boolean;
  asked: readonly ImportPile[];
  name: string | null;
  onClose: () => void;
}) {
  const { say } = useImport();
  const { firstName, company } = useProSpace();
  const text = t.message(
    asked,
    [firstName, company].filter((line): line is string => Boolean(line)),
  );
  return (
    <Drawer open={open} onClose={onClose} title={t.messageTitle(name)} backLabel={reprise.close}>
      <div className="grp wide">
        <pre className="msg">{text}</pre>
        <button
          type="button"
          className="btn p big full"
          onClick={async () => {
            const copied = await navigator.clipboard.writeText(text).then(
              () => true,
              () => false,
            );
            onClose();
            say(copied ? t.copied : t.copyRefused);
          }}
        >
          <Copy aria-hidden="true" size={20} />
          {t.copy}
        </button>
      </div>
    </Drawer>
  );
}

/** Le carton : choisir ses fichiers, les voir se ranger. */
function DropBox() {
  const { ctx, state, model, go, say } = useImport();
  const runner = useImportRunner();
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  const importId = state.current?.id;

  // Retour sur la page : ce qui était déposé sans être lu se lit maintenant.
  useEffect(() => {
    readFiles(
      ctx,
      model.waiting.filter((f) => !(f.id in runner.stuck)),
    );
  }, [ctx, model.waiting, runner.stuck]);

  const files = state.files.filter((f) => f.status !== "repris");
  const names = [...new Set([...files.map((f) => f.lot), ...Object.keys(runner.lots)])];
  const sending = Object.values(runner.lots).some((l) => l.opening || l.sent < l.total);
  // Un envoi coupé est perdu ; la lecture, elle, reprend au retour.
  useEffect(() => {
    if (!sending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [sending]);

  const choose = (chosen: FileList | null) => {
    if (!chosen?.length || !importId) return;
    void depositFiles(ctx, importId, state.files, [...chosen]);
    box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    choose(event.dataTransfer.files);
  };
  const pick = () => input.current?.click();
  const stuck = model.waiting.filter((f) => f.id in runner.stuck);
  const left = model.waiting.length - stuck.length;
  const busy = sending || left > 0;
  const read = files.length - model.waiting.length > 0;

  return (
    <div
      ref={box}
      className="card drop"
      data-over={over || undefined}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={ACCEPT}
        onChange={(event) => {
          choose(event.target.files);
          event.target.value = "";
        }}
      />
      {names.length === 0 ? (
        <>
          <Obj name="carton" className="box" />
          <h2>{over ? t.dropHere : t.box}</h2>
          <p className="muted">{t.boxLead}</p>
          <button type="button" className="btn p big full" onClick={pick}>
            <Upload aria-hidden="true" size={20} />
            {t.choose}
          </button>
          <p className="muted sm">{t.formats}</p>
        </>
      ) : (
        <>
          <div className="sortbox">
            <Obj name="carton" className="box" />
          </div>
          <h2 aria-live="polite">{busy ? t.sorting : stuck.length ? t.sortedPart : t.sorted}</h2>
          {left > LONG && !sending && <p className="muted">{t.elsewhere}</p>}
          <ul className="files">
            {names.map((lot) => (
              <Lot
                key={lot}
                name={lot}
                files={files.filter((f) => f.lot === lot)}
                progress={runner.lots[lot]}
                pages={runner.reading}
                stuck={runner.stuck}
                found={model}
                onRemove={async () => {
                  if (!(await removeLot(ctx, files, lot))) say(reprise.failed);
                }}
              />
            ))}
          </ul>
          {stuck.length > 0 && (
            <button type="button" className="btn full" onClick={() => readFiles(ctx, stuck)}>
              {reprise.retry}
            </button>
          )}
          {read && (!busy || files.length > LONG) && (
            <button type="button" className="btn p big full" onClick={() => go("verifier")}>
              {t.check}
            </button>
          )}
          {!sending && (
            <button type="button" className="btn w full" onClick={pick}>
              {t.add}
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** Ce qu'un fichier choisi a donné, pile par pile. */
function foundIn(
  files: readonly ImportFile[],
  model: ImportModel,
): [ImportPile | "autre", number][] {
  const ids = new Set(files.map((f) => f.id));
  const clients = model.clients.files.filter((f) => ids.has(f.file.id));
  const prices = model.prix.files.filter((f) => ids.has(f.file.id));
  const kind = (k: ImportFile["kind"]) => files.filter((f) => f.status === "lu" && f.kind === k);
  return [
    ["clients", clients.reduce((n, f) => n + f.ready.length + f.toFix.length, 0)],
    ["prix", prices.reduce((n, f) => n + f.lines.length, 0)],
    ["devis", kind("devis").length],
    ["factures", kind("factures").length],
  ];
}

function Lot({
  name,
  files,
  progress,
  pages,
  stuck,
  found: model,
  onRemove,
}: {
  name: string;
  files: readonly ImportFile[];
  progress: LotProgress | undefined;
  pages: Record<string, { done: number; total: number } | null>;
  stuck: Record<string, "lecture" | "quota">;
  found: ImportModel;
  onRemove: () => void;
}) {
  const waiting = files.filter((f) => f.status === "depose");
  const reading = waiting.filter((f) => !(f.id in stuck));
  const stopped = waiting.find((f) => f.id in stuck);
  const unsent = progress ? progress.total - progress.sent : 0;
  const busy = progress?.opening || unsent > 0 || reading.length > 0;
  const found = foundIn(files, model).filter(([, n]) => n > 0);
  const aside: { name: string; why: string }[] = [
    ...(progress?.failed ?? []).map((f) => ({ name: f.name, why: t.rejected[f.why] })),
    ...files
      .filter((f) => f.status === "lu" && f.kind === "autre")
      .map((f) => ({ name: f.name, why: t.rejected[f.reason ?? "autre"] })),
  ];
  const onlyPdf = files.length === 1 && reading[0] ? pages[reading[0].id] : null;
  const first = found[0]?.[0];
  const line = progress?.opening
    ? t.opening
    : unsent > 0
      ? t.sending(progress?.sent ?? 0, progress?.total ?? 1)
      : reading.length > 0
        ? onlyPdf
          ? t.reading(onlyPdf.done, onlyPdf.total)
          : t.reading(files.length - reading.length, files.length)
        : stopped
          ? t.rejected[(stuck[stopped.id] satisfies LocalRejection | undefined) ?? "lecture"]
          : [
              ...found.map(([k, n]) => t.found[k](n)),
              // Seul dans son fichier, le motif se lit tout de suite.
              ...(aside.length === 0
                ? []
                : found.length === 0 && aside.length === 1
                  ? [aside[0]?.why]
                  : [t.found.autre(aside.length)]),
            ].join(", ");
  const details = !busy && aside.length > 0 && (found.length > 0 || aside.length > 1);
  return (
    <li className={busy ? "now" : found.length ? "ok" : "ko"}>
      <span className="fi">
        {busy || found.length ? (
          <FileText aria-hidden="true" size={20} />
        ) : (
          <CircleAlert aria-hidden="true" size={20} />
        )}
      </span>
      <span className="t">
        <b>{name}</b>
        <span>{line}</span>
        {details && (
          <details>
            <summary>{t.aside(aside.length)}</summary>
            <ul>
              {aside.slice(0, 50).map((a, i) => (
                <li key={i}>
                  <b>{a.name.split("/").at(-1)}</b> {a.why}
                </li>
              ))}
            </ul>
          </details>
        )}
      </span>
      {!busy && first && first !== "autre" && <Obj name={PILE_OBJECTS[first]} />}
      {!busy && (
        <button type="button" className="rm" aria-label={t.remove(name)} onClick={onRemove}>
          <X aria-hidden="true" size={18} />
        </button>
      )}
    </li>
  );
}
