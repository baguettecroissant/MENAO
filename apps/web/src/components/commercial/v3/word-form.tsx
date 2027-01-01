"use client";

import { Feather } from "lucide-react";
import { useState } from "react";
import { fr } from "@/i18n/fr";
import { writeWord } from "@/lib/commercial/public-actions";
import { hand } from "@/lib/fonts-hand";
import { reachServer } from "@/lib/reach-server";
import "./v3.css";

const t = fr.advisor.guestbook.public;

/** Un artisan écrit son mot, sur le papier du livre d'or. */
export function WordForm({
  token,
  advisor,
  author,
  answered,
}: {
  token: string;
  advisor: string;
  author: string;
  answered: boolean;
}) {
  const [body, setBody] = useState("");
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"write" | "sending" | "done">(answered ? "done" : "write");
  const [error, setError] = useState<string | null>(null);

  if (state === "done") {
    return (
      <div className="cx pub word">
        <h1>{t.thanks}</h1>
        <p>{t.thanksText(advisor)}</p>
        {body && (
          <article className={`gold ${hand.variable}`}>
            <p>{body}</p>
            {author && <footer>{author}</footer>}
          </article>
        )}
      </div>
    );
  }
  return (
    <form
      className="cx pub word"
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        if (body.trim().length < 2) return setError(t.short);
        if (!consent) return setError(t.consentMissing);
        setError(null);
        setState("sending");
        const done = await reachServer(writeWord(token, body, consent));
        if (done.ok) return setState("done");
        setError(done.error);
        setState("write");
      }}
    >
      <h1>{t.title(advisor)}</h1>
      <p>{t.text}</p>
      <div className={`gold ${hand.variable}`}>
        <textarea
          rows={5}
          maxLength={400}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={t.placeholder}
          aria-label={t.label}
        />
      </div>
      <label className="ok-c">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>{t.consent(author)}</span>
      </label>
      {error && (
        <p role="alert" className="err">
          {error}
        </p>
      )}
      <button type="submit" className="btn p big" disabled={state === "sending"}>
        <Feather aria-hidden="true" className="i" />
        {state === "sending" ? t.sending : t.send}
      </button>
      <p className="muted">{t.consentNote}</p>
    </form>
  );
}
