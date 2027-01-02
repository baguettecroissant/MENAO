import { ArrowLeft, ChevronDown } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { ObjectName } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { RowObject } from "./face";
import "./admin.css";

/**
 * Briques communes des fiches de l'administration (F-482, ADR 0643) : la tête, les onglets posés
 * comme des objets sur l'établi, les cartes, les faits et les volets. Une fiche dit d'abord où on en
 * est, montre ensuite ce qui compte, et ne garde ouverts que les formulaires dont on se sert.
 */

export type FicheTone = "ok" | "late" | "soon" | "blue";

/** Étiquette d'état ; grise sans ton. */
export function Tag({ tone, children }: { tone?: FicheTone | null; children: ReactNode }) {
  return (
    <span className="ad-tag" data-tone={tone ?? undefined}>
      {children}
    </span>
  );
}

/** Tête d'une fiche : retour, photo ou objet, nom, état, une ligne de repères, gestes à droite. */
export function FicheHead({
  back,
  object,
  photo,
  title,
  tags,
  meta,
  actions,
}: {
  back: { href: string; label: string };
  object: ObjectName;
  /** Photo de la personne, à la place de l'objet. */
  photo?: string | null;
  title: ReactNode;
  tags?: ReactNode;
  /** Repères séparés par des points ; les vides ne s'affichent pas. */
  meta?: readonly ReactNode[];
  actions?: ReactNode;
}) {
  const facts = (meta ?? []).filter(Boolean);
  return (
    <header className="fi-head">
      <Link href={back.href as AnyRoute} className="fi-back">
        <ArrowLeft aria-hidden="true" className="size-4" />
        {back.label}
      </Link>
      <div className="fi-id">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- photo déjà réduite au dépôt (spec §4.4)
          <img src={photo} alt="" className="fi-photo" />
        ) : (
          <RowObject name={object} />
        )}
        <div className="fi-name">
          <div>
            <h1 className="ad-title">{title}</h1>
            {tags}
          </div>
          {facts.length > 0 && (
            <ul>
              {facts.map((fact, i) => (
                <li key={i}>{fact}</li>
              ))}
            </ul>
          )}
        </div>
        {actions && <div className="ad-acts">{actions}</div>}
      </div>
    </header>
  );
}

export type FicheTab = {
  key: string;
  href: string;
  label: string;
  object: ObjectName;
  /** Où en est l'onglet, en trois mots. */
  note?: string | null;
  /** Nombre d'éléments qui attendent l'équipe. */
  count?: number;
};

/** Onglets d'une fiche : un objet, un nom et où on en est. Ils restent en haut pendant la lecture. */
export function FicheTabs({
  label,
  current,
  tabs,
}: {
  label: string;
  current: string;
  tabs: readonly FicheTab[];
}) {
  return (
    <nav aria-label={label} className="fi-tabs">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href as AnyRoute}
          aria-current={tab.key === current ? "page" : undefined}
          className="fi-tab"
        >
          <RowObject name={tab.object} />
          <span>
            <b>{tab.label}</b>
            {tab.note && <small>{tab.note}</small>}
          </span>
          {tab.count ? <em>{tab.count}</em> : null}
        </Link>
      ))}
    </nav>
  );
}

/** Contenu d'un onglet : la colonne qui compte, et une colonne d'appoint. */
export function FicheColumns({ main, aside }: { main: ReactNode; aside: ReactNode }) {
  return (
    <div className="fi-cols">
      <div>{main}</div>
      <div>{aside}</div>
    </div>
  );
}

/** Carte d'une fiche : titre, étiquette ou lien à droite, contenu. */
export function Section({
  id,
  title,
  object,
  aside,
  note,
  children,
}: {
  id?: string;
  title: string;
  object?: ObjectName;
  /** À droite du titre : état, lien, bouton. */
  aside?: ReactNode;
  note?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section id={id} aria-label={title} className="ad-card fi-card">
      <div className="fi-card-head">
        {object && <RowObject name={object} />}
        <h2>{title}</h2>
        {aside}
      </div>
      {children}
      {note && <p className="fi-note">{note}</p>}
    </section>
  );
}

export type Fact = { label: string; value: ReactNode };

/**
 * Faits d'une fiche, libellé à gauche et valeur à droite. Ce qui n'est pas renseigné tient sur une
 * seule ligne, à la fin : les vides ne prennent pas la place du reste.
 */
export function Facts({ items }: { items: readonly Fact[] }) {
  const known = items.filter((item) => item.value);
  const missing = items.filter((item) => !item.value);
  return (
    <>
      {known.length > 0 && (
        <dl className="fi-facts">
          {known.map((item) => (
            <div key={item.label}>
              <dt>{item.label}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {missing.length > 0 && (
        <p className="fi-note">
          {fr.admin.fiche.missing(missing.map((item) => item.label).join(", "))}
        </p>
      )}
    </>
  );
}

/** Bande de chiffres en tête d'un onglet. */
export function Figures({
  label,
  items,
}: {
  label: string;
  items: readonly { label: string; value: ReactNode; hint?: ReactNode; tone?: "soon" }[];
}) {
  return (
    <dl aria-label={label} className="ad-card fi-figures">
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd className="ad-number" data-tone={item.tone}>
            {item.value}
          </dd>
          {item.hint && <dd>{item.hint}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** Volet : le formulaire ne s'ouvre que pour s'en servir. */
export function Fold({
  label,
  danger = false,
  quiet = false,
  children,
}: {
  label: string;
  danger?: boolean;
  /** Simple lien, dans une ligne de tableau. */
  quiet?: boolean;
  children: ReactNode;
}) {
  return (
    <details className="fi-fold" data-quiet={quiet || undefined}>
      <summary className={quiet ? "ad-link" : "ad-btn"} data-danger={danger || undefined}>
        {label}
        <ChevronDown aria-hidden="true" className="size-4" />
      </summary>
      <div>{children}</div>
    </details>
  );
}

/** Rien à montrer : une phrase courte. */
export function Nothing({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground">{children}</p>;
}
