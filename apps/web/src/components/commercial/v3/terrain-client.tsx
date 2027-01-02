"use client";

import { sireneDisplayName } from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { ProspectMap } from "@/components/commercial/prospect-map";
import { fr } from "@/i18n/fr";
import { tradeOf } from "@/lib/commercial/agenda-data";
import type { ProspectMapData, ProspectMapQuery } from "@/lib/commercial/prospect-map-data";
import { commercialQuery } from "@/lib/commercial/queries";
import { formatPhone } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { Head, Tag } from "./kit";
import { sentence, type Person } from "./people";
import { useSheets } from "./sheets";

const t = fr.advisor;

/** Appeler depuis une liste : le numéro, puis la suite de l'appel. */
export function CallButton({ person }: { person: Person }) {
  const { sheet, open } = useSheets();
  return (
    <>
      <button
        type="button"
        className="round"
        aria-label={t.call.callName(person.name)}
        onClick={() => open({ kind: "call", person })}
      >
        <Phone aria-hidden="true" className="i" />
      </button>
      {sheet}
    </>
  );
}

/** Le même titre que les écrans du navigateur, sur la page de la liste. */
export const TerrainHead = ({ small }: { small: string | null }) => (
  <Head title={t.field.title} small={small} />
);

const WIDE = "(min-width: 64rem)";
const useWide = () =>
  useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(WIDE);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );

/** La carte et l'artisan touché. À côté de la liste, à l'ordinateur seulement. */
export function TerrainMap({
  initial,
  query,
  always,
}: {
  initial: ProspectMapData;
  query: ProspectMapQuery;
  always: boolean;
}) {
  const wide = useWide();
  const [picked, setPicked] = useState<string | null>(null);
  if (!always && !wide) return null;
  return (
    <div className="grp map-c">
      <ProspectMap initial={initial} query={query} onPick={setPicked} picked={picked} />
      {picked ? <PickedCard id={picked} /> : <p className="muted">{t.field.mapHint}</p>}
    </div>
  );
}

function PickedCard({ id }: { id: string }) {
  const { data: view } = useQuery(commercialQuery("prospect", id));
  if (!view) return <div className="card" style={{ minHeight: "4.75rem" }} />;
  if (view.kind !== "prospect") return <p className="muted">{t.errors.unavailable}</p>;
  const { p } = view;
  const name = sireneDisplayName(p.nom);
  const about = sentence(
    tradeOf({ trade: null, ape_code: p.ape_code }),
    sireneDisplayName(p.commune),
  );
  return (
    <div className="card">
      <div className="row one-p">
        <Link href={`/commercial/prospects/${p.id}` as AnyRoute} className="t">
          <b>{name}</b>
          {about && <span>{about}</span>}
          {p.phone ? (
            <span className="n">{formatPhone(p.phone)}</span>
          ) : (
            <span>{t.field.opened}</span>
          )}
        </Link>
        {p.followed_by_other && <Tag tone="o">{fr.commercialProspects.list.followedByOther}</Tag>}
        {p.phone && (
          <CallButton
            person={{
              prospectId: p.id,
              artisanId: view.myArtisanId,
              name,
              contact: null,
              about,
              phone: p.phone,
              note: p.notes,
            }}
          />
        )}
      </div>
    </div>
  );
}
