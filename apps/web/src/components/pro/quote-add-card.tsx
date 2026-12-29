"use client";

import {
  ArrowUpDown,
  BookOpen,
  CirclePlus,
  FileSpreadsheet,
  Files,
  Headset,
  Layers,
  type LucideIcon,
  Mic,
  Pencil,
  Percent,
  Plus,
  ShieldCheck,
  StickyNote,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { useAssistant } from "@/components/pro/assistant";
import { buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { NewSectionForm } from "./quote-editor-elite";
import { ADD_LINE_ID } from "./quote-lines-card";

const t = fr.pro.quote;
const ta = t.add;

const quiet =
  "inline-flex min-h-11 items-center gap-2 rounded-md text-left text-[0.9375rem] leading-tight font-semibold text-label transition-colors hover:text-ink focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none @2xl:min-h-9 @2xl:gap-1.5 @2xl:text-sm";

/** Petit lien à icône : « Partie », « Remise »… */
function Extra({
  icon: Icon,
  label,
  title,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  /** Nom complet, quand celui du lien est court. */
  title?: string;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} title={title} className={quiet}>
      <Icon aria-hidden="true" className="size-[1.125rem] shrink-0 @2xl:size-4" />
      {label}
    </button>
  );
}

export type QuoteExtra = "discount" | "note" | "retention";

/**
 * « Ajouter » (F-454, ADR 0616) : trois façons d'écrire une ligne, et tout le reste en petits liens
 * (sur téléphone, derrière « Partie, option, remise, note… »). Un lien disparaît quand ce qu'il
 * ajoute est déjà au devis.
 */
export function QuoteAddCard({
  onDictate,
  onArticles,
  onLine,
  onSection,
  onOption,
  extras,
  onExtra,
  onTemplates,
  onTender,
  onArrange,
  conversation,
  tucked,
}: {
  onDictate: () => void;
  onArticles: () => void;
  onLine: () => void;
  onSection: (name: string) => void;
  onOption: () => void;
  /** Remise, note, retenue de garantie : seulement ce qui n'est pas encore au devis. */
  extras: readonly QuoteExtra[];
  onExtra: (extra: QuoteExtra) => void;
  onTemplates?: (() => void) | undefined;
  onTender?: (() => void) | undefined;
  /** Plusieurs lignes : les ranger (au doigt ; à la souris, la poignée et le menu de la ligne). */
  onArrange?: (() => void) | undefined;
  /** « Avec Manon » : son lien, et l'appel en cours sur toute la largeur. */
  conversation?: ((trigger: (start: () => void) => ReactNode) => ReactNode) | undefined;
  /**
   * Une ligne s'écrit au-dessus : la carte s'efface, sauf l'appel en cours avec Manon. Elle reste
   * montée, sinon l'appel serait raccroché.
   */
  tucked: boolean;
}) {
  const assistant = useAssistant();
  const [more, setMore] = useState(false);
  const [naming, setNaming] = useState(false);
  const icons: Record<QuoteExtra, LucideIcon> = {
    discount: Percent,
    note: StickyNote,
    retention: ShieldCheck,
  };
  const onlyCall = tucked || naming;
  return (
    <section
      aria-labelledby="ajouter-au-devis"
      className={`@container ${tucked ? "hidden has-[[role=status]]:block" : ""}`}
    >
      <div className="flex flex-col gap-3 @2xl:rounded-card @2xl:border @2xl:border-border @2xl:bg-surface @2xl:px-6 @2xl:pt-5 @2xl:pb-4 @2xl:shadow-card">
        <h2
          id="ajouter-au-devis"
          className={`text-[1.3125rem] @max-2xl:sr-only ${tucked ? "sr-only" : ""}`}
        >
          {ta.title}
        </h2>
        <div
          className={`grid-cols-2 gap-2.5 @2xl:grid-cols-[1.25fr_1fr_1fr] @2xl:gap-3 ${tucked ? "hidden" : "grid"}`}
        >
          <button
            type="button"
            onClick={onDictate}
            className="col-span-2 inline-flex min-h-13 items-center justify-center gap-2.5 rounded-button bg-primary-soft px-4 text-[1.0625rem] font-semibold text-ink transition-colors hover:bg-primary/20 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none @2xl:col-span-1"
          >
            <Mic aria-hidden="true" className="size-5" />
            <span>
              {ta.dictate}
              <span className="@2xl:sr-only"> {ta.dictateLines}</span>
            </span>
          </button>
          <button
            type="button"
            onClick={onArticles}
            className={`${buttonClasses({ variant: "secondary" })} min-h-13! px-3! text-base!`}
          >
            <BookOpen aria-hidden="true" className="size-5" />
            {fr.pro.sheet.quick.articles}
          </button>
          <button
            type="button"
            id={ADD_LINE_ID}
            onClick={onLine}
            className={`${buttonClasses({ variant: "secondary" })} min-h-13! px-3! text-base!`}
          >
            <Pencil aria-hidden="true" className="size-[1.125rem]" />
            {ta.byHand}
          </button>
        </div>
        {naming && !tucked && (
          <NewSectionForm
            onCreate={(name) => {
              setNaming(false);
              onSection(name);
            }}
            onCancel={() => setNaming(false)}
          />
        )}
        {!more && !onlyCall && (
          <button
            type="button"
            aria-expanded={false}
            onClick={() => setMore(true)}
            className={`${quiet} self-center px-3 @2xl:hidden`}
          >
            <Plus aria-hidden="true" className="size-5" />
            {ta.more}
          </button>
        )}
        <div
          className={
            onlyCall
              ? "hidden has-[>[role=status]]:block [&>:not([role=status])]:hidden"
              : `grid-cols-2 gap-x-6 gap-y-1 px-1 @2xl:flex @2xl:flex-wrap @2xl:gap-x-5 @2xl:px-0 [&>[role=status]]:col-span-2 [&>[role=status]]:basis-full ${
                  more ? "grid" : "hidden"
                }`
          }
        >
          <Extra
            icon={Layers}
            label={t.elite.sectionShort}
            title={t.elite.addSection}
            onClick={() => setNaming(true)}
          />
          <Extra
            icon={CirclePlus}
            label={t.elite.optionShort}
            title={t.elite.addOption}
            onClick={onOption}
          />
          {extras.map((extra) => (
            <Extra
              key={extra}
              icon={icons[extra]}
              label={ta.extras[extra]}
              onClick={() => onExtra(extra)}
            />
          ))}
          {onTemplates && (
            <Extra
              icon={Files}
              label={ta.templates}
              title={t.elite.templates}
              onClick={onTemplates}
            />
          )}
          {onTender && (
            <Extra icon={FileSpreadsheet} label={t.fromTender.label} onClick={onTender} />
          )}
          {conversation?.((start) => (
            <Extra icon={Headset} label={ta.withAssistant(assistant.name)} onClick={start} />
          ))}
          {onArrange && (
            <span className="contents @2xl:hidden">
              <Extra icon={ArrowUpDown} label={t.elite.arrange} onClick={onArrange} />
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
