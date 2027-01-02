"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { RichText } from "@/components/site/rich-text";
import { COMMERCIAL_OBJECTIONS } from "@/content/commercial/objections";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { frenchSpacing } from "@/lib/site/typography";
import { SoftwareDoor } from "../software-door";
import { Chip, Sheet } from "./kit";

const t = fr.advisor.objection;

/** Une objection, devant l'artisan : quoi répondre, puis quoi demander. Sans réseau. */
export function ObjectionSheet({
  link,
  onClose,
}: {
  /** Lien d'inscription du commercial, terminé par `/pro`. */
  link: string | null;
  onClose: () => void;
}) {
  const [key, setKey] = useState<string | null>(COMMERCIAL_OBJECTIONS[0]?.key ?? null);
  const answer = useRef<HTMLDivElement>(null);
  const pick = (next: string) => {
    setKey(next);
    // La réponse vient sous les yeux, même sur un petit écran.
    requestAnimationFrame(() =>
      answer.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
    );
  };
  const shown = COMMERCIAL_OBJECTIONS.find((o) => o.key === key);
  return (
    <Sheet title={t.title} onClose={onClose}>
      <div className="chips wrap">
        {COMMERCIAL_OBJECTIONS.map((o) => (
          <Chip key={o.key} on={o.key === key} onClick={() => pick(o.key)}>
            {o.said}
          </Chip>
        ))}
      </div>
      {shown && (
        <div ref={answer} className="card pad grp">
          <b>{t.answer}</b>
          <p>
            <RichText text={frenchSpacing(shown.say)} />
          </p>
          <b>{t.ask}</b>
          <p>
            <RichText text={frenchSpacing(shown.ask)} />
          </p>
        </div>
      )}
      {shown?.software && (
        <SoftwareDoor code={link?.match(/\/p\/([^/]+)\/pro$/)?.[1] ?? null}>
          {(door) => (
            <div className="card pad grp">
              <b>{door.title}</b>
              <p>{door.text}</p>
              <Link href={door.href} className="btn p full">
                {door.show}
              </Link>
              {door.share && (
                <button type="button" className="btn w full" onClick={door.share}>
                  {door.shareLabel}
                </button>
              )}
            </div>
          )}
        </SoftwareDoor>
      )}
      <Link href={"/commercial/objection" as AnyRoute} className="lnk" onClick={onClose}>
        {t.other}
      </Link>
    </Sheet>
  );
}
