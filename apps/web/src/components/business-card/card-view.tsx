"use client";

import type { PointerEvent, ReactNode } from "react";
import "./business-card.css";

/**
 * Une carte à l'écran, à l'échelle `--card-scale` de son parent. Sous la souris, elle se penche et le
 * papier prend la lumière ; `turn` change : elle se retourne sur elle-même.
 */
export function PaperCard({ turn, children }: { turn?: string; children: ReactNode }) {
  const lean = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    const card = event.currentTarget;
    const box = card.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    card.style.setProperty("--tilt-x", `${((0.5 - y) * 9).toFixed(2)}deg`);
    card.style.setProperty("--tilt-y", `${((x - 0.5) * 11).toFixed(2)}deg`);
    card.style.setProperty("--light-x", `${(x * 100).toFixed(1)}%`);
    card.style.setProperty("--light-y", `${(y * 100).toFixed(1)}%`);
  };
  const rest = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.style.removeProperty("--tilt-x");
    event.currentTarget.style.removeProperty("--tilt-y");
  };
  return (
    <div className="bcard" onPointerMove={lean} onPointerLeave={rest}>
      <div key={turn} className="bcard-turn">
        <div className="bcard-paper">
          <div className="bcard-print">{children}</div>
        </div>
      </div>
    </div>
  );
}

/** La vraie carte en tout petit, à l'échelle `--card-scale` donnée par `className` : une image. */
export function CardThumb({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className={`bcard block shrink-0 rounded-[3px] shadow-[0_0_0_1px_rgb(17_23_40/0.08),0_6px_12px_-4px_rgb(17_23_40/0.3)] ${className}`}
    >
      <span className="bcard-print block overflow-hidden rounded-[2mm]">{children}</span>
    </span>
  );
}
