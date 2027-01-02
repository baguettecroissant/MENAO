"use client";

import { ArrowRight, Camera, Mic } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { DictationState } from "@/components/project/dictation-button";
import { fr } from "@/i18n/fr";
import { keepPhotos } from "@/lib/project/kept-photos";
import type { AnyRoute } from "@/lib/route";
import { tellNeed } from "./need";
import "./search-box.css";

const t = fr.home;
const s = fr.search;
/** Métier de chaque exemple, reconnu une fois la phrase bien engagée. */
const EXAMPLE_TRADES = ["plombier", "peintre", "plombier", "plombier", "electricien"];
const ENGAGED = 0.55;
const PHOTOS = "image/jpeg,image/png,image/heic,image/heif";

/** La dictée de la page de saisie, chargée après l'affichage. */
const Dictation = dynamic(
  () => import("@/components/project/dictation-button").then((module) => module.DictationButton),
  {
    ssr: false,
    loading: () => (
      <span aria-hidden="true" className="qb-tool">
        <Mic />
      </span>
    ),
  },
);

/**
 * Recherche de l'accueil (F-01), refaite d'après les retours de Mickaël (24/12/2026) : un grand champ
 * où l'on écrit, où l'on dicte et d'où l'on part avec une photo, puis un bouton en toutes lettres. Des
 * exemples s'y écrivent tout seuls jusqu'à ce que la personne écrive elle-même. Avec `live`, le décor
 * et les raccourcis suivent ce qui s'écrit : le métier est reconnu sur place, sans rien envoyer. Sans
 * JavaScript, un simple formulaire.
 */
export function SearchBox({
  id,
  live = false,
  labelledBy,
}: {
  id: string;
  live?: boolean;
  /** Titre qui nomme la recherche, s'il y en a deux sur la page. */
  labelledBy?: string;
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const [dictation, setDictation] = useState<DictationState>("idle");
  const [problem, setProblem] = useState<string | null>(null);
  /** Exemple en cours ; aucun tant que l'aide du champ n'a pas laissé la place. */
  const [typed, setTyped] = useState<string | null>(null);
  const own = focused || value !== "" || dictation !== "idle";

  // Exemples qui s'écrivent, puis s'effacent.
  useEffect(() => {
    if (own) return;
    const examples = t.searchExamples;
    const show = (example: number, length: number) => {
      const text = examples[example]!;
      setTyped(text.slice(0, length));
      const known = length >= text.length * ENGAGED ? EXAMPLE_TRADES[example]! : null;
      if (live) tellNeed({ text: text.slice(0, length), trade: known, own: false });
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const text = examples[0]!;
      if (live) tellNeed({ text, trade: EXAMPLE_TRADES[0]!, own: false });
      return;
    }
    let example = 0;
    let length = 0;
    let erasing = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const { length: full } = examples[example]!;
      length += erasing ? -1 : 1;
      show(example, length);
      if (!erasing && length >= full) {
        erasing = true;
        timer = setTimeout(tick, 2200);
      } else if (erasing && length <= 0) {
        erasing = false;
        example = (example + 1) % examples.length;
        timer = setTimeout(tick, 450);
      } else timer = setTimeout(tick, erasing ? 16 : 38 + Math.random() * 42);
    };
    timer = setTimeout(tick, 900);
    return () => {
      clearTimeout(timer);
      setTyped(null);
    };
  }, [own, live]);

  // Texte du visiteur : le métier est reconnu dans le navigateur.
  useEffect(() => {
    if (!live || !own) return;
    if (!value) return tellNeed({ text: "", trade: null, own: true });
    let current = true;
    void import("./guess-trade").then(({ guessTrade }) => {
      if (current) tellNeed({ text: value, trade: guessTrade(value), own: true });
    });
    return () => {
      current = false;
    };
  }, [live, own, value]);

  return (
    <form
      ref={form}
      action="/recherche"
      method="get"
      role="search"
      aria-labelledby={labelledBy}
      data-dictating={dictation === "idle" ? undefined : ""}
      className="qb"
      onSubmit={(event) => {
        // Champ vide : la page de saisie s'ouvre quand même, sans paramètre.
        if (value.trim()) return;
        event.preventDefault();
        router.push("/recherche");
      }}
    >
      <div className="qb-card" data-solid>
        <div className="qb-field" data-typing={typed === null ? undefined : ""}>
          <label htmlFor={id} className="sr-only">
            {t.searchLabel}
          </label>
          <textarea
            id={id}
            name="q"
            rows={1}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              form.current?.requestSubmit();
            }}
            placeholder={t.searchPlaceholder}
            autoComplete="off"
            enterKeyHint="search"
            className="champ-grand"
          />
          {/* Même texte, même retour à la ligne : le champ grandit avec ce qui s'écrit. */}
          <span aria-hidden="true" className="qb-copy">
            {value || typed || ""}
            {!value && typed !== null && <i />}
          </span>
        </div>
        <div className="qb-tools">
          <input
            ref={files}
            type="file"
            accept={PHOTOS}
            multiple
            hidden
            onChange={(event) => {
              const photos = Array.from(event.target.files ?? []);
              if (!photos.length) return;
              keepPhotos(photos);
              const text = value.trim();
              router.push(
                (text ? `/recherche?q=${encodeURIComponent(text)}` : "/recherche") as AnyRoute,
              );
            }}
          />
          <button
            type="button"
            onClick={() => files.current?.click()}
            aria-label={s.photos.add}
            title={s.photos.add}
            className="qb-tool"
          >
            <Camera aria-hidden="true" />
          </button>
          <Dictation
            look="quiet"
            onText={(text) => setValue((before) => (before ? `${before.trim()} ${text}` : text))}
            onError={setProblem}
            onStateChange={setDictation}
          />
          <button type="submit" className="qb-go">
            {s.submit}
            <ArrowRight aria-hidden="true" />
          </button>
        </div>
        {problem && (
          <p role="alert" className="qb-problem">
            {problem}
          </p>
        )}
      </div>
    </form>
  );
}
