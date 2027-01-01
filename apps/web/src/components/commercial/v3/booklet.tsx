"use client";

import { formatFrenchPhone } from "@menao/core";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { OBJECTS } from "@/components/objects/objects";
import work from "@/components/pro-landing/screens/chantier.webp";
import demands from "@/components/pro-landing/screens/demande.webp";
import { fr } from "@/i18n/fr";
import "./v3.css";

const t = fr.advisor.booklet;
const PAGES = 5;
const first = (name: string) => name.split(" ")[0] ?? name;

export type BookletFor = {
  company: string;
  contact: string;
  /** Code du métier ; sans métier connu, la photo d'un couvreur. */
  trade: string | null;
  advisor: string;
  phone: string | null;
  signup: string | null;
};

/** La présentation (F-514) : un livret de cinq pages au nom de l'artisan, que l'on tourne. */
export function Booklet({ to }: { to: BookletFor }) {
  const [page, setPage] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const go = (next: number) => setPage(Math.max(0, Math.min(PAGES - 1, next)));
  const photo = `/images/metiers/${to.trade ?? "couvreur"}.webp`;
  const leaf = (index: number) => ({
    className: `leaf ${index < page ? "gone" : ""}`,
    style: { zIndex: 9 - index },
    inert: index !== page,
  });
  return (
    <div className="grp booklet">
      {/* Les flèches font la même chose au clavier : toucher la page est un raccourci. */}
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
      <div
        className="book"
        onPointerDown={(e) => {
          start.current = { x: e.clientX, y: e.clientY };
          swiped.current = false;
        }}
        onPointerUp={(e) => {
          const from = start.current;
          start.current = null;
          if (!from) return;
          const dx = e.clientX - from.x;
          if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(e.clientY - from.y)) return;
          swiped.current = true;
          go(page + (dx < 0 ? 1 : -1));
        }}
        onClick={(e) => {
          if (swiped.current || (e.target as HTMLElement).closest("a")) return;
          setPage(page < PAGES - 1 ? page + 1 : 0);
        }}
      >
        <article {...leaf(0)}>
          <span className="cv" style={{ backgroundImage: `url(${photo})` }} />
          <span className="lg">
            <Logo tone="white" className="text-[1.25rem]" />
          </span>
          <div className="ct">
            <p>{t.preparedFor}</p>
            <h3 className="to">{to.company || t.company}</h3>
            <p>{t.by(to.advisor)}</p>
          </div>
        </article>
        {(
          [
            [t.pages.demands, demands.src],
            [t.pages.work, work.src],
          ] as const
        ).map(([text, src], i) => (
          <article key={text.title} {...leaf(i + 1)}>
            <div className="bd">
              <h3>{text.title}</h3>
              <p>{text.text}</p>
            </div>
            <div className="ecr" style={{ backgroundImage: `url(${src})` }} />
          </article>
        ))}
        <article {...leaf(3)}>
          <div className="ph" style={{ backgroundImage: `url(${photo})` }} />
          <div className="bd">
            <h3>{t.pages.money.title}</h3>
            <p>{t.pages.money.text}</p>
          </div>
        </article>
        <article {...leaf(4)}>
          <div className="bd end">
            {/* eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4) */}
            <img src={OBJECTS.cafe.src} alt="" />
            <h3>{t.pages.end.title(to.contact)}</h3>
            <p>{t.pages.end.who(to.advisor)}</p>
            {to.phone && (
              <a href={`tel:${to.phone}`} className="num">
                {formatFrenchPhone(to.phone)}
              </a>
            )}
            {to.signup && (
              <a href={to.signup} className="btn p">
                {t.pages.end.cta(first(to.advisor))}
              </a>
            )}
          </div>
        </article>
      </div>
      <div className="pgs">
        <button
          type="button"
          className="round"
          aria-label={t.previous}
          disabled={page === 0}
          onClick={() => go(page - 1)}
        >
          <ChevronLeft aria-hidden="true" className="i" />
        </button>
        <span aria-live="polite">{t.page(page + 1, PAGES)}</span>
        <button
          type="button"
          className="round"
          aria-label={t.next}
          disabled={page === PAGES - 1}
          onClick={() => go(page + 1)}
        >
          <ChevronRight aria-hidden="true" className="i" />
        </button>
      </div>
    </div>
  );
}
