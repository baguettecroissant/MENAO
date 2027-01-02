"use client";

import { withExampleActions, type ChatAction } from "@menao/core";
import { useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useActionState,
  useContext,
  useMemo,
  useState,
} from "react";
import { fr } from "@/i18n/fr";
import { type FormState, initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";

type Place = {
  /** Adresse de la liste des appels d'offres. */
  base: string;
  /** Dossier d'exemple (ADR 0588) : rien ne s'enregistre. */
  example: boolean;
  /** Choix faits dans l'exemple, écrits pour l'adresse. */
  choices: string;
  /** Changements du chat appliqués dans l'exemple. */
  apply: (actions: ChatAction[]) => void;
};

const PlaceContext = createContext<Place>({
  base: "/pro/demandes/appels-offres",
  example: false,
  choices: "",
  apply: () => {},
});

/**
 * Où se trouvent les écrans d'un appel d'offres : l'espace de l'entreprise, sauf dans l'espace
 * d'exemples, qui les entoure de ce composant. Les liens et les enregistrements s'y accordent.
 */
export function ExampleTenderPlace({
  base,
  choices: asked,
  children,
}: {
  base: string;
  choices: string;
  children: ReactNode;
}) {
  const [applied, setApplied] = useState<ChatAction[]>([]);
  const value = useMemo(
    () => ({
      base,
      example: true,
      // Rien du chat : les choix de l'adresse restent tels quels (appartement ou maison).
      choices: applied.length > 0 ? withExampleActions(asked, applied) : asked,
      apply: (actions: ChatAction[]) => setApplied((all) => [...all, ...actions]),
    }),
    [base, asked, applied],
  );
  return <PlaceContext value={value}>{children}</PlaceContext>;
}

export function useTenderPlace() {
  const place = useContext(PlaceContext);
  return {
    ...place,
    /** Adresse d'un dossier, à une étape s'il le faut. */
    tenderHref: (tenderId: string, etape?: string, choices = place.choices) => {
      const query = [etape && `etape=${etape}`, choices && `choix=${choices}`].filter(Boolean);
      return `${place.base}/${tenderId}${query.length > 0 ? `?${query.join("&")}` : ""}` as AnyRoute;
    },
  };
}

/**
 * Enregistrement d'un écran d'appel d'offres. Dans l'exemple, rien ne part : l'étape demandée
 * (`next`) s'ouvre avec les choix changés (`choix`), sinon un message le dit.
 */
export function useTenderAction(action: (state: FormState, data: FormData) => Promise<FormState>) {
  const { example, tenderHref } = useTenderPlace();
  const router = useRouter();
  const pretend = async (_: FormState, data: FormData): Promise<FormState> => {
    const next = data.get("next");
    if (typeof next !== "string") return { success: fr.pro.tenders.example.notSaved };
    const changed = data.get("choix");
    router.push(
      tenderHref(
        String(data.get("tenderId")),
        next,
        typeof changed === "string" ? changed : undefined,
      ),
    );
    return initialFormState;
  };
  return useActionState(reachAction(example ? pretend : action), initialFormState);
}
