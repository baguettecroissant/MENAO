"use client";

import { useEffect, useRef, useState } from "react";
import {
  demoFloorArea,
  demoLineCents,
  demoLinesCents,
  measureDemoRooms,
  type DemoRoom,
} from "@menao/core";
import { SOFTWARE_PAGE } from "@/content/logiciel";
import { formatEuros } from "@/lib/format";
import { AddOption } from "./add-option";
import { useCounted, useSeenOnce } from "./motion";

const t = SOFTWARE_PAGE.plans;

type PlanRoom = DemoRoom & { name: keyof typeof t.rooms; x: number; y: number; shift?: number };
/** Maison de 11 m sur 8 m, en centimètres ; `shift` écarte le nom d'une porte. */
const ROOMS: PlanRoom[] = [
  { name: "living", x: 0, y: 0, width: 560, depth: 520, openings: 62_000 },
  { name: "kitchen", x: 0, y: 520, width: 560, depth: 280, openings: 41_000 },
  { name: "hall", x: 560, y: 0, width: 160, depth: 800, openings: 74_000 },
  { name: "bedroom1", x: 720, y: 0, width: 380, depth: 340, openings: 33_000 },
  { name: "bathroom", x: 720, y: 340, width: 380, depth: 180, openings: 17_000 },
  { name: "bedroom2", x: 720, y: 520, width: 380, depth: 280, openings: 33_000, shift: 30 },
];
/** Pièces chiffrées l'une après l'autre quand le plan arrive à l'écran. */
const FIRST = 0;
const NEXT = [1, 3, 5];
const CENTS = { walls: 1600, ceilings: 1500, floor: 4800 };

const WALLS =
  "M0 0H120M400 0H600M680 0H800M1020 0H1100V100M1100 240V400M1100 470V600M1100 720V800H840M800 800H160M60 800H0V680M0 540V420M0 140V0";
const PARTITIONS =
  "M560 0V140M560 240V520M560 660V800M0 520H220M360 520H560M720 0V230M720 310V390M720 460V590M720 670V800M720 340H1100M720 520H1100";
const DETAILS =
  "M120-12H400M120 12H400M120 0H400M800-12h220M800 12h220M800 0h220M1088 100v140M1112 100v140M1088 400v70M1112 400v70M1088 600v120M1112 600v120M-12 140v280M12 140v280M-12 540v140M12 540v140M60 788h100M60 812h100M600 0V80A80 80 0 0 0 680 0M720 230H800A80 80 0 0 1 720 310M720 390h70a70 70 0 0 1-70 70M720 590H800a80 80 0 0 1-80 80M0 870H1100M0 855v30M560 855v30M720 855v30M1100 855v30M-65 0V800M-80 0h30M-80 520h30M-80 800h30";
const SIZES: [string, string][] = [
  ["translate(280 910)", "5,60"],
  ["translate(640 910)", "1,60"],
  ["translate(910 910)", "3,80"],
  ["translate(-80 260) rotate(-90)", "5,20"],
  ["translate(-80 660) rotate(-90)", "2,80"],
];

const metres = (value: number) =>
  `${value.toLocaleString("fr-FR", { minimumFractionDigits: 1 })} m²`;

/** Un plan d'architecte : toucher une pièce la relève et la chiffre. */
export function PlanScene() {
  const sheet = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<number[]>([FIRST]);
  /** Pièces encore à relever toutes seules ; la première touche arrête la démonstration. */
  const [queue, setQueue] = useState<number[]>([]);

  useSeenOnce(sheet, () => setQueue(NEXT));
  useEffect(() => {
    const [next, ...rest] = queue;
    if (next === undefined) return;
    const timer = setTimeout(() => {
      setChosen((rooms) => (rooms.includes(next) ? rooms : [...rooms, next]));
      setQueue(rest);
    }, 450);
    return () => clearTimeout(timer);
  }, [queue]);

  const touch = (index: number) => {
    setQueue([]);
    setChosen((rooms) =>
      rooms.includes(index) ? rooms.filter((room) => room !== index) : [...rooms, index],
    );
  };

  const { walls, floor } = measureDemoRooms(chosen.map((index) => ROOMS[index]!));
  const lines = [
    { label: t.walls, quantity: walls, cents: CENTS.walls },
    { label: t.ceilings, quantity: floor, cents: CENTS.ceilings },
    { label: t.floor, quantity: floor, cents: CENTS.floor },
  ];
  const total = useCounted(demoLinesCents(lines));

  return (
    <section id="plans" className="plans">
      <div className="cadre plans-in">
        <div className="plans-mots">
          <p className="opt">{SOFTWARE_PAGE.option}</p>
          <h2>
            <span>{t.title[0]}</span> <span>{t.title[1]}</span>
          </h2>
          <p className="chapo">{t.text}</p>
          <div className="metrage">
            <ul>
              {lines.map((line) => (
                <li key={line.label}>
                  <b>{line.label}</b>
                  <em>{formatEuros(demoLineCents(line))}</em>
                  <small>
                    {metres(line.quantity)} × {formatEuros(line.cents)}
                  </small>
                </li>
              ))}
            </ul>
            <p className="devis-s">
              <span>{SOFTWARE_PAGE.total}</span>
              <b>{formatEuros(total)}</b>
            </p>
          </div>
          <AddOption code="etudes" />
        </div>
      </div>
      <div ref={sheet} className="papier">
        <svg viewBox="-110 -110 1320 1060" role="group" aria-label={t.label}>
          {ROOMS.map((room, i) => {
            const narrow = room.width < 200;
            const x = room.x + room.width / 2 + (room.shift ?? 0);
            const y = room.y + room.depth / 2;
            const area = metres(demoFloorArea(room));
            return (
              <g
                key={room.name}
                className="piece"
                role="button"
                tabIndex={0}
                aria-pressed={chosen.includes(i)}
                aria-label={`${t.rooms[room.name]}, ${area}`}
                onClick={() => touch(i)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  touch(i);
                }}
              >
                <rect x={room.x} y={room.y} width={room.width} height={room.depth} />
                {narrow ? (
                  <text transform={`translate(${x + 13} ${y}) rotate(-90)`}>
                    {t.rooms[room.name]} <tspan className="m2">{area}</tspan>
                  </text>
                ) : (
                  <>
                    <text x={x} y={y - (room.depth < 200 ? 5 : 10)}>
                      {t.rooms[room.name]}
                    </text>
                    <text className="m2" x={x} y={y + 50}>
                      {area}
                    </text>
                  </>
                )}
              </g>
            );
          })}
          <g aria-hidden="true">
            <path className="mur-p" strokeWidth="24" d={WALLS} />
            <path className="mur-p" strokeWidth="13" d={PARTITIONS} />
            <path className="trait-p" d={DETAILS} />
            {SIZES.map(([transform, size]) => (
              <text key={transform} className="cote" transform={transform}>
                {size}
              </text>
            ))}
          </g>
        </svg>
      </div>
    </section>
  );
}
