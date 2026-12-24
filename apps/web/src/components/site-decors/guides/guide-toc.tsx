"use client";

import { useEffect, useState } from "react";
import { frenchSpacing } from "@/lib/site/typography";

/** Part de l'écran où un intertitre devient « là où l'on lit ». */
const READING_LINE = 0.34;

/** Sommaire d'un guide : l'intertitre que l'on est en train de lire y est marqué. */
export function GuideToc({ items }: { items: readonly { id: string; text: string }[] }) {
  const [current, setCurrent] = useState<string>();
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const line = innerHeight * READING_LINE;
      const passed = items.filter(({ id }) => {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        return top !== undefined && top <= line;
      });
      setCurrent(passed.at(-1)?.id);
    };
    const follow = () => {
      frame ||= requestAnimationFrame(read);
    };
    read();
    addEventListener("scroll", follow, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", follow);
    };
  }, [items]);
  return (
    <ol className="ga-toc">
      {items.map((item) => (
        <li key={item.id}>
          <a
            href={`#${item.id}`}
            aria-current={item.id === current ? "location" : undefined}
            className="ga-toc-link"
          >
            {frenchSpacing(item.text)}
          </a>
        </li>
      ))}
    </ol>
  );
}
