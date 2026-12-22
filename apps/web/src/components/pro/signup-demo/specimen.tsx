import type { ReactNode } from "react";
import { UserRound } from "lucide-react";
import { Card } from "@/components/ui";
import { fr } from "@/i18n/fr";

const t = fr.pro.signupDemo;

const PAGE_LINES = [58, 90, 82, 94, 70, 88, 92, 64];

function Stamp({ angle }: { angle: string }) {
  return (
    <span
      className={`absolute top-1/2 left-1/2 -translate-1/2 rounded-md border-2 border-example bg-white/80 px-2 py-0.5 text-[0.71875rem] font-extrabold tracking-[0.08em] whitespace-nowrap text-example ${angle}`}
    >
      {t.specimen}
    </span>
  );
}

function Line({ width }: { width: number }) {
  return (
    <span className="h-1 shrink-0 rounded-sm bg-border-strong" style={{ width: `${width}%` }} />
  );
}

function Added({ white = false }: { white?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-pill px-2.5 py-1 text-[0.78125rem] font-bold whitespace-nowrap text-success ${
        white ? "bg-white" : "bg-success-soft"
      }`}
    >
      <span aria-hidden="true" className="size-[0.4375rem] rounded-full bg-success" />
      {t.added}
    </span>
  );
}

/** Document d'exemple déposé (ADR 0522) : une page tamponnée « SPÉCIMEN », jamais un vrai papier. */
export function SpecimenDocument({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <section aria-label={title} className="flex items-center gap-4">
        <span
          aria-hidden="true"
          className="relative flex h-[8.625rem] w-26 shrink-0 flex-col gap-2 rounded-lg border border-border bg-white px-3 py-3.5 shadow-card"
        >
          {PAGE_LINES.map((width, i) => (
            <Line key={i} width={width} />
          ))}
          <Stamp angle="-rotate-18" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col items-start gap-2">
          <h2 className="text-base leading-snug font-bold">{title}</h2>
          <span className="flex flex-col text-sm leading-snug text-label">{children}</span>
          <Added />
        </span>
      </section>
    </Card>
  );
}

/** Un côté de la pièce d'identité d'exemple, tamponné « SPÉCIMEN ». */
export function SpecimenIdSide({ title }: { title: string }) {
  return (
    <section
      aria-label={title}
      className="flex items-center gap-3.5 rounded-2xl bg-success-soft p-3.5"
    >
      <span
        aria-hidden="true"
        className="relative flex h-19 w-[7.375rem] shrink-0 gap-2 rounded-[0.625rem] border border-border bg-linear-135 from-primary-soft to-example-soft/60 p-2.5"
      >
        <span className="flex h-10 w-7.5 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary/50">
          <UserRound className="size-5" />
        </span>
        <span className="flex flex-1 flex-col gap-1.5 pt-1">
          <Line width={100} />
          <Line width={70} />
          <Line width={85} />
        </span>
        <Stamp angle="-rotate-12" />
      </span>
      <span className="flex flex-col items-start gap-2">
        <h2 className="text-[0.96875rem] font-bold">{title}</h2>
        <Added white />
      </span>
    </section>
  );
}
