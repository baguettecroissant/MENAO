"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { pictured } from "../../pro-landing/stills";
import { fold, useStage } from "../use-stage";
import "./building.css";
import type { BuildingPlayer } from "./player";
import { OPEN, TALL, WIDE, type Layout } from "./rooms";

type Trade = { code: string; label: string };
/** Longueur de la visite, en hauteurs d'écran. */
const LENGTH = 4.6;
const ORDER = WIDE.rooms.flatMap(({ code }) => code ?? []);

/** Place d'une pièce sur la photo, en pourcentage : gauche, haut, largeur, hauteur. */
function spot({ all, rooms, size }: Layout, code: string | null, prefix: string) {
  const room = rooms.find((one) => one.code === code);
  const box = (code && (room?.tag ?? room?.box)) || all;
  const part = (v: number, axis: 0 | 1) => `${((v / size[axis]) * 100).toFixed(2)}%`;
  return {
    [`--${prefix}x`]: part(box[0], 0),
    [`--${prefix}y`]: part(box[1], 1),
    [`--${prefix}w`]: part(box[2] - box[0], 0),
    [`--${prefix}h`]: part(box[3] - box[1], 1),
  };
}
const place = (code: string | null) =>
  ({ ...spot(WIDE, code, "w"), ...spot(TALL, code, "t") }) as CSSProperties;
const SPOTS = new Map(ORDER.map((code) => [code, place(code)]));
const ALL = place(null);

/**
 * Tous les métiers (F-01) : un immeuble ancien en coupe, le soir. Au défilement, la caméra
 * le visite et chaque pièce s'allume au nom du métier qui la rénove ; à la fin, tout l'immeuble est
 * allumé, chaque pièce mène à la page de son métier et la cage d'escalier à tous les métiers. Sans
 * animation : l'immeuble allumé, avec ses étiquettes.
 */
export function BuildingStage({ trades }: { trades: readonly Trade[] }) {
  const block = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<HTMLDivElement>(null);
  const player = useRef<BuildingPlayer | null>(null);
  const progress = useRef(0);
  const [step, setStep] = useState<{ code: string | null; open: boolean }>({
    code: null,
    open: false,
  });
  const [ready, setReady] = useState(false);

  useStage(block, (p) => {
    progress.current = p;
  });
  useEffect(() => {
    const root = block.current!;
    if (!("live" in root.dataset)) return;
    let gone = false;
    let asked = false;
    const still = async (clean?: () => void) => {
      await pictured(root.querySelector<HTMLImageElement>(".bd-still > img")!);
      if (gone) return;
      fold(root, () => {
        clean?.();
        root.dataset.still = "";
      });
      setReady(false);
      setStep({ code: null, open: true });
    };
    const start = async () => {
      const { startBuilding } = await import("./player");
      if (gone) return;
      player.current = startBuilding({
        host: host.current!,
        map: map.current!,
        progress: () => progress.current,
        onStep: (code, open) => setStep({ code, open }),
        onReady: () => setReady(true),
        onFail: still,
      });
    };
    const watch = new IntersectionObserver(
      ([entry]) => {
        const near = Boolean(entry?.isIntersecting);
        if (near && !asked) {
          asked = true;
          start().catch(() => still());
        } else if (near) player.current?.resume();
        else player.current?.pause();
      },
      { rootMargin: "110% 0px" },
    );
    watch.observe(root);
    return () => {
      gone = true;
      watch.disconnect();
      player.current?.stop();
      player.current = null;
    };
  }, []);

  const byCode = new Map(trades.map((trade) => [trade.code, trade]));
  const list = ORDER.flatMap((code) => byCode.get(code) ?? []);
  const now = list.findIndex(({ code }) => code === step.code);
  /** Survol ou clavier : la pièce reste allumée, les autres baissent. */
  const light = (code: string | null) => {
    const { rooms } = innerWidth < innerHeight ? TALL : WIDE;
    player.current?.hover(code ? rooms.findIndex((room) => room.code === code) : -1);
  };
  /** Au clavier : la visite passe à la vue d'ensemble, où les étiquettes se lisent. */
  const reach = () => {
    const root = block.current!;
    if (!("live" in root.dataset) || "still" in root.dataset || step.open) return;
    const way = root.offsetHeight - root.firstElementChild!.clientHeight;
    const top = root.getBoundingClientRect().top + scrollY + way * (OPEN + 0.04);
    scrollTo({ top, behavior: "instant" });
  };

  return (
    <div
      ref={block}
      className="bd-block"
      data-head="light"
      data-edge-top="#101f40"
      style={{ "--length": LENGTH } as CSSProperties}
    >
      <div className="bd-stage" data-ready={ready || undefined} data-open={step.open || undefined}>
        <picture className="bd-poster">
          <source media="(max-aspect-ratio: 1/1)" srcSet={TALL.night} />
          <img src={WIDE.night} alt="" loading="lazy" decoding="async" />
        </picture>
        <div ref={host} aria-hidden="true" className="bd-host" />
        <div ref={map} className="bd-map">
          <picture className="bd-still">
            <source media="(max-aspect-ratio: 1/1)" srcSet={TALL.lit} />
            <img src={WIDE.lit} alt="" loading="lazy" decoding="async" />
          </picture>
          <ul aria-label={fr.trust.tradesLabel}>
            {list.map(({ code, label }, k) => (
              <li
                key={code}
                className="bd-spot"
                style={{ ...SPOTS.get(code), "--k": k } as CSSProperties}
              >
                <Link
                  href={`/${code}` as AnyRoute}
                  className="bd-room"
                  onPointerEnter={(event) => event.pointerType === "mouse" && light(code)}
                  onPointerLeave={() => light(null)}
                  onFocus={(event) => {
                    if (!event.target.matches(":focus-visible")) return;
                    reach();
                    light(code);
                  }}
                  onBlur={() => light(null)}
                >
                  <span className="bd-tag">{label}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="bd-spot" style={{ ...ALL, "--k": list.length + 2 } as CSSProperties}>
            <Link
              href="/metiers"
              className="bd-room group"
              onFocus={(event) => event.target.matches(":focus-visible") && reach()}
            >
              <span className="bd-tag bd-all">
                {fr.home.allTrades}
                <ArrowRight
                  aria-hidden="true"
                  className="size-[1.15em] transition-transform group-hover:translate-x-0.5"
                />
              </span>
            </Link>
          </div>
        </div>
        <ul aria-hidden="true" className="bd-names">
          {list.map(({ code, label }, k) => (
            <li
              key={code}
              data-state={now < 0 ? "next" : k < now ? "past" : k > now ? "next" : "now"}
            >
              <Link href={`/${code}` as AnyRoute} tabIndex={-1}>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
