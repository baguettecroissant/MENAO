"use client";

import { Play } from "lucide-react";
import { SOFTWARE_PAGE } from "@/content/logiciel";

/** Du haut de la page au film, qui démarre en arrivant ; sans JavaScript, une ancre. */
export function FilmLink() {
  return (
    <a
      href="#film"
      className="btn btn-v"
      onClick={() => document.querySelector<HTMLButtonElement>("#film button")?.click()}
    >
      <Play aria-hidden="true" />
      {SOFTWARE_PAGE.watch}
    </a>
  );
}
