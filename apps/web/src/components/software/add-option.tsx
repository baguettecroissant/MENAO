"use client";

import { SOFTWARE_PAGE } from "@/content/logiciel";
import { formatEuros } from "@/lib/format";
import { calm } from "./motion";
import { wishOption } from "./wished-options";

const t = SOFTWARE_PAGE.price;

/** Ajoute l'option, puis descend jusqu'au prix qui se recompose. */
export function AddOption({ code }: { code: (typeof t.options)[number]["code"] }) {
  const option = t.options.find((o) => o.code === code)!;
  const add = () => {
    wishOption(code, true);
    document
      .getElementById("prix")
      ?.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" });
  };
  return (
    <button type="button" className="fil ajout" onClick={add}>
      {t.add(formatEuros(option.cents))}
    </button>
  );
}
