"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { RealObject } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import { carnetKey, fetchCarnet } from "@/lib/artisan/clients-data";
import { fetchImport, importKeyOf } from "@/lib/artisan/data-import";
import { createClient } from "@/lib/supabase/client";
import { useProSpace } from "../app/space-context";

const t = fr.pro.reprise;
const CLOSED = "menao-reprise-fermee";

function wasClosed(): boolean {
  try {
    return window.localStorage.getItem(CLOSED) === "1";
  } catch {
    return false;
  }
}

/**
 * « Reprendre mes données » sur l'accueil (F-519) : tant que le carnet est vide et qu'aucune reprise
 * n'est faite. Une reprise commencée y attend d'être finie.
 */
export function StartImport() {
  const { artisanId } = useProSpace();
  const [supabase] = useState(createClient);
  const [closed, setClosed] = useState(wasClosed);
  const imports = useQuery({
    queryKey: importKeyOf(artisanId),
    queryFn: () => fetchImport(supabase, artisanId),
    staleTime: Infinity,
  }).data;
  const carnet = useQuery({
    queryKey: carnetKey(artisanId),
    queryFn: () => fetchCarnet(supabase),
  }).data;
  if (!imports || !carnet) return null;
  const started = imports.current !== null && imports.files.length > 0;
  const fresh =
    !closed && imports.past.length === 0 && !carnet.clients.some((c) => c.origin === "client");
  if (!started && !fresh) return null;
  return (
    <div className="relative">
      <Link
        href={"/pro/reprise" as Route}
        className="flex min-h-[5.5rem] items-center gap-4 rounded-card bg-linear-to-b from-[#3158e6] to-[#2546c6] py-3 pr-14 pl-4 text-white shadow-card focus-visible:ring-4 focus-visible:ring-primary/40 focus-visible:outline-none"
      >
        <RealObject name="carton" className="size-16 shrink-0" />
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="font-display text-xl leading-tight">{started ? t.resume : t.title}</b>
          <span className="text-sm text-[#dbe3ff]">{started ? t.resumeText : t.text}</span>
        </span>
        {started && <ArrowRight aria-hidden="true" className="absolute right-5 size-5" />}
      </Link>
      {!started && (
        <button
          type="button"
          aria-label={t.close}
          onClick={() => {
            try {
              window.localStorage.setItem(CLOSED, "1");
            } catch {
              // Mémoire du navigateur refusée : la carte revient à la prochaine visite.
            }
            setClosed(true);
          }}
          className="absolute top-1/2 right-2 grid size-11 -translate-y-1/2 place-items-center rounded-full text-white/80 hover:bg-white/10 hover:text-white focus-visible:ring-4 focus-visible:ring-white/50 focus-visible:outline-none"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      )}
    </div>
  );
}
